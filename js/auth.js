// ============================================================
// AUTHENTIKASI SEDERHANA, MODE TIM & NOTIFIKASI REAL-TIME
// ============================================================
const AUTH_SESSION_KEY = 'task_manager_it_auth_v1';
const SEEN_TASKS_KEY_PREFIX = 'task_manager_it_seen_';
const NOTIF_SOUND_KEY = 'task_manager_it_sound_v1';
let currentAuthMemberId = null;
let notifAudioCtx = null;
let teamFilterMode = 'aktif';
let teamDoneShowAll = false;
let teamDoneFilter = { dari: '', sampai: '', proyek: '', q: '' };
let prevSpvStatusMap = null;
let prevTeamTaskSet = null;

function readSavedAuthSession() {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY) || sessionStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    return obj && obj.memberId ? obj : null;
  } catch (e) {
    return null;
  }
}

function saveAuthSession(member, remember) {
  const payload = JSON.stringify({ memberId: member.id, username: member.username });
  try {
    localStorage.removeItem(AUTH_SESSION_KEY);
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    if (remember) {
      localStorage.setItem(AUTH_SESSION_KEY, payload);
    } else {
      sessionStorage.setItem(AUTH_SESSION_KEY, payload);
    }
  } catch (e) {}
}

function clearAuthSession() {
  try {
    localStorage.removeItem(AUTH_SESSION_KEY);
    sessionStorage.removeItem(AUTH_SESSION_KEY);
  } catch (e) {}
}

function getCurrentAuthUser() {
  if (!currentAuthMemberId || !Array.isArray(db.tim)) return null;
  return db.tim.find(m => m.id === currentAuthMemberId) || null;
}

function isSpvUser() {
  const u = getCurrentAuthUser();
  return !!(u && u.akses === 'spv');
}

function showLoginScreen(errMsg) {
  const screen = document.getElementById('login-screen');
  const errEl = document.getElementById('login-error-msg');
  const userEl = document.getElementById('login-username');
  const pinEl = document.getElementById('login-pin');
  if (errEl) {
    errEl.textContent = errMsg || '';
    errEl.classList.toggle('hidden', !errMsg);
  }
  if (!errMsg) {
    if (userEl) userEl.value = '';
    if (pinEl) pinEl.value = '';
  }
  if (screen) screen.classList.remove('hidden');
  document.body.classList.add('auth-locked');
  if (userEl && !errMsg) setTimeout(() => userEl.focus(), 50);
}

function hideLoginScreen() {
  const screen = document.getElementById('login-screen');
  if (screen) screen.classList.add('hidden');
  document.body.classList.remove('auth-locked');
}

function submitLogin() {
  const userEl = document.getElementById('login-username');
  const pinEl = document.getElementById('login-pin');
  const remEl = document.getElementById('login-remember');
  const uname = (userEl ? userEl.value : '').trim().toLowerCase();
  const pin = pinEl ? pinEl.value.trim() : '';
  if (!uname || !pin) {
    showLoginScreen('Masukkan username dan password.');
    return;
  }
  const member = db.tim.find(m => m.username && m.username.toLowerCase() === uname && m.pin);
  if (!member) {
    showLoginScreen('Username tidak ditemukan atau akun belum diaktifkan oleh SPV.');
    return;
  }
  if (member.pin !== pin) {
    showLoginScreen('Password salah. Coba lagi atau hubungi SPV.');
    if (pinEl) pinEl.focus();
    return;
  }
  currentAuthMemberId = member.id;
  saveAuthSession(member, remEl ? !!remEl.checked : true);
  prevSpvStatusMap = null;
  prevTeamTaskSet = null;
  hideLoginScreen();
  applyAuthUI();
  renderAll({ skipCloud: true });
  if (member.akses === 'spv') {
    aktifkanTab(loadTabAktif());
    cekPengingatRefresh(false);
  }
  seedNotificationBaseline();
}

function logoutAuth() {
  currentAuthMemberId = null;
  prevSpvStatusMap = null;
  prevTeamTaskSet = null;
  clearAuthSession();
  document.body.classList.remove('team-mode');
  showLoginScreen('');
}

function initAuth() {
  const saved = readSavedAuthSession();
  if (saved) {
    const member = db.tim.find(m => m.id === saved.memberId) ||
      db.tim.find(m => (m.username || '').toLowerCase() === (saved.username || '').toLowerCase());
    if (member) {
      currentAuthMemberId = member.id;
      hideLoginScreen();
      applyAuthUI();
      seedNotificationBaseline();
      return true;
    }
  }
  showLoginScreen('');
  return false;
}

