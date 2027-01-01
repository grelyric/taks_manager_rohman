// ============================================================
// TAB 2: CATATAN (UMUM, SPV & PLAN / NEXT TASK)
// ============================================================
const CATATAN_TAB_KEY = 'task_manager_it_catatan_tab';
let catatanSubTab = 'umum';
try {
  const savedCt = localStorage.getItem(CATATAN_TAB_KEY);
  if (savedCt === 'umum' || savedCt === 'spv' || savedCt === 'plan') catatanSubTab = savedCt;
} catch (e) {}

function setCatatanSubTab(tab) {
  catatanSubTab = (tab === 'spv' || tab === 'plan') ? tab : 'umum';
  try { localStorage.setItem(CATATAN_TAB_KEY, catatanSubTab); } catch (e) {}
  updateCatatanSubTabUI();
  renderCatatan();
  updateSearchInfo();
}

function updateCatatanSubTabUI() {
  document.querySelectorAll('.subtab[data-catatan-tab]').forEach(el => {
    el.classList.toggle('active', el.dataset.catatanTab === catatanSubTab);
  });
  const umumCount = db.catatan.filter(c => (c.kategori || 'umum') === 'umum').length;
  const spvCount = db.catatan.filter(c => c.kategori === 'spv').length;
  const planCount = db.catatan.filter(c => c.kategori === 'plan').length;
  const bU = document.getElementById('subtab-badge-umum');
  const bS = document.getElementById('subtab-badge-spv');
  const bP = document.getElementById('subtab-badge-plan');
  if (bU) bU.textContent = umumCount;
  if (bS) bS.textContent = spvCount;
  if (bP) bP.textContent = planCount;

  const inp = document.getElementById('catatan-input');
  if (inp) {
    if (catatanSubTab === 'plan') {
      inp.placeholder = 'Tulis rencana tugas selanjutnya (Plan / Next Task) saat tugas aktif mulai habis...';
    } else if (catatanSubTab === 'spv') {
      inp.placeholder = 'Tulis catatan khusus SPV di sini...';
    } else {
      inp.placeholder = 'Tulis catatan tugas baru di sini...';
    }
  }
  const planProySel = document.getElementById('catatan-plan-proyek');
  if (planProySel) planProySel.style.display = catatanSubTab === 'plan' ? '' : 'none';
  const btnAdd = document.getElementById('btn-tambah-catatan');
  if (btnAdd) btnAdd.textContent = catatanSubTab === 'plan' ? 'Tambah Plan' : 'Tambah Catatan';
  const btnWa = document.getElementById('btn-wa-catatan');
  if (btnWa) btnWa.textContent = catatanSubTab === 'plan' ? 'Kirim Plan ke WA' : 'Kirim Daftar Catatan ke WA';
  const btnImportPlan = document.getElementById('btn-import-ai-plan');
  if (btnImportPlan) btnImportPlan.style.display = catatanSubTab === 'plan' ? '' : 'none';
}

function tambahCatatan() {
  const ta = document.getElementById('catatan-input');
  const teks = ta.value.trim();
  if (!teks) return alert(catatanSubTab === 'plan' ? 'Tulis rencana tugas dulu!' : 'Tulis catatan dulu!');
  const targetProyekId = catatanSubTab === 'plan'
    ? (document.getElementById('catatan-plan-proyek')?.value || '')
    : '';
  db.catatan.push({
    id: uid(), teks, dibuat: todayStr(),
    status: 'todo', infoGrup: false,
    prioritas: 'biasa',
    pic: '', mulai: '', deadline: '', catatan: '', detail: '',
    menunggu: '', menungguSejak: '',
    targetProyekId,
    kategori: catatanSubTab
  });
  ta.value = '';
  renderAll();
}

async function hapusCatatan(id) {
  if (cekKunci()) return;
  if (!confirm('Hapus catatan ini?')) return;
  const target = db.catatan.find(x => x.id === id);
  if (target && Array.isArray(target.lampiran) && typeof deleteMediaLocal === 'function') {
    for (const att of target.lampiran) {
      await deleteMediaLocal(att.id);
      if (typeof deleteMediaCloud === 'function') await deleteMediaCloud(att.id);
    }
  }
  const refId = `catatan|${id}`;
  db.todo = db.todo.filter(t => t.refId !== refId);
  db.catatan = db.catatan.filter(x => x.id !== id);
  renderAll();
}

async function catatanUploadImages(catatanId, inputEl) {
  const c = db.catatan.find(x => x.id === catatanId);
  if (!c || !inputEl || !inputEl.files || !inputEl.files.length) return;
  if (typeof uploadImagesToTask !== 'function') return;
  const prevLen = Array.isArray(c.lampiran) ? c.lampiran.length : 0;
  const count = await uploadImagesToTask(c, inputEl.files, 'spv');
  inputEl.value = '';
  if (count > 0) {
    const liveC = db.catatan.find(x => x.id === catatanId);
    if (liveC && liveC !== c && Array.isArray(c.lampiran)) {
      if (!Array.isArray(liveC.lampiran)) liveC.lampiran = [];
      c.lampiran.slice(prevLen).forEach(att => liveC.lampiran.push(att));
    }
    renderAll();
  }
}

function pindahkanCatatanObjekKeProyek(c, proyekObj) {
  const newTugasId = uid();
  proyekObj.tugas.push({
    id: newTugasId,
    teks: c.teks,
    status: c.status || 'todo',
    infoGrup: !!c.infoGrup,
    dibuat: todayStr(),
    prioritas: c.prioritas || 'biasa',
    pic: c.pic || '',
    mulai: c.mulai || '',
    deadline: c.deadline || '',
    targetDurasi: c.targetDurasi || '',
    targetSatuan: c.targetSatuan === 'jam' ? 'jam' : 'menit',
    targetJam: c.targetJam || '',
    catatan: c.catatan || '',
    detail: c.detail || '',
    lampiran: Array.isArray(c.lampiran) ? c.lampiran : [],
    menunggu: c.menunggu || '',
    menungguSejak: c.menungguSejak || ''
  });

  const oldRef = `catatan|${c.id}`;
  const newRef = `proyek|${proyekObj.id}|${newTugasId}`;
  db.todo.forEach(t => { if (t.refId === oldRef) t.refId = newRef; });

  db.catatan = db.catatan.filter(x => x.id !== c.id);
  renderAll();
  alert('✅ Dipindah ke proyek: ' + proyekObj.nama);
}

function pindahCatatanKeProyek(catatanId) {
  const c = db.catatan.find(x => x.id === catatanId);
  if (!c) return;
  if (!db.proyek.length) return alert('Belum ada proyek. Buat proyek dulu di tab Tugas Utama.');
  const daftar = db.proyek.map((p, i) => `${i+1}. ${p.nama}`).join('\n');
  const pilih = prompt(`Pindah ke proyek mana?\n\n${daftar}\n\nKetik nomor:`, '1');
  if (!pilih) return;
  const idx = parseInt(pilih) - 1;
  if (isNaN(idx) || !db.proyek[idx]) return alert('Nomor tidak valid.');
  pindahkanCatatanObjekKeProyek(c, db.proyek[idx]);
}

function aktifkanPlanKeProyek(catatanId) {
  const c = db.catatan.find(x => x.id === catatanId);
  if (!c) return;
  if (c.targetProyekId) {
    const targetP = db.proyek.find(p => p.id === c.targetProyekId);
    if (targetP) {
      if (!confirm(`Aktifkan plan "${c.teks}" ke proyek "${targetP.nama}"?`)) return;
      pindahkanCatatanObjekKeProyek(c, targetP);
      return;
    }
  }
  pindahCatatanKeProyek(catatanId);
}

function pindahKategoriCatatan(catatanId, targetKategori) {
  const c = db.catatan.find(x => x.id === catatanId);
  if (!c) return;
  c.kategori = (targetKategori === 'spv' || targetKategori === 'plan') ? targetKategori : 'umum';
  renderAll();
}

function getCatatanFiltered() {
  const listByTab = db.catatan.filter(c => (c.kategori || 'umum') === catatanSubTab);
  const q = searchCatatan;
  const dari = document.getElementById('catatan-dari')?.value || '';
  const sampai = document.getElementById('catatan-sampai')?.value || '';
  return listByTab.filter(c => {
    if (dari && (c.dibuat || '') < dari) return false;
    if (sampai && (c.dibuat || '') > sampai) return false;
    if (q) {
      const m = c.teks.toLowerCase().includes(q) ||
        (c.catatan || '').toLowerCase().includes(q) ||
        (c.detail || '').toLowerCase().includes(q);
      if (!m) return false;
    }
    return true;
  });
}

function resetFilterCatatan() {
  const d1 = document.getElementById('catatan-dari');
  const d2 = document.getElementById('catatan-sampai');
  if (d1) d1.value = '';
  if (d2) d2.value = '';
  renderCatatan();
  updateSearchInfo();
}