function applyAuthUI() {
  const user = getCurrentAuthUser();
  const badge = document.getElementById('auth-user-badge');
  const menuUserInfo = document.getElementById('menu-user-info');
  const subtitle = document.getElementById('header-subtitle');

  if (!user) {
    if (badge) badge.classList.add('hidden');
    return;
  }

  if (badge) {
    badge.innerHTML = `<span class="pic-dot" style="background:${esc(user.warna || '#7c9eff')}"></span><span>${esc(user.nama)}</span>`;
  }
  if (menuUserInfo) {
    menuUserInfo.textContent = `Akun: ${user.nama} (${user.akses === 'spv' ? 'SPV' : 'Tim'})`;
  }

  const isTeam = user.akses !== 'spv';
  document.body.classList.toggle('team-mode', isTeam);

  const teamPanel = document.getElementById('panel-team-view');
  if (isTeam) {
    document.querySelectorAll('.panel').forEach(p => {
      if (p.id !== 'panel-team-view') p.classList.add('hidden');
    });
    if (teamPanel) teamPanel.classList.remove('hidden');
    if (subtitle) {
      subtitle.innerHTML = `Mode Anggota Tim — lihat tugas Anda dan perbarui status progres atau kendala secara real-time.`;
    }
    renderTeamView();
  } else {
    if (teamPanel) teamPanel.classList.add('hidden');
    if (subtitle) {
      subtitle.innerHTML = `Data otomatis tersimpan di browser (anti-hilang saat refresh). Hubungkan <b>Cloud Sync (Firebase)</b> untuk sinkronisasi real-time antar perangkat.`;
    }
  }
  if (typeof refreshChatAuthState === 'function') {
    refreshChatAuthState();
  }
  updateNotifSoundButton();
}

function setTeamFilter(mode) {
  teamFilterMode = mode || 'aktif';
  renderTeamView();
}

function renderTeamView() {
  const user = getCurrentAuthUser();
  const panel = document.getElementById('panel-team-view');
  if (!panel || !user || user.akses === 'spv') return;

  const myTasks = [];
  db.proyek.forEach(p => {
    p.tugas.forEach(t => {
      if (t.pic === user.id) myTasks.push({ p, t });
    });
  });

  const today = todayStr();
  const activeCount = myTasks.filter(x => x.t.status !== 'main').length;
  const urgentCount = myTasks.filter(x => x.t.status !== 'main' && x.t.prioritas === 'urgent').length;
  const dueOrLateCount = myTasks.filter(x => x.t.status !== 'main' && x.t.deadline && diffDays(today, x.t.deadline) <= 0).length;

  let filtered = myTasks;
  if (teamFilterMode === 'aktif') {
    filtered = myTasks.filter(x => x.t.status !== 'main');
  } else if (teamFilterMode === 'review') {
    filtered = myTasks.filter(x => x.t.status === 'review');
  } else if (teamFilterMode === 'blocked') {
    filtered = myTasks.filter(x => x.t.status === 'blocked');
  }

  const myDoneAll = getTeamDoneAll(user);
  const myDoneFiltered = getTeamDoneFiltered(user);
  const myDone = teamDoneShowAll ? myDoneFiltered : myDoneFiltered.slice(0, 10);
  const doneProjects = [...new Set(myDoneAll.map(s => s.proyek).filter(Boolean))].sort();
  const hasDoneFilter = !!(teamDoneFilter.dari || teamDoneFilter.sampai || teamDoneFilter.proyek || teamDoneFilter.q);

  const teamStatusOpts = (sel) => STATUS_LIST
    .filter(s => s.key !== 'main' || sel === 'main')
    .map(s => `<option value="${s.key}" ${sel === s.key ? 'selected' : ''}>${s.label}</option>`)
    .join('');

  const renderSingleTeamCard = (p, t, num) => {
    const prio = t.prioritas || 'biasa';
    const prioCls = prio === 'urgent' ? 'prio-urgent' : prio === 'sedang' ? 'prio-sedang' : '';
    const isMain = t.status === 'main';
    const canSubmitReview = t.status !== 'review' && !isMain;
    return `
      <div class="team-card ${prioCls}">
        <div class="team-card-top">
          <div class="num">${num}.</div>
          <div class="text">
            <div class="title-line">
              <span style="font-weight:600;color:var(--t1);${isMain ? 'text-decoration:line-through;color:var(--t3);' : ''}">${esc(t.teks)}</span>
              ${STATUS_BADGE[t.status] || ''}
              ${prio === 'urgent' ? '<span class="badge red">Urgent</span>' : prio === 'sedang' ? '<span class="badge orange">Sedang</span>' : ''}
              ${renderDeadlineBadge(t)}
            </div>
            <div class="meta">Proyek: <b>${esc(p.nama)}</b> • Dibuat: ${formatTanggal(t.dibuat)}</div>
            ${t.detail ? `<div class="task-detail" style="cursor:default;">Detail: ${esc(t.detail)}</div>` : ''}
            ${t.catatan ? `<div class="task-note" style="cursor:default;">Catatan: ${esc(t.catatan)}</div>` : ''}
            ${typeof renderTaskAttachmentsStrip === 'function' ? renderTaskAttachmentsStrip(t, `proyek|${p.id}|${t.id}`, false) : ''}
          </div>
        </div>
        <div class="team-card-actions">
          <select class="status-select" onchange="teamSetTaskStatus('${p.id}','${t.id}',this.value)" ${isMain ? 'disabled' : ''}>
            ${teamStatusOpts(t.status)}
          </select>
          ${canSubmitReview ? `<button type="button" class="success small" onclick="teamSetTaskStatus('${p.id}','${t.id}','review')">Ajukan Review SPV</button>` : ''}
          <input type="file" id="team-img-${p.id}-${t.id}" accept="image/*" multiple class="hidden" onchange="teamUploadTaskImages('${p.id}','${t.id}', this)">
          <button type="button" class="ghost small" onclick="document.getElementById('team-img-${p.id}-${t.id}').click()">+ Upload Gambar</button>
          <button type="button" class="ghost small" onclick="teamEditTaskNote('${p.id}','${t.id}')">Catatan / Kendala</button>
        </div>
      </div>
    `;
  };

  const getParallelKey = (t) => {
    if (!t || t.status === 'main' || !t.targetJam || !/^\d{2}:\d{2}$/.test(t.targetJam)) return '';
    const d = t.deadline || t.mulai || today;
    return `${d}|${t.targetJam}`;
  };

  const parallelBuckets = new Map();
  filtered.forEach(({ p, t }, idx) => {
    const k = getParallelKey(t);
    if (!k) return;
    if (!parallelBuckets.has(k)) parallelBuckets.set(k, []);
    parallelBuckets.get(k).push({ p, t, num: idx + 1 });
  });

  const renderedParallelKeys = new Set();
  const teamTasksHtml = filtered.length ? filtered.map(({ p, t }, idx) => {
    const k = getParallelKey(t);
    const bucket = k ? parallelBuckets.get(k) : null;
    if (bucket && bucket.length > 1) {
      if (renderedParallelKeys.has(k)) return '';
      renderedParallelKeys.add(k);
      const [datePart, jamPart] = k.split('|');
      const dateLabel = datePart === today ? 'Hari Ini' : formatTglPendek(datePart);
      return `
        <div class="team-parallel-group">
          <div class="team-parallel-head">
            <span>Dikerjakan Bersamaan — Target Selesai Pukul ${esc(jamPart)} (${esc(dateLabel)})</span>
            <span class="badge blue">${bucket.length} Tugas Paralel</span>
          </div>
          <div class="team-parallel-grid">
            ${bucket.map(item => renderSingleTeamCard(item.p, item.t, item.num)).join('')}
          </div>
        </div>
      `;
    }
    return renderSingleTeamCard(p, t, idx + 1);
  }).join('') : '<div class="empty">Tidak ada tugas pada filter ini.</div>';

  panel.innerHTML = `
    <div class="team-view-head">
      <div>
        <h2 style="font-size:17px;color:var(--t1);margin-bottom:2px;">Tugas Saya — ${esc(user.nama)}</h2>
        <div style="font-size:12.5px;color:var(--t3);">${esc(user.role || 'Anggota Tim IT')} • Pembaruan otomatis terkirim ke SPV</div>
      </div>
      <div class="team-kpi-row">
        <span class="badge blue">Aktif: ${activeCount}</span>
        ${urgentCount ? `<span class="badge red">Urgent: ${urgentCount}</span>` : ''}
        ${dueOrLateCount ? `<span class="badge orange">Deadline/Telat: ${dueOrLateCount}</span>` : ''}
      </div>
    </div>

    <div class="team-filter-pills">
      <button type="button" class="workload-pill ${teamFilterMode === 'aktif' ? 'active' : ''}" onclick="setTeamFilter('aktif')">Tugas Aktif (${activeCount})</button>
      <button type="button" class="workload-pill ${teamFilterMode === 'review' ? 'active' : ''}" onclick="setTeamFilter('review')">Review SPV (${myTasks.filter(x => x.t.status === 'review').length})</button>
      <button type="button" class="workload-pill ${teamFilterMode === 'blocked' ? 'active' : ''}" onclick="setTeamFilter('blocked')">Kendala / Blocked (${myTasks.filter(x => x.t.status === 'blocked').length})</button>
      <button type="button" class="workload-pill ${teamFilterMode === 'semua' ? 'active' : ''}" onclick="setTeamFilter('semua')">Semua (${myTasks.length})</button>
    </div>

    <div class="team-task-list">
      ${teamTasksHtml}
    </div>

    ${myDoneAll.length ? `
      <div class="team-done-section">
        <div class="team-done-header">
          <div class="section-title" style="margin:0;">Riwayat Selesai Terbaru (${myDoneFiltered.length}${hasDoneFilter ? ` dari ${myDoneAll.length}` : ''})</div>
          <div class="team-done-actions">
            <button type="button" class="success small" onclick="bukaTemplateWA('team_selesai')">Kirim WA</button>
            <button type="button" class="primary small" onclick="cetakTeamDone()">Save PDF</button>
          </div>
        </div>
        <div class="team-done-filters">
          <input type="text" id="team-done-search" placeholder="Cari tugas, proyek, atau catatan..." value="${esc(teamDoneFilter.q)}" oninput="setTeamDoneFilter('q', this.value)">
          <label class="team-done-date-wrap">
            <span>Dari</span>
            <input type="date" value="${esc(teamDoneFilter.dari)}" onchange="setTeamDoneFilter('dari', this.value)">
          </label>
          <label class="team-done-date-wrap">
            <span>Sampai</span>
            <input type="date" value="${esc(teamDoneFilter.sampai)}" onchange="setTeamDoneFilter('sampai', this.value)">
          </label>
          <select onchange="setTeamDoneFilter('proyek', this.value)">
            <option value="">Semua Proyek</option>
            ${doneProjects.map(pr => `<option value="${esc(pr)}" ${teamDoneFilter.proyek === pr ? 'selected' : ''}>${esc(pr)}</option>`).join('')}
          </select>
          ${hasDoneFilter ? `<button type="button" class="ghost small" onclick="resetTeamDoneFilter()">Reset</button>` : ''}
        </div>
        <div class="team-done-list">
          ${myDone.length ? myDone.map((s, i) => {
            const onTimeBadge = s.deadline
              ? (s.tanggal <= s.deadline ? '<span class="badge green">Tepat Waktu</span>' : '<span class="badge red">Lewat Deadline</span>')
              : '';
            return `
              <div class="team-done-item">
                <div class="team-done-main">
                  <span>${i + 1}. ${esc(s.teks)}</span>
                  ${onTimeBadge}
                  ${s.catatan ? `<div class="team-done-note">Catatan: ${esc(s.catatan)}</div>` : ''}
                  ${typeof renderTaskAttachmentsStrip === 'function' ? renderTaskAttachmentsStrip(s, '', false, false) : ''}
                </div>
                <span class="team-done-meta">${esc(s.proyek || '-')} • ${formatTglPendek(s.tanggal)}</span>
              </div>
            `;
          }).join('') : '<div class="empty">Tidak ada riwayat selesai yang cocok dengan filter.</div>'}
        </div>
        ${myDoneFiltered.length > 10 ? `
          <div class="show-more-wrap">
            <button type="button" class="ghost small" onclick="toggleTeamDoneShowAll()">
              ${teamDoneShowAll ? 'Tampilkan 10 Terbaru' : `See All (${myDoneFiltered.length - 10} lainnya)`}
            </button>
          </div>
        ` : ''}
      </div>
    ` : ''}
  `;
  if (typeof hydrateTaskThumbnails === 'function') {
    hydrateTaskThumbnails(panel);
  }
}