function renderCatatan() {
  updateCatatanSubTabUI();
  const box = document.getElementById('list-catatan');
  const listByTab = db.catatan.filter(c => (c.kategori || 'umum') === catatanSubTab);
  if (!listByTab.length) {
    const emptyMsg = catatanSubTab === 'plan'
      ? 'Belum ada Plan / Next Task. Siapkan rencana tugas berikutnya di sini.'
      : (catatanSubTab === 'spv' ? 'Belum ada catatan SPV.' : 'Belum ada catatan umum.');
    box.innerHTML = `<div class="empty">${emptyMsg}</div>`;
    return;
  }

  const q = searchCatatan;
  const catatanTampil = getCatatanFiltered();

  if (!catatanTampil.length) {
    box.innerHTML = '<div class="empty">Tidak ada catatan yang cocok dengan filter atau pencarian.</div>';
    return;
  }

  box.innerHTML = catatanTampil.map((c, idxTab) => {
    const i = idxTab;
    const refId = `catatan|${c.id}`;
    const inTodo = isRefInTodo(refId);
    const prio = c.prioritas || 'biasa';
    const prioClass = prio === 'sedang' ? 'prio-sedang' : prio === 'urgent' ? 'prio-urgent' : '';
    const detailHtml = c.detail
      ? `<div class="task-detail" onclick="bukaModalAtur('${refId}')" title="Klik untuk atur">Detail: ${highlight(c.detail, q)}</div>`
      : '';
    const noteHtml = c.catatan
      ? `<div class="task-note" onclick="bukaModalAtur('${refId}')" title="Klik untuk atur">${highlight(c.catatan, q)}</div>`
      : '';
    const targetProyekNama = (c.kategori === 'plan' && c.targetProyekId)
      ? (db.proyek.find(p => p.id === c.targetProyekId)?.nama || '')
      : '';
    const targetProyekBadge = targetProyekNama
      ? `<span class="badge blue">Target Proyek: ${esc(targetProyekNama)}</span>`
      : '';
    const actionBtns = c.kategori === 'plan'
      ? `<button class="primary small" onclick="aktifkanPlanKeProyek('${c.id}')" title="Masukkan ke Tugas Utama sebagai tugas aktif">Aktifkan ke Tugas Utama</button>
         <button class="ghost small" onclick="pindahKategoriCatatan('${c.id}','spv')">Ke SPV</button>
         <input type="file" id="cat-img-${c.id}" accept="image/*" multiple class="hidden" onchange="catatanUploadImages('${c.id}', this)">
         <button type="button" class="ghost small" onclick="document.getElementById('cat-img-${c.id}').click()">+ Gambar</button>
         <button class="ghost small" onclick="bukaModalAtur('${refId}')">Atur</button>
         <button class="danger small" onclick="hapusCatatan('${c.id}')">Hapus</button>`
      : `<button class="primary small" onclick="pindahCatatanKeProyek('${c.id}')">Ke Proyek</button>
         ${catatanSubTab === 'spv'
           ? `<button class="ghost small" onclick="pindahKategoriCatatan('${c.id}','umum')">Ke Umum</button>`
           : `<button class="ghost small" onclick="pindahKategoriCatatan('${c.id}','spv')">Ke SPV</button>`}
         <button class="ghost small" onclick="pindahKategoriCatatan('${c.id}','plan')">Ke Plan</button>
         <input type="file" id="cat-img-${c.id}" accept="image/*" multiple class="hidden" onchange="catatanUploadImages('${c.id}', this)">
         <button type="button" class="ghost small" onclick="document.getElementById('cat-img-${c.id}').click()">+ Gambar</button>
         <button class="ghost small" onclick="bukaModalAtur('${refId}')">Atur</button>
         <button class="success small" onclick="arsipkanSelesai('${refId}')">Selesai</button>`;
    return `
      <div class="task draggable-task ${prioClass}"
        data-catatan-id="${c.id}"
        ondragstart="onDragStartCatatan(event, '${c.id}')"
        ondragover="onDragOverCatatan(event, '${c.id}')"
        ondrop="onDropCatatan(event, '${c.id}')"
        ondragend="onDragEndAll(event)">
        <span class="drag-handle" title="Geser untuk pindah posisi" onmousedown="enableDrag(this, '.task')" onmouseup="disableDrag(this, '.task')">⋮⋮</span>
        <div class="num">${i+1}.</div>
        <div class="text">
          <div class="title-line">
            <span class="editable edit-input-sm" onclick="editTeksCatatan('${c.id}')" title="Klik untuk edit">${highlight(c.teks, q)}</span>
            ${targetProyekBadge}
            ${STATUS_BADGE[c.status] || ''}
            ${renderPicBadge(c.pic)}
            ${renderDeadlineBadge(c)}
            ${inTodo ? '<span class="badge yellow">ada di To-Do</span>' : ''}
          </div>
          <div class="meta">Dibuat: ${formatTanggal(c.dibuat)}${c.infoGrup ? ' • Sudah info di grup' : ''}</div>
          ${detailHtml}
          ${noteHtml}
          ${typeof renderTaskAttachmentsStrip === 'function' ? renderTaskAttachmentsStrip(c, refId, true) : ''}
        </div>
        <div class="actions">
          ${actionBtns}
        </div>
      </div>
    `;
  }).join('');
  if (typeof hydrateTaskThumbnails === 'function') {
    hydrateTaskThumbnails(box);
  }
}