async function teamUploadTaskImages(proyekId, tugasId, inputEl) {
  const p = db.proyek.find(x => x.id === proyekId);
  const t = p?.tugas.find(x => x.id === tugasId);
  if (!t || !inputEl || !inputEl.files || !inputEl.files.length) return;
  if (typeof uploadImagesToTask !== 'function') return;
  const prevLen = Array.isArray(t.lampiran) ? t.lampiran.length : 0;
  const isDraft = t.status !== 'review';
  const count = await uploadImagesToTask(t, inputEl.files, 'review', isDraft);
  inputEl.value = '';
  if (count > 0) {
    const liveTask = db.proyek.find(x => x.id === proyekId)?.tugas.find(x => x.id === tugasId);
    if (liveTask && liveTask !== t && Array.isArray(t.lampiran)) {
      if (!Array.isArray(liveTask.lampiran)) liveTask.lampiran = [];
      t.lampiran.slice(prevLen).forEach(att => liveTask.lampiran.push(att));
    }
    renderAll();
  }
}

function getTeamDoneAll(user) {
  if (!user) return [];
  return db.selesai
    .filter(s => s.pic === user.id || s.picNama === user.nama)
    .slice()
    .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
}

function getTeamDoneFiltered(user) {
  const q = (teamDoneFilter.q || '').trim().toLowerCase();
  return getTeamDoneAll(user).filter(s => {
    if (teamDoneFilter.dari && (s.tanggal || '') < teamDoneFilter.dari) return false;
    if (teamDoneFilter.sampai && (s.tanggal || '') > teamDoneFilter.sampai) return false;
    if (teamDoneFilter.proyek && (s.proyek || '') !== teamDoneFilter.proyek) return false;
    if (!q) return true;
    return [s.teks, s.proyek, s.detail, s.catatan].some(v => (v || '').toLowerCase().includes(q));
  });
}