// ============================================================
// TAB 3: TO-DO
// ============================================================
function refreshPilihanSumber() {
  const sel = document.getElementById('pilih-sumber');
  const cur = sel.value;
  let opts = '<option value="">— Pilih tugas dari Tugas Utama / Catatan —</option>';

  const trunc = (s, max = 85) => s && s.length > max ? s.slice(0, max - 1) + '…' : s;

  // Dari proyek — hanya yang belum ada di todo
  db.proyek.forEach(p => {
    p.tugas.forEach(t => {
      const refId = `proyek|${p.id}|${t.id}`;
      if (isRefInTodo(refId)) return;
      opts += `<option value="${refId}" title="${esc(p.nama)} → ${esc(t.teks)}">[Proyek] ${esc(p.nama)} → ${esc(trunc(t.teks, 65))}</option>`;
    });
  });

  // Dari catatan — hanya yang belum ada di todo
  db.catatan.forEach(c => {
    const refId = `catatan|${c.id}`;
    if (isRefInTodo(refId)) return;
    opts += `<option value="${refId}" title="${esc(c.teks)}">[Catatan] ${esc(trunc(c.teks, 75))}</option>`;
  });

  sel.innerHTML = opts;
  sel.value = cur;
}

function tambahTodo(kapan) {
  const sel = document.getElementById('pilih-sumber');
  const refId = sel.value;
  if (!refId) return alert('Pilih tugas dulu!');

  if (!findTask(refId)) return alert('Tugas tidak ditemukan!');
  if (isRefInTodo(refId)) return alert('Tugas sudah ada di To-Do!');

  if (typeof unmarkTodoAutoDismissed === 'function') unmarkTodoAutoDismissed(refId);
  db.todo.push({
    id: uid(),
    refId,
    kapan,
    tanggal: todayStr()
  });
  sel.value = '';
  renderAll();
}

function ubahKapan(id) {
  const t = db.todo.find(x => x.id === id);
  t.kapan = t.kapan === 'hari_ini' ? 'besok' : 'hari_ini';
  renderAll();
}

function hapusTodo(id) {
  if (!confirm('Hapus dari To-Do? (tugas aslinya tetap ada di Tugas Utama / Catatan)')) return;
  const target = db.todo.find(x => x.id === id);
  if (target && target.auto && typeof markTodoAutoDismissed === 'function') {
    markTodoAutoDismissed(target.refId);
  }
  db.todo = db.todo.filter(x => x.id !== id);
  renderAll();
}

const TODO_AUTO_KEY = 'task_manager_it_todo_auto_v1';
const TODO_AUTO_DISMISSED_KEY = 'task_manager_it_todo_dismissed_v1';

function getTodoAutoDismissedSet() {
  try {
    const raw = localStorage.getItem(TODO_AUTO_DISMISSED_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch (e) {
    return new Set();
  }
}

function saveTodoAutoDismissedSet(set) {
  try {
    localStorage.setItem(TODO_AUTO_DISMISSED_KEY, JSON.stringify(Array.from(set)));
  } catch (e) {}
}

function markTodoAutoDismissed(refId) {
  if (!refId) return;
  const set = getTodoAutoDismissedSet();
  set.add(refId);
  saveTodoAutoDismissedSet(set);
}

function unmarkTodoAutoDismissed(refId) {
  if (!refId) return;
  const set = getTodoAutoDismissedSet();
  if (set.delete(refId)) saveTodoAutoDismissedSet(set);
}

function clearTodoAutoDismissed() {
  try { localStorage.removeItem(TODO_AUTO_DISMISSED_KEY); } catch (e) {}
}

function isTodoAutoEnabled() {
  try {
    return localStorage.getItem(TODO_AUTO_KEY) === 'on';
  } catch (e) {
    return false;
  }
}

function getTomorrowStr() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function updateTodoAutoButton() {
  const btn = document.getElementById('btn-todo-auto');
  if (!btn) return;
  const on = isTodoAutoEnabled();
  btn.textContent = on ? 'Otomatis: ON' : 'Otomatis: OFF';
  btn.classList.toggle('primary', on);
  btn.classList.toggle('ghost', !on);
}

function toggleTodoAuto() {
  const nextOn = !isTodoAutoEnabled();
  try {
    localStorage.setItem(TODO_AUTO_KEY, nextOn ? 'on' : 'off');
  } catch (e) {}
  if (nextOn) {
    clearTodoAutoDismissed();
  } else {
    db.todo = db.todo.filter(item => !item.auto);
    clearTodoAutoDismissed();
  }
  updateTodoAutoButton();
  renderAll();
}

let todoAutoBesokDate = '';

function syncTodoAutoItems() {
  if (!isTodoAutoEnabled()) {
    todoAutoBesokDate = '';
    return;
  }
  if (typeof isSpvUser === 'function' && !isSpvUser()) return;
  const today = todayStr();
  const tomorrow = getTomorrowStr();
  const dismissed = getTodoAutoDismissedSet();
  const desired = new Map(); // refId -> { kapan, targetTanggal }
  const futureCandidates = []; // { refId, date } untuk tanggal > tomorrow

  // 1. Tugas Utama yang aktif (status !== 'main')
  db.proyek.forEach(p => {
    p.tugas.forEach(t => {
      if (t.status === 'main') return;
      const refId = `proyek|${p.id}|${t.id}`;
      if (dismissed.has(refId)) return;
      if (t.mulai === tomorrow) {
        desired.set(refId, { kapan: 'besok', targetTanggal: tomorrow });
      } else if (!t.mulai || t.mulai <= today) {
        desired.set(refId, { kapan: 'hari_ini', targetTanggal: today });
      } else if (t.mulai > tomorrow) {
        futureCandidates.push({ refId, date: t.mulai });
      }
    });
  });

  // 2. Plan / Next Task (atau Catatan) yang dijadwalkan hari ini, besok, atau tanggal mendatang
  db.catatan.forEach(c => {
    const refId = `catatan|${c.id}`;
    if (dismissed.has(refId)) return;
    if (c.mulai === tomorrow || c.deadline === tomorrow) {
      desired.set(refId, { kapan: 'besok', targetTanggal: tomorrow });
    } else if (c.mulai === today || c.deadline === today) {
      desired.set(refId, { kapan: 'hari_ini', targetTanggal: today });
    } else {
      const futureDate = (c.mulai && c.mulai > tomorrow)
        ? c.mulai
        : ((!c.mulai && c.deadline && c.deadline > tomorrow) ? c.deadline : '');
      if (futureDate) {
        futureCandidates.push({ refId, date: futureDate });
      }
    }
  });

  // Jika tidak ada tugas untuk tepat besok, tampilkan jadwal terdekat berikutnya (> besok)
  const hasExactTomorrow = Array.from(desired.values()).some(v => v.kapan === 'besok');
  if (!hasExactTomorrow && futureCandidates.length) {
    futureCandidates.sort((a, b) => a.date.localeCompare(b.date));
    const nearestDate = futureCandidates[0].date;
    todoAutoBesokDate = nearestDate;
    futureCandidates.forEach(fc => {
      if (fc.date === nearestDate && !desired.has(fc.refId)) {
        desired.set(fc.refId, { kapan: 'besok', targetTanggal: nearestDate });
      }
    });
  } else {
    todoAutoBesokDate = hasExactTomorrow ? tomorrow : '';
  }

  // Bersihkan item auto yang tidak lagi cocok atau tugasnya sudah selesai di main
  db.todo = db.todo.filter(item => {
    if (!item.auto) return true;
    return desired.has(item.refId);
  });

  // Perbarui posisi hari_ini/besok & keterangan tanggal untuk item auto yang sudah ada
  const existingRefs = new Set();
  db.todo.forEach(item => {
    existingRefs.add(item.refId);
    if (item.auto && desired.has(item.refId)) {
      const info = desired.get(item.refId);
      item.kapan = info.kapan;
      item.targetTanggal = info.targetTanggal;
    }
  });

  // Tambahkan item auto baru yang belum ada di db.todo
  desired.forEach((info, refId) => {
    if (!existingRefs.has(refId)) {
      db.todo.push({
        id: uid(),
        refId,
        kapan: info.kapan,
        tanggal: today,
        targetTanggal: info.targetTanggal,
        auto: true
      });
    }
  });
}

function renderTodo() {
  updateTodoAutoButton();
  syncTodoAutoItems();
  const hariIni = db.todo.filter(t => t.kapan === 'hari_ini');
  const besok = db.todo.filter(t => t.kapan === 'besok');
  const tomorrow = getTomorrowStr();

  const besokLabelEl = document.getElementById('title-besok-label');
  if (besokLabelEl) {
    if (isTodoAutoEnabled() && todoAutoBesokDate && todoAutoBesokDate > tomorrow) {
      besokLabelEl.textContent = `Besok (${formatTanggal(todoAutoBesokDate)})`;
    } else if (isTodoAutoEnabled()) {
      besokLabelEl.textContent = `Besok (${formatTanggal(tomorrow)})`;
    } else {
      besokLabelEl.textContent = 'Besok';
    }
  }

  const renderList = (arr, kapan) => {
    if (!arr.length) return '<div class="empty">Kosong.</div>';
    return arr.map((item, i) => {
      const d = getTaskDisplay(item.refId);
      if (!d) {
        return `<div class="todo-card">
          <div class="todo-card-top">
            <div class="num">${i+1}.</div>
            <div class="text" style="color:var(--red);font-style:italic;">
              Tugas sudah dihapus / tidak ditemukan
            </div>
          </div>
          <div class="todo-card-actions">
            <button type="button" class="danger small" onclick="hapusTodo('${item.id}')">Bersihkan</button>
          </div>
        </div>`;
      }
      const prio = d.prioritas || 'biasa';
      const prioClass = prio === 'sedang' ? 'prio-sedang' : prio === 'urgent' ? 'prio-urgent' : '';
      const moveLabel = kapan === 'hari_ini' ? '→ Besok' : '← Hari Ini';
      const futureScheduleBadge = (kapan === 'besok' && item.targetTanggal && item.targetTanggal > tomorrow)
        ? `<span class="badge blue">Jadwal: ${formatTanggal(item.targetTanggal)}</span>`
        : '';
      return `
        <div class="todo-card ${prioClass}">
          <div class="todo-card-top">
            <div class="num">${i+1}.</div>
            <div class="text">
              <div class="title-line">
                <span class="editable edit-input-sm" onclick="editTeksDariRef('${item.refId}')" title="Klik untuk edit">${esc(d.teks)}</span>
                ${STATUS_BADGE[d.status] || ''}
                ${renderPicBadge(d.pic)}
                ${futureScheduleBadge}
                ${renderDeadlineBadge(d)}
              </div>
              <div class="meta">${esc(d.proyekNama)} • ${formatTanggal(item.tanggal)}${d.infoGrup ? ' • Sudah info di grup' : ''}</div>
              ${d.detail ? `<div class="task-detail" onclick="bukaModalAtur('${item.refId}')">Detail: ${esc(d.detail)}</div>` : ''}
              ${d.catatan ? `<div class="task-note" onclick="bukaModalAtur('${item.refId}')">${esc(d.catatan)}</div>` : ''}
            </div>
          </div>
          <div class="todo-card-actions">
            <select class="status-select" onchange="setTaskStatus('${item.refId}', this.value)">
              ${opsiStatus(d.status)}
            </select>
            <button type="button" class="ghost small" onclick="bukaModalAtur('${item.refId}')">Atur</button>
            <button type="button" class="ghost small" onclick="ubahKapan('${item.id}')"
              title="Pindah ${kapan==='hari_ini'?'ke besok':'ke hari ini'}">${moveLabel}</button>
            <span class="todo-spacer"></span>
            <button type="button" class="success small" onclick="arsipkanSelesai('${item.refId}')" title="Selesai">Selesai</button>
            <button type="button" class="danger small" onclick="hapusTodo('${item.id}')" title="Keluarkan dari To-Do">Hapus</button>
          </div>
        </div>
      `;
    }).join('');
  };

  document.getElementById('list-hari-ini').innerHTML = renderList(hariIni, 'hari_ini');
  document.getElementById('list-besok').innerHTML = renderList(besok, 'besok');
  document.getElementById('count-hari-ini').textContent = hariIni.length;
  document.getElementById('count-besok').textContent = besok.length;
}