function getTeamDonePeriodLabel() {
  if (!teamDoneFilter.dari && !teamDoneFilter.sampai) return 'Semua Waktu';
  return `${teamDoneFilter.dari ? formatTglPendek(teamDoneFilter.dari) : '...'} - ${teamDoneFilter.sampai ? formatTglPendek(teamDoneFilter.sampai) : '...'}`;
}

function setTeamDoneFilter(field, value) {
  teamDoneFilter[field] = value || '';
  const isSearch = field === 'q';
  const selStart = isSearch ? document.getElementById('team-done-search')?.selectionStart : null;
  renderTeamView();
  if (isSearch) {
    const el = document.getElementById('team-done-search');
    if (el) {
      el.focus();
      if (typeof selStart === 'number') el.setSelectionRange(selStart, selStart);
    }
  }
}

function resetTeamDoneFilter() {
  teamDoneFilter = { dari: '', sampai: '', proyek: '', q: '' };
  renderTeamView();
}

function toggleTeamDoneShowAll() {
  teamDoneShowAll = !teamDoneShowAll;
  renderTeamView();
}

function cetakTeamDone() {
  const user = getCurrentAuthUser();
  const area = document.getElementById('print-tim-area');
  if (!user || !area) return;

  const items = getTeamDoneFiltered(user);
  const labelPeriode = getTeamDonePeriodLabel();
  const labelProyek = teamDoneFilter.proyek || 'Semua Proyek';

  let html = `<div class="print-header">
    <div class="print-title">LAPORAN TUGAS SELESAI — ${esc(user.nama.toUpperCase())}</div>
    <div class="print-meta">Role: <b>${esc(user.role || 'Anggota Tim IT')}</b> | Periode: <b>${labelPeriode}</b> | Proyek: <b>${esc(labelProyek)}</b> | Total: <b>${items.length} tugas</b> | Dicetak: <b>${formatTanggal(todayStr())}</b></div>
  </div>`;

  if (!items.length) {
    html += '<div class="empty">Tidak ada tugas selesai pada filter yang dipilih.</div>';
  } else {
    html += `<div class="report-table-wrap"><table class="report-table">
      <thead><tr><th style="width:34px;">No</th><th>Tanggal Selesai</th><th>Proyek</th><th>Tugas</th><th>Ketepatan</th><th>Catatan / Detail</th></tr></thead>
      <tbody>${items.map((s, idx) => {
        const ket = s.deadline
          ? (s.tanggal <= s.deadline ? '<span class="badge green">Tepat Waktu</span>' : '<span class="badge red">Lewat Deadline</span>')
          : '-';
        const extra = [s.detail, s.catatan].filter(Boolean).join(' | ');
        return `<tr>
          <td>${idx + 1}</td>
          <td>${s.tanggal ? formatTglPendek(s.tanggal) : '-'}</td>
          <td>${esc(s.proyek || '-')}</td>
          <td>${esc(s.teks)}</td>
          <td>${ket}</td>
          <td>${esc(extra || '-')}</td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>`;
  }

  area.innerHTML = html;
  document.body.classList.add('printing-tim');
  const cleanup = () => { document.body.classList.remove('printing-tim'); };
  window.addEventListener('afterprint', cleanup, { once: true });
  window.print();
  setTimeout(cleanup, 1200);
}

function teamSetTaskStatus(proyekId, tugasId, status) {
  const p = db.proyek.find(x => x.id === proyekId);
  const t = p?.tugas.find(x => x.id === tugasId);
  if (!t) return;
  if (status === 'main' && !isSpvUser()) {
    alert('Status Selesai di Main hanya dapat di-ACC oleh SPV. Silakan pilih "Review SPV".');
    renderTeamView();
    return;
  }
  t.status = status;
  if (status === 'review' && Array.isArray(t.lampiran)) {
    t.lampiran.forEach(att => {
      if (att && att.draft) delete att.draft;
    });
  }
  if (status === 'blocked' && !t.catatan) {
    const note = prompt('Tuliskan kendala yang dialami (opsional):', '');
    if (note && note.trim()) t.catatan = note.trim();
  }
  renderAll();
}

function teamEditTaskNote(proyekId, tugasId) {
  const p = db.proyek.find(x => x.id === proyekId);
  const t = p?.tugas.find(x => x.id === tugasId);
  if (!t) return;
  const val = prompt('Tulis catatan progres atau kendala:', t.catatan || '');
  if (val === null) return;
  t.catatan = val.trim();
  renderAll();
}

// ====== REAL-TIME TWO-WAY POP-UP NOTIFICATIONS ======
function buildSpvStatusSnapshot() {
  const map = {};
  db.proyek.forEach(p => {
    p.tugas.forEach(t => {
      map[t.id] = { status: t.status, catatan: t.catatan || '', teks: t.teks, proyek: p.nama, pic: t.pic || '' };
    });
  });
  return map;
}

function buildTeamTaskSet(memberId) {
  const set = new Set();
  db.proyek.forEach(p => {
    p.tugas.forEach(t => {
      if (t.pic === memberId && t.status !== 'main') set.add(t.id);
    });
  });
  return set;
}

function seedNotificationBaseline() {
  const user = getCurrentAuthUser();
  if (!user) return;
  if (user.akses === 'spv') {
    prevSpvStatusMap = buildSpvStatusSnapshot();
  } else {
    const set = buildTeamTaskSet(user.id);
    prevTeamTaskSet = set;
    try {
      localStorage.setItem(SEEN_TASKS_KEY_PREFIX + user.id, JSON.stringify(Array.from(set)));
    } catch (e) {}
  }
}

function checkRealtimeNotifications(isRemote) {
  const user = getCurrentAuthUser();
  if (!user || !isRemote) return;

  if (user.akses === 'spv') {
    const nextMap = buildSpvStatusSnapshot();
    if (!prevSpvStatusMap) {
      prevSpvStatusMap = nextMap;
      return;
    }
    const changes = [];
    Object.keys(nextMap).forEach(tid => {
      const cur = nextMap[tid];
      const prev = prevSpvStatusMap[tid];
      if (!prev) return;
      if (cur.status !== prev.status && ['review', 'blocked', 'lokal', 'staging'].includes(cur.status)) {
        const picNama = getPicInfo(cur.pic)?.nama || 'Tim';
        const stLabel = STATUS_LIST.find(s => s.key === cur.status)?.label || cur.status;
        changes.push({
          title: `${picNama} → ${stLabel}`,
          teks: cur.teks,
          meta: `Proyek: ${cur.proyek}${cur.catatan ? ' • Catatan: ' + cur.catatan : ''}`
        });
      }
    });
    prevSpvStatusMap = nextMap;
    if (changes.length) {
      showRealtimeNotifModal('Update Progres dari Tim', changes);
    }
  } else {
    if (!prevTeamTaskSet) {
      try {
        const raw = localStorage.getItem(SEEN_TASKS_KEY_PREFIX + user.id);
        prevTeamTaskSet = raw ? new Set(JSON.parse(raw)) : buildTeamTaskSet(user.id);
      } catch (e) {
        prevTeamTaskSet = buildTeamTaskSet(user.id);
      }
    }
    const newTasks = [];
    const nextSet = new Set();
    db.proyek.forEach(p => {
      p.tugas.forEach(t => {
        if (t.pic === user.id && t.status !== 'main') {
          nextSet.add(t.id);
          if (!prevTeamTaskSet.has(t.id)) {
            const prio = (t.prioritas || 'biasa').toUpperCase();
            const dl = t.deadline ? ` | DL: ${formatTglPendek(t.deadline)}` : '';
            newTasks.push({
              title: `[${p.nama}] Prioritas: ${prio}${dl}`,
              teks: t.teks,
              meta: t.detail || t.catatan || 'Tugas baru dari SPV'
            });
          }
        }
      });
    });
    prevTeamTaskSet = nextSet;
    try {
      localStorage.setItem(SEEN_TASKS_KEY_PREFIX + user.id, JSON.stringify(Array.from(nextSet)));
    } catch (e) {}
    if (newTasks.length) {
      showRealtimeNotifModal('Tugas Baru dari SPV', newTasks);
    }
  }
}

function isNotifSoundEnabled() {
  try {
    return localStorage.getItem(NOTIF_SOUND_KEY) !== 'off';
  } catch (e) {
    return true;
  }
}

function updateNotifSoundButton() {
  const btn = document.getElementById('btn-sound-toggle');
  if (!btn) return;
  const on = isNotifSoundEnabled();
  btn.textContent = on ? 'Suara: ON' : 'Suara: OFF';
  btn.title = on ? 'Suara notifikasi aktif (klik untuk matikan)' : 'Suara notifikasi mati (klik untuk aktifkan)';
}

function getNotifAudioContext() {
  const Ctx = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
  if (!Ctx) return null;
  if (!notifAudioCtx) notifAudioCtx = new Ctx();
  if (notifAudioCtx.state === 'suspended') {
    notifAudioCtx.resume().catch(() => {});
  }
  return notifAudioCtx;
}

function playNotifSound(kind) {
  if (!isNotifSoundEnabled()) return;
  try {
    const ctx = getNotifAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = kind === 'chat'
      ? [{ f: 587.33, t: 0, d: 0.11 }, { f: 880, t: 0.09, d: 0.16 }]
      : [{ f: 523.25, t: 0, d: 0.1 }, { f: 659.25, t: 0.09, d: 0.1 }, { f: 783.99, t: 0.18, d: 0.18 }];

    notes.forEach(n => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.exponentialRampToValueAtTime(0.14, now + n.t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    });
  } catch (e) {}
}

function toggleNotifSound() {
  const nextOn = !isNotifSoundEnabled();
  try {
    localStorage.setItem(NOTIF_SOUND_KEY, nextOn ? 'on' : 'off');
  } catch (e) {}
  updateNotifSoundButton();
  if (nextOn) {
    playNotifSound('chat');
  }
}

if (typeof document !== 'undefined') {
  const unlockOnce = () => {
    try { getNotifAudioContext(); } catch (e) {}
  };
  document.addEventListener('pointerdown', unlockOnce, { once: true, passive: true });
  document.addEventListener('keydown', unlockOnce, { once: true, passive: true });
}

function showRealtimeNotifModal(heading, items) {
  const titleEl = document.getElementById('notif-rt-title');
  const bodyEl = document.getElementById('notif-rt-body');
  const modal = document.getElementById('modal-notif-realtime');
  if (!titleEl || !bodyEl || !modal) return;
  titleEl.textContent = heading;
  bodyEl.innerHTML = items.map(it => `
    <div class="reminder-item" style="padding:10px 12px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--bg-card);margin-bottom:8px;">
      <div style="font-size:11.5px;font-weight:600;color:var(--accent);margin-bottom:2px;">${esc(it.title)}</div>
      <div style="font-size:13.5px;font-weight:600;color:var(--t1);">${esc(it.teks)}</div>
      ${it.meta ? `<div style="font-size:12px;color:var(--t2);margin-top:3px;">${esc(it.meta)}</div>` : ''}
    </div>
  `).join('');
  modal.classList.remove('hidden');
  playNotifSound('task');
}

function tutupModalNotifRealtime() {
  document.getElementById('modal-notif-realtime')?.classList.add('hidden');
}
