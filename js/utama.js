// ============================================================
// FINDER: cari tugas di manapun berdasarkan refId
// ============================================================
function findTask(refId) {
  if (!refId) return null;
  const parts = refId.split('|');
  const tipe = parts[0];

  if (tipe === 'proyek') {
    const p = db.proyek.find(x => x.id === parts[1]);
    if (!p) return null;
    const t = p.tugas.find(x => x.id === parts[2]);
    if (!t) return null;
    return { task: t, proyekId: p.id, proyekNama: p.nama, tipe: 'proyek' };
  }

  if (tipe === 'catatan') {
    const c = db.catatan.find(x => x.id === parts[1]);
    if (!c) return null;
    return { task: c, catatanId: c.id, tipe: 'catatan' };
  }

  return null;
}

function setTaskStatus(refId, status) {
  const found = findTask(refId);
  if (!found) return;
  found.task.status = status;
  renderAll();
}

function setTaskInfoGrup(refId, checked) {
  const found = findTask(refId);
  if (!found) return;
  found.task.infoGrup = checked;
  renderAll();
}

function setTaskPrioritas(refId, prioritas) {
  const found = findTask(refId);
  if (!found) return;
  found.task.prioritas = prioritas;
  renderAll();
}

function setTaskPic(refId, picId) {
  const found = findTask(refId);
  if (!found) return;
  found.task.pic = picId;
  renderAll();
}

function setTaskMulai(refId, val) {
  const found = findTask(refId);
  if (!found) return;
  found.task.mulai = val || '';
  renderAll();
}

function setTaskDeadline(refId, val) {
  const found = findTask(refId);
  if (!found) return;
  found.task.deadline = val || '';
  renderAll();
}

function hitungTargetJamOtomatis(durasi, satuan, baseJamStr) {
  const n = parseInt(durasi, 10);
  if (isNaN(n) || n <= 0) return '';
  const menit = satuan === 'jam' ? n * 60 : n;
  let baseMs = Date.now();
  if (baseJamStr && /^\d{2}:\d{2}$/.test(baseJamStr)) {
    const [bh, bm] = baseJamStr.split(':').map(Number);
    const d = new Date();
    d.setHours(bh, bm, 0, 0);
    baseMs = d.getTime();
  }
  const target = new Date(baseMs + menit * 60000);
  const hh = String(target.getHours()).padStart(2, '0');
  const mm = String(target.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function getTaskEffectiveDate(t) {
  if (!t) return todayStr();
  return t.deadline || t.mulai || todayStr();
}

function taskMatchesScheduleDate(t, targetDate) {
  if (!t || !targetDate) return false;
  const s = t.mulai || '';
  const e = t.deadline || '';
  if (s && e) return s <= targetDate && e >= targetDate;
  if (e) return e === targetDate;
  if (s) return s === targetDate;
  return targetDate === todayStr();
}

function getPicLatestTargetJam(picId, refDate, excludeTaskId) {
  if (!picId) return { activeCount: 0, planCount: 0, dateTaskCount: 0, latestJam: '', latestTaskName: '' };
  const targetDate = refDate || todayStr();
  let activeCount = 0;
  let planCount = 0;
  let dateTaskCount = 0;
  let latestJam = '';
  let latestTaskName = '';

  const inspectTask = (t, isPlan) => {
    if (!t || t.status === 'main' || t.id === excludeTaskId) return;
    if (t.pic !== picId) return;
    if (isPlan) planCount++;
    else activeCount++;
    if (!taskMatchesScheduleDate(t, targetDate)) return;
    dateTaskCount++;
    if (t.targetJam && /^\d{2}:\d{2}$/.test(t.targetJam)) {
      if (!latestJam || t.targetJam > latestJam) {
        latestJam = t.targetJam;
        latestTaskName = t.teks || '';
      }
    }
  };

  db.proyek.forEach(p => {
    (p.tugas || []).forEach(t => inspectTask(t, false));
  });
  db.catatan.forEach(c => {
    inspectTask(c, true);
  });

  return { activeCount, planCount, dateTaskCount, latestJam, latestTaskName };
}

function findSameTargetJamConflicts(picId, refDate, targetJam, excludeTaskId) {
  if (!picId || !targetJam || !/^\d{2}:\d{2}$/.test(targetJam)) return [];
  const targetDate = refDate || todayStr();
  const conflicts = [];

  const checkItem = (t, sumber) => {
    if (!t || t.status === 'main' || t.id === excludeTaskId) return;
    if (t.pic !== picId || t.targetJam !== targetJam) return;
    if (!taskMatchesScheduleDate(t, targetDate)) return;
    conflicts.push({ id: t.id, teks: t.teks, sumber });
  };

  db.proyek.forEach(p => {
    (p.tugas || []).forEach(t => checkItem(t, p.nama));
  });
  db.catatan.forEach(c => {
    checkItem(c, c.kategori === 'plan' ? 'Plan / Next Task' : 'Catatan');
  });

  return conflicts;
}

function updateAturPicInfo() {
  const box = document.getElementById('atur-pic-info');
  const picId = document.getElementById('atur-pic')?.value || '';
  if (!box) return;
  if (!picId) {
    box.innerHTML = '';
    box.style.display = 'none';
    return;
  }

  const picObj = getPicInfo(picId);
  const picNama = picObj ? picObj.nama : 'PIC';
  const refDate = document.getElementById('atur-deadline')?.value ||
    document.getElementById('atur-mulai')?.value ||
    todayStr();
  const excludeId = aturRefId ? aturRefId.split('|').pop() : '';
  const info = getPicLatestTargetJam(picId, refDate, excludeId);
  const dateLabel = refDate === todayStr() ? 'hari ini' : formatTglPendek(refDate);

  box.style.display = 'flex';
  if (!info.activeCount && !info.planCount) {
    box.innerHTML = `<span>${esc(picNama)} belum ada tugas aktif atau plan.</span>`;
    return;
  }

  const countParts = [];
  if (info.activeCount) countParts.push(`<b>${info.activeCount}</b> tugas aktif`);
  if (info.planCount) countParts.push(`<b>${info.planCount}</b> plan/catatan`);
  const summaryTxt = countParts.join(', ');

  if (!info.latestJam) {
    const dateNote = info.dateTaskCount
      ? `Ada <b>${info.dateTaskCount}</b> tugas pada ${dateLabel}, belum ada target jam selesai`
      : `Belum ada target jam selesai (${dateLabel})`;
    box.innerHTML = `<span>${esc(picNama)} punya ${summaryTxt} • ${dateNote}.</span>`;
    return;
  }

  box.innerHTML = `
    <span>${esc(picNama)} punya ${summaryTxt} • Jam terakhir (${dateLabel}): <b>${info.latestJam}</b></span>
    <button type="button" class="ghost small atur-pic-btn" onclick="setTargetJamSetelah('${info.latestJam}')">+ Durasi dari ${info.latestJam}</button>
  `;
}

function setTargetJamSetelah(baseJam) {
  const durEl = document.getElementById('atur-target-durasi');
  const satEl = document.getElementById('atur-target-satuan');
  const jamEl = document.getElementById('atur-target-jam');
  if (!jamEl) return;
  const dur = durEl?.value || '';
  const sat = satEl?.value || 'menit';
  const nextJam = hitungTargetJamOtomatis(dur, sat, baseJam);
  jamEl.value = nextJam || baseJam;
}

function onAturTargetLamaChange() {
  const durEl = document.getElementById('atur-target-durasi');
  const satEl = document.getElementById('atur-target-satuan');
  const jamEl = document.getElementById('atur-target-jam');
  if (!durEl || !satEl || !jamEl) return;
  const autoJam = hitungTargetJamOtomatis(durEl.value, satEl.value);
  if (autoJam) {
    jamEl.value = autoJam;
  }
}

function setTaskTargetDurasi(refId, val) {
  const found = findTask(refId);
  if (!found) return;
  const n = parseInt(val, 10);
  found.task.targetDurasi = (!isNaN(n) && n > 0) ? String(n) : '';
  if (found.task.targetDurasi) {
    found.task.targetJam = hitungTargetJamOtomatis(found.task.targetDurasi, found.task.targetSatuan);
  }
  renderAll();
}

function setTaskTargetSatuan(refId, val) {
  const found = findTask(refId);
  if (!found) return;
  found.task.targetSatuan = val === 'jam' ? 'jam' : 'menit';
  if (found.task.targetDurasi) {
    found.task.targetJam = hitungTargetJamOtomatis(found.task.targetDurasi, found.task.targetSatuan);
  }
  renderAll();
}

function setTaskTargetJam(refId, val) {
  const found = findTask(refId);
  if (!found) return;
  const nextJam = val || '';
  if (nextJam && found.task.pic) {
    const refDate = getTaskEffectiveDate(found.task);
    const conflicts = findSameTargetJamConflicts(found.task.pic, refDate, nextJam, found.task.id);
    if (conflicts.length) {
      const picNama = getPicInfo(found.task.pic)?.nama || 'PIC';
      const dateLabel = refDate === todayStr() ? 'hari ini' : formatTglPendek(refDate);
      const listTxt = conflicts.map(c => `- ${c.teks} (${c.sumber})`).join('\n');
      if (!confirm(`Perhatian: ${picNama} sudah memiliki ${conflicts.length} tugas dengan target selesai pukul ${nextJam} (${dateLabel}):\n${listTxt}\n\nTetap atur di jam yang sama (dikerjakan bersamaan)?`)) {
        renderTimeline();
        return;
      }
    }
  }
  found.task.targetJam = nextJam;
  renderAll();
}

function editTaskCatatan(refId) {
  const found = findTask(refId);
  if (!found) return;
  const el = event.target.closest('.task-note');
  if (!el || el.querySelector('.edit-input')) return;
  const current = found.task.catatan || '';
  const original = el.innerHTML;
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'edit-input edit-input-sm';
  input.placeholder = 'Tulis catatan progres / kendala...';
  input.value = current;
  el.innerHTML = '';
  el.appendChild(input);
  input.focus();
  input.select();

  let done = false;
  const commit = () => {
    if (done) return;
    done = true;
    const val = input.value.trim();
    if (val !== current) {
      found.task.catatan = val;
      renderAll();
    } else {
      el.innerHTML = original;
    }
  };
  const cancel = () => {
    if (done) return;
    done = true;
    el.innerHTML = original;
  };
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
  });
  input.addEventListener('blur', commit);
}

function editTaskDetail(refId) {
  const found = findTask(refId);
  if (!found) return;
  const el = event.target.closest('.task-detail');
  if (!el || el.querySelector('textarea')) return;
  const current = found.task.detail || '';
  const original = el.innerHTML;
  const ta = document.createElement('textarea');
  ta.className = 'edit-input edit-input-sm';
  ta.rows = 3;
  ta.placeholder = 'Tulis detail tugas (Shift+Enter untuk baris baru, Enter untuk simpan)...';
  ta.value = current;
  el.innerHTML = '';
  el.appendChild(ta);
  ta.focus();

  let done = false;
  const commit = () => {
    if (done) return;
    done = true;
    const val = ta.value.trim();
    if (val !== current) {
      found.task.detail = val;
      renderAll();
    } else {
      el.innerHTML = original;
    }
  };
  const cancel = () => {
    if (done) return;
    done = true;
    el.innerHTML = original;
  };
  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commit(); }
    else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
  });
  ta.addEventListener('blur', commit);
}

function getPicInfo(picId) {
  if (!picId) return null;
  return (db.tim || []).find(m => m.id === picId) || null;
}

function opsiPic(selected) {
  const sel = selected || '';
  const opts = (db.tim || []).map(m =>
    `<option value="${m.id}" ${sel===m.id?'selected':''}>${esc(m.nama)}</option>`
  ).join('');
  return `<option value="" ${sel===''?'selected':''}>— Pilih PIC —</option>` + opts;
}

function renderPicBadge(picId) {
  const m = getPicInfo(picId);
  if (!m) return '';
  return `<span class="pic-badge"><span class="pic-dot" style="background:${esc(m.warna || '#7c9eff')}"></span>${esc(m.nama)}</span>`;
}

function formatTglPendek(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  const bulan = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'][d.getMonth()];
  return `${d.getDate()} ${bulan}`;
}

function diffDays(fromIso, toIso) {
  const a = new Date(fromIso + 'T00:00:00');
  const b = new Date(toIso + 'T00:00:00');
  return Math.round((b - a) / 86400000);
}

function formatTargetText(t) {
  const parts = [];
  if (t && t.targetDurasi) {
    parts.push(`${t.targetDurasi} ${t.targetSatuan === 'jam' ? 'jam' : 'menit'}`);
  }
  if (t && t.targetJam) {
    parts.push(`Pukul ${t.targetJam}`);
  }
  return parts.join(' • ');
}

function renderDeadlineBadge(t) {
  const waitingBadge = t && t.menunggu
    ? `<span class="badge badge-waiting" title="Menunggu konfirmasi sejak ${esc(t.menungguSejak ? formatTanggal(t.menungguSejak) : '-')}">Menunggu: ${esc(t.menunggu)}${t.menungguSejak ? ' (' + formatTglPendek(t.menungguSejak) + ')' : ''}</span>`
    : '';
  const targetText = formatTargetText(t);
  const targetBadge = targetText ? `<span class="badge blue">Target: ${esc(targetText)}</span>` : '';
  if (!t.mulai && !t.deadline) return [targetBadge, waitingBadge].filter(Boolean).join(' ');
  let rangeText = '';
  if (t.mulai && t.deadline) rangeText = `${formatTglPendek(t.mulai)} → ${formatTglPendek(t.deadline)}`;
  else if (t.mulai) rangeText = `Mulai ${formatTglPendek(t.mulai)}`;
  else rangeText = `DL ${formatTglPendek(t.deadline)}`;

  let alertBadge = '';
  if (t.deadline && t.status !== 'main') {
    const sisa = diffDays(todayStr(), t.deadline);
    if (sisa < 0) {
      alertBadge = `<span class="badge red">Terlambat ${Math.abs(sisa)}h</span>`;
    } else if (sisa === 0) {
      alertBadge = `<span class="badge orange">Deadline Hari Ini</span>`;
    } else if (sisa === 1) {
      alertBadge = `<span class="badge yellow">Besok</span>`;
    }
  }
  return [`<span class="badge gray">${rangeText}</span>`, targetBadge, alertBadge, waitingBadge].filter(Boolean).join(' ');
}

function getTaskDisplay(refId) {
  const found = findTask(refId);
  if (!found) return null;
  const t = found.task;
  return {
    teks: t.teks,
    status: t.status || 'todo',
    infoGrup: !!t.infoGrup,
    prioritas: t.prioritas || 'biasa',
    pic: t.pic || '',
    mulai: t.mulai || '',
    deadline: t.deadline || '',
    targetDurasi: t.targetDurasi || '',
    targetSatuan: t.targetSatuan === 'jam' ? 'jam' : 'menit',
    targetJam: t.targetJam || '',
    catatan: t.catatan || '',
    detail: t.detail || '',
    proyekNama: found.tipe === 'proyek' ? found.proyekNama : '(dari Catatan)',
    tipe: found.tipe
  };
}

function isRefInTodo(refId) {
  return db.todo.some(t => t.refId === refId);
}

// ============================================================
// PENCARIAN
// ============================================================
function onSearchUtama(val) {
  searchUtama = (val || '').trim().toLowerCase();
  updateSearchWrap('search-wrap-utama', val);
  renderProyek();
  updateSearchInfo();
}

function onSearchCatatan(val) {
  searchCatatan = (val || '').trim().toLowerCase();
  updateSearchWrap('search-wrap-catatan', val);
  renderCatatan();
  updateSearchInfo();
}

function onSearchSelesai(val) {
  searchSelesai = (val || '').trim().toLowerCase();
  updateSearchWrap('search-wrap-selesai', val);
  renderSelesai();
  updateSearchInfo();
}

function clearSearchSelesai() {
  document.getElementById('search-selesai').value = '';
  onSearchSelesai('');
  document.getElementById('search-selesai').focus();
}

function clearSearchUtama() {
  document.getElementById('search-utama').value = '';
  onSearchUtama('');
  document.getElementById('search-utama').focus();
}

function clearSearchCatatan() {
  document.getElementById('search-catatan').value = '';
  onSearchCatatan('');
  document.getElementById('search-catatan').focus();
}

function updateSearchWrap(wrapId, val) {
  const wrap = document.getElementById(wrapId);
  if (!wrap) return;
  wrap.classList.toggle('has-value', !!(val && val.length));
}

function updateSearchInfo() {
  const infoU = document.getElementById('search-info-utama');
  const infoC = document.getElementById('search-info-catatan');
  const infoS = document.getElementById('search-info-selesai');   // <-- TAMBAH

  // Info di Tugas Utama
  if (infoU) {
    if (searchUtama) {
      const total = db.proyek.reduce((sum, p) => {
        const matchProyek = p.nama.toLowerCase().includes(searchUtama);
        const matchTugas = p.tugas.filter(t => t.teks.toLowerCase().includes(searchUtama));
        return sum + (matchProyek ? p.tugas.length : matchTugas.length);
      }, 0);
      infoU.textContent = `Menampilkan hasil untuk "${searchUtama}" (${total} tugas)`;
    } else {
      infoU.textContent = '';
    }
  }

  // Info di Catatan
  if (infoC) {
    if (searchCatatan) {
      const total = db.catatan.filter(c => c.teks.toLowerCase().includes(searchCatatan)).length;
      infoC.textContent = `Menampilkan hasil untuk "${searchCatatan}" (${total} catatan)`;
    } else {
      infoC.textContent = '';
    }
  }

  // Info di Selesai
  if (infoS) {
    if (searchSelesai) {
      const total = db.selesai.filter(s =>
        s.teks.toLowerCase().includes(searchSelesai) ||
        (s.proyek || '').toLowerCase().includes(searchSelesai)
      ).length;
      infoS.textContent = `Menampilkan hasil untuk "${searchSelesai}" (${total} tugas)`;
    } else {
      infoS.textContent = '';
    }
  }
}

// Highlight kata kunci di teks (untuk XSS-safe, escape dulu)
function highlight(text, keyword) {
  const safe = esc(text);
  if (!keyword) return safe;
  // Escape regex special chars dari keyword
  const kw = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  try {
    const re = new RegExp('(' + kw + ')', 'gi');
    return safe.replace(re, '<mark class="highlight">$1</mark>');
  } catch (e) {
    return safe;
  }
}

// ============================================================
// EDIT NAMA PROYEK / TUGAS / CATATAN
// ============================================================

// Helper: ganti elemen dengan input inline
function inlineEdit(el, currentValue, onSave) {
  if (!el || el.querySelector('.edit-input')) return; // sudah dalam mode edit
  const original = el.innerHTML;
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'edit-input edit-input-sm';
  input.value = currentValue;
  el.innerHTML = '';
  el.appendChild(input);
  input.focus();
  input.select();

  let saved = false;
  const commit = () => {
    if (saved) return;
    saved = true;
    const val = input.value.trim();
    if (val && val !== currentValue) {
      onSave(val);
    } else {
      el.innerHTML = original;
    }
  };
  const cancel = () => {
    if (saved) return;
    saved = true;
    el.innerHTML = original;
  };

  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
  });
  input.addEventListener('blur', commit);
}

function editTaskDetail(refId) {
  const found = findTask(refId);
  if (!found) return;
  const el = event.target.closest('.task-detail');
  if (!el || el.querySelector('textarea')) return;
  const current = found.task.detail || '';
  const original = el.innerHTML;
  const ta = document.createElement('textarea');
  ta.className = 'edit-input edit-input-sm';
  ta.rows = 3;
  ta.placeholder = 'Tulis detail tugas (Shift+Enter untuk baris baru, Enter untuk simpan)...';
  ta.value = current;
  el.innerHTML = '';
  el.appendChild(ta);
  ta.focus();

  let done = false;
  const commit = () => {
    if (done) return;
    done = true;
    const val = ta.value.trim();
    if (val !== current) {
      found.task.detail = val;
      renderAll();
    } else {
      el.innerHTML = original;
    }
  };
  const cancel = () => {
    if (done) return;
    done = true;
    el.innerHTML = original;
  };
  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commit(); }
    else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
  });
  ta.addEventListener('blur', commit);
}

// ===== EDIT PROYEK =====
function editNamaProyek(proyekId) {
  const p = db.proyek.find(x => x.id === proyekId);
  if (!p) return;
  const el = event.target.closest('.editable');
  inlineEdit(el, p.nama, (val) => {
    p.nama = val;
    renderAll();
  });
}

// ===== EDIT TUGAS (dari Tugas Utama) =====
function editTeksTugas(proyekId, tugasId) {
  const p = db.proyek.find(x => x.id === proyekId);
  if (!p) return;
  const t = p.tugas.find(x => x.id === tugasId);
  if (!t) return;
  const el = event.target.closest('.editable');
  inlineEdit(el, t.teks, (val) => {
    t.teks = val;
    renderAll();
  });
}

// ===== EDIT CATATAN =====
function editTeksCatatan(catatanId) {
  const c = db.catatan.find(x => x.id === catatanId);
  if (!c) return;
  const el = event.target.closest('.editable');
  inlineEdit(el, c.teks, (val) => {
    c.teks = val;
    renderAll();
  });
}

// ===== EDIT DARI TO-DO (pakai refId) =====
function editTeksDariRef(refId) {
  const found = findTask(refId);
  if (!found) return;
  const el = event.target.closest('.editable');
  inlineEdit(el, found.task.teks, (val) => {
    found.task.teks = val;
    renderAll();
  });
}

// ====== TAB SWITCH ======
document.querySelectorAll('.tab').forEach(t => {
  t.onclick = () => {
    const tabName = t.dataset.tab;
    aktifkanTab(tabName);
    simpanTabAktif(tabName);   // <-- simpan pilihan ke localStorage
  };
});

// ============================================================
// TAB 1: TUGAS UTAMA
// ============================================================
function tambahProyek() {
  const input = document.getElementById('proyek-baru');
  const nama = input.value.trim();
  if (!nama) return alert('Isi nama proyek!');
  db.proyek.push({ id: uid(), nama, tugas: [] });
  input.value = '';
  renderAll();
}

function hapusProyek(id) {
  if (cekKunci()) return;
  const p = db.proyek.find(x => x.id === id);
  if (!p) return;
  if (!confirm(`Hapus proyek "${p.nama}" beserta semua tugasnya?`)) return;
  const idsToRemove = p.tugas.map(t => `proyek|${p.id}|${t.id}`);
  db.todo = db.todo.filter(t => !idsToRemove.includes(t.refId));
  db.proyek = db.proyek.filter(x => x.id !== id);
  renderAll();
}

function tambahTugasProyek(proyekId) {
  const input = document.getElementById('input-tugas-' + proyekId);
  const teks = input.value.trim();
  if (!teks) return;
  const p = db.proyek.find(x => x.id === proyekId);
  p.tugas.push({
    id: uid(),
    teks,
    status: 'todo',
    infoGrup: false,
    dibuat: todayStr(),
    prioritas: 'biasa',
    pic: '',
    mulai: '',
    deadline: '',
    catatan: '',
    detail: ''
  });
  input.value = '';
  renderAll();
}

function hapusTugasProyek(proyekId, tugasId) {
  if (cekKunci()) return;
  if (!confirm('Hapus tugas ini?')) return;
  const refId = `proyek|${proyekId}|${tugasId}`;
  db.todo = db.todo.filter(t => t.refId !== refId);
  const p = db.proyek.find(x => x.id === proyekId);
  p.tugas = p.tugas.filter(x => x.id !== tugasId);
  renderAll();
}

function archiveTaskRecord(task, proyekNama, refId) {
  const picObj = getPicInfo(task.pic);
  db.selesai.push({
    id: uid(),
    teks: task.teks,
    proyek: proyekNama,
    status: task.status || 'todo',
    infoGrup: !!task.infoGrup,
    pic: task.pic || '',
    picNama: picObj ? picObj.nama : '',
    mulai: task.mulai || '',
    deadline: task.deadline || '',
    catatan: task.catatan || '',
    detail: task.detail || '',
    lampiran: Array.isArray(task.lampiran) ? task.lampiran : [],
    tanggal: todayStr()
  });
  if (refId) {
    db.todo = db.todo.filter(t => t.refId !== refId);
  }
}

function arsipkanSelesai(refId) {
  const found = findTask(refId);
  if (!found) return;
  if (!confirm(`Arsipkan "${found.task.teks}" ke daftar Selesai?`)) return;

  archiveTaskRecord(found.task, found.tipe === 'proyek' ? found.proyekNama : '(dari Catatan)', refId);

  // Hapus dari sumber
  if (found.tipe === 'proyek') {
    const p = db.proyek.find(x => x.id === found.proyekId);
    p.tugas = p.tugas.filter(x => x.id !== found.task.id);
  } else if (found.tipe === 'catatan') {
    db.catatan = db.catatan.filter(x => x.id !== found.catatanId);
  }

  renderAll();
}

function renderMainReadyBar() {
  const box = document.getElementById('main-ready-bar');
  if (!box) return;
  let mainCount = 0;
  db.proyek.forEach(p => {
    p.tugas.forEach(t => {
      if (t.status === 'main') mainCount++;
    });
  });
  if (!mainCount) {
    box.innerHTML = '';
    return;
  }
  box.innerHTML = `
    <div class="main-ready-bar">
      <div class="main-ready-text">Ada <b>${mainCount}</b> tugas berstatus <b>Selesai di Main</b> yang siap dipindahkan ke tab Selesai.</div>
      <button type="button" class="success small" onclick="arsipkanSemuaMain()">Pindahkan Semua ke Tab Selesai (${mainCount})</button>
    </div>
  `;
}

function arsipkanSemuaMain() {
  let count = 0;
  db.proyek.forEach(p => {
    p.tugas.forEach(t => {
      if (t.status === 'main') count++;
    });
  });
  if (!count) {
    alert('Tidak ada tugas berstatus "Selesai di Main" di Tugas Utama.');
    return;
  }
  if (!confirm(`Pindahkan semua (${count}) tugas yang sudah "Selesai di Main" ke tab Selesai?`)) return;

  db.proyek.forEach(p => {
    const sisa = [];
    p.tugas.forEach(t => {
      if (t.status === 'main') {
        archiveTaskRecord(t, p.nama, `proyek|${p.id}|${t.id}`);
      } else {
        sisa.push(t);
      }
    });
    p.tugas = sisa;
  });

  renderAll();
}

function opsiStatus(selected) {
  return STATUS_LIST.map(s =>
    `<option value="${s.key}" ${selected===s.key?'selected':''}>${s.label}</option>`
  ).join('');
}

// ============================================================
// KELOLA TIM MODAL & WORKLOAD BAR & FILTER
// ============================================================
let filterUtama = { pic: '', status: '', prio: '', deadline: '' };

function bukaModalTim() {
  renderModalTim();
  document.getElementById('modal-tim').classList.remove('hidden');
}

function tutupModalTim() {
  document.getElementById('modal-tim').classList.add('hidden');
}

function renderModalTim() {
  const box = document.getElementById('modal-tim-list');
  if (!db.tim.length) {
    box.innerHTML = '<div class="empty">Belum ada anggota tim.</div>';
    return;
  }
  box.innerHTML = `
    <div class="team-account-row team-account-header">
      <span></span>
      <span>Nama</span>
      <span>Role</span>
      <span>Username</span>
      <span>Password</span>
      <span>Akses</span>
      <span>Aksi</span>
    </div>
  ` + db.tim.map(m => `
    <div class="team-row team-account-row">
      <input type="color" value="${esc(m.warna || '#7c9eff')}" onchange="updateAnggotaTim('${m.id}','warna',this.value)" title="Warna badge">
      <input type="text" value="${esc(m.nama)}" onchange="updateAnggotaTim('${m.id}','nama',this.value)" placeholder="Nama">
      <input type="text" value="${esc(m.role || '')}" onchange="updateAnggotaTim('${m.id}','role',this.value)" placeholder="Role">
      <input type="text" value="${esc(m.username || '')}" onchange="updateAnggotaTim('${m.id}','username',this.value.trim().toLowerCase())" placeholder="Belum diatur">
      <input type="text" value="${esc(m.pin || '')}" onchange="updateAnggotaTim('${m.id}','pin',this.value.trim())" placeholder="Belum diatur">
      <select onchange="updateAnggotaTim('${m.id}','akses',this.value)" title="Hak akses">
        <option value="spv" ${m.akses === 'spv' ? 'selected' : ''}>SPV (Admin)</option>
        <option value="tim" ${m.akses !== 'spv' ? 'selected' : ''}>Tim</option>
      </select>
      <button class="danger small" onclick="hapusAnggotaTim('${m.id}')" title="Hapus">Hapus</button>
    </div>
  `).join('');
}

function tambahAnggotaTim() {
  const namaEl = document.getElementById('tim-baru-nama');
  const roleEl = document.getElementById('tim-baru-role');
  const warnaEl = document.getElementById('tim-baru-warna');
  const userEl = document.getElementById('tim-baru-username');
  const pinEl = document.getElementById('tim-baru-pin');
  const aksesEl = document.getElementById('tim-baru-akses');
  const nama = namaEl.value.trim();
  if (!nama) return alert('Isi nama anggota tim!');
  const username = (userEl?.value || '').trim().toLowerCase();
  const pin = (pinEl?.value || '').trim();
  const akses = aksesEl?.value === 'spv' ? 'spv' : 'tim';
  db.tim.push({
    id: uid(),
    nama,
    role: roleEl.value.trim() || 'Tim IT',
    warna: warnaEl.value || '#7c9eff',
    noAwal: 1,
    username,
    pin,
    akses
  });
  namaEl.value = '';
  roleEl.value = '';
  if (userEl) userEl.value = '';
  if (pinEl) pinEl.value = '';
  renderModalTim();
  renderAll();
}

function updateAnggotaTim(id, field, val) {
  const m = db.tim.find(x => x.id === id);
  if (!m) return;
  const v = val.trim();
  if (field === 'nama' && !v) return renderModalTim();
  const spvCount = db.tim.filter(x => x.akses === 'spv').length;
  if (m.akses === 'spv' && spvCount <= 1) {
    if (field === 'akses' && v !== 'spv') {
      alert('Harus ada minimal 1 akun SPV.');
      return renderModalTim();
    }
    if ((field === 'username' || field === 'pin') && !v) {
      alert('Username dan password akun SPV tidak boleh kosong.');
      return renderModalTim();
    }
  }
  if (field === 'username' && v) {
    const dup = db.tim.find(x => x.id !== id && (x.username || '').toLowerCase() === v.toLowerCase());
    if (dup) {
      alert(`Username "${v}" sudah dipakai oleh ${dup.nama}.`);
      return renderModalTim();
    }
  }
  m[field] = v;
  renderAll();
}

function hapusAnggotaTim(id) {
  if (cekKunci()) return;
  const m = db.tim.find(x => x.id === id);
  if (!m) return;
  if (typeof currentAuthMemberId !== 'undefined' && currentAuthMemberId === id) {
    alert('Tidak bisa menghapus akun yang sedang dipakai login.');
    return;
  }
  if (m.akses === 'spv' && db.tim.filter(x => x.akses === 'spv').length <= 1) {
    alert('Harus ada minimal 1 akun SPV.');
    return;
  }
  if (!confirm(`Hapus "${m.nama}" dari daftar tim? Tugas yang dipegang akan menjadi belum ditugaskan.`)) return;
  db.tim = db.tim.filter(x => x.id !== id);
  db.proyek.forEach(p => p.tugas.forEach(t => { if (t.pic === id) t.pic = ''; }));
  db.catatan.forEach(c => { if (c.pic === id) c.pic = ''; });
  if (filterUtama.pic === id) filterUtama.pic = '';
  renderModalTim();
  renderAll();
}

function refreshFilterDropdowns() {
  const fPic = document.getElementById('filter-pic');
  if (fPic) {
    const cur = filterUtama.pic;
    fPic.innerHTML = '<option value="">Semua PIC</option><option value="__none">Belum Ditugaskan</option>' +
      db.tim.map(m => `<option value="${m.id}">${esc(m.nama)}</option>`).join('');
    fPic.value = cur;
  }
  const fStatus = document.getElementById('filter-status');
  if (fStatus) {
    const cur = filterUtama.status;
    fStatus.innerHTML = '<option value="">Semua Status</option>' +
      STATUS_LIST.map(s => `<option value="${s.key}">${s.label}</option>`).join('');
    fStatus.value = cur;
  }
  const tlPic = document.getElementById('tl-filter-pic');
  if (tlPic) {
    const cur = tlPic.value;
    tlPic.innerHTML = '<option value="">Semua PIC</option>' +
      db.tim.map(m => `<option value="${m.id}">${esc(m.nama)}</option>`).join('');
    tlPic.value = cur;
  }
  const tlProyek = document.getElementById('tl-filter-proyek');
  if (tlProyek) {
    const cur = tlProyek.value;
    tlProyek.innerHTML = '<option value="">Semua Proyek</option>' +
      db.proyek.map(p => `<option value="${p.id}">${esc(p.nama)}</option>`).join('');
    tlProyek.value = cur;
  }
  const lapPic = document.getElementById('lap-pic');
  if (lapPic) {
    const cur = lapPic.value;
    lapPic.innerHTML = '<option value="">Semua PIC</option>' +
      db.tim.map(m => `<option value="${m.id}">${esc(m.nama)}</option>`).join('');
    lapPic.value = cur;
  }
  const lapProyek = document.getElementById('lap-proyek');
  if (lapProyek) {
    const cur = lapProyek.value;
    lapProyek.innerHTML = '<option value="">Semua Proyek</option>' +
      db.proyek.map(p => `<option value="${p.id}">${esc(p.nama)}</option>`).join('');
    lapProyek.value = cur;
  }
  const selPic = document.getElementById('selesai-filter-pic');
  if (selPic) {
    const cur = selPic.value;
    const names = new Set();
    db.tim.forEach(m => names.add(m.nama));
    db.selesai.forEach(s => {
      const n = s.picNama || getPicInfo(s.pic)?.nama;
      if (n) names.add(n);
    });
    selPic.innerHTML = '<option value="">Semua PIC</option><option value="__none">Tanpa PIC</option>' +
      Array.from(names).map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
    selPic.value = cur;
  }
  const planProySel = document.getElementById('catatan-plan-proyek');
  if (planProySel) {
    const cur = planProySel.value;
    planProySel.innerHTML = '<option value="">Target Proyek (Opsional)</option>' +
      db.proyek.map(p => `<option value="${p.id}">${esc(p.nama)}</option>`).join('');
    planProySel.value = cur;
  }
}

function bukaPlanNextTask() {
  aktifkanTab('catatan');
  simpanTabAktif('catatan');
  setCatatanSubTab('plan');
}

function renderWorkloadBar() {
  const bar = document.getElementById('workload-bar');
  if (!bar) return;
  const allTasks = [];
  db.proyek.forEach(p => p.tugas.forEach(t => allTasks.push(t)));
  const totalAll = allTasks.length;
  const unassigned = allTasks.filter(t => !t.pic).length;
  const planCount = db.catatan.filter(c => c.kategori === 'plan').length;
  const lowMembers = db.tim.filter(m => allTasks.filter(t => t.pic === m.id && t.status !== 'main').length <= 1);

  let html = `<button type="button" class="workload-pill ${filterUtama.pic===''?'active':''}" onclick="setFilterPicQuick('')">Semua (${totalAll})</button>`;
  html += db.tim.map(m => {
    const cnt = allTasks.filter(t => t.pic === m.id).length;
    const urgentCnt = allTasks.filter(t => t.pic === m.id && t.prioritas === 'urgent' && t.status !== 'main').length;
    const extra = urgentCnt ? ` • <span style="color:var(--red)">${urgentCnt} urgent</span>` : '';
    return `<button type="button" class="workload-pill ${filterUtama.pic===m.id?'active':''}" onclick="setFilterPicQuick('${m.id}')">
      <span class="pic-dot" style="background:${esc(m.warna || '#7c9eff')}"></span>
      ${esc(m.nama)} (${cnt})${extra}
    </button>`;
  }).join('');
  if (unassigned > 0) {
    html += `<button type="button" class="workload-pill ${filterUtama.pic==='__none'?'active':''}" onclick="setFilterPicQuick('__none')">Belum Ditugaskan (${unassigned})</button>`;
  }
  if (planCount > 0 || lowMembers.length > 0) {
    const alertTxt = lowMembers.length
      ? `Plan Next Task (${planCount}) • ${lowMembers.length} PIC tugas menipis`
      : `Plan Next Task (${planCount})`;
    html += `<button type="button" class="workload-pill ${lowMembers.length ? 'plan-alert' : ''}" onclick="bukaPlanNextTask()" title="Lihat atau siapkan rencana tugas berikutnya">${alertTxt}</button>`;
  }
  bar.innerHTML = html;
}

function setFilterPicQuick(picId) {
  filterUtama.pic = picId;
  const sel = document.getElementById('filter-pic');
  if (sel) sel.value = picId;
  renderWorkloadBar();
  renderProyek();
}

function onFilterUtamaChange() {
  filterUtama.pic = document.getElementById('filter-pic').value;
  filterUtama.status = document.getElementById('filter-status').value;
  filterUtama.prio = document.getElementById('filter-prio').value;
  filterUtama.deadline = document.getElementById('filter-deadline').value;
  renderWorkloadBar();
  renderProyek();
}

function resetFilterUtama() {
  filterUtama = { pic: '', status: '', prio: '', deadline: '' };
  document.getElementById('filter-pic').value = '';
  document.getElementById('filter-status').value = '';
  document.getElementById('filter-prio').value = '';
  document.getElementById('filter-deadline').value = '';
  renderWorkloadBar();
  renderProyek();
}

function toggleCollapseProyek(proyekId) {
  const p = db.proyek.find(x => x.id === proyekId);
  if (!p) return;
  p.collapsed = !p.collapsed;
  renderAll();
}

function toggleCollapseAll(collapsed) {
  db.proyek.forEach(p => { p.collapsed = collapsed; });
  renderAll();
}

function cocokFilterTugas(t) {
  if (filterUtama.pic === '__none' && t.pic) return false;
  if (filterUtama.pic && filterUtama.pic !== '__none' && t.pic !== filterUtama.pic) return false;
  if (filterUtama.status && t.status !== filterUtama.status) return false;
  if (filterUtama.prio && (t.prioritas || 'biasa') !== filterUtama.prio) return false;
  if (filterUtama.deadline) {
    const today = todayStr();
    if (filterUtama.deadline === 'unscheduled') {
      if (t.mulai || t.deadline) return false;
    } else if (filterUtama.deadline === 'overdue') {
      if (!t.deadline || t.status === 'main' || diffDays(today, t.deadline) >= 0) return false;
    } else if (filterUtama.deadline === 'today') {
      if (t.deadline !== today) return false;
    } else if (filterUtama.deadline === 'week') {
      if (!t.deadline) return false;
      const d = diffDays(today, t.deadline);
      if (d < 0 || d > 7) return false;
    }
  }
  return true;
}

let spvActionCollapsed = false;

function toggleSpvActionBox() {
  spvActionCollapsed = !spvActionCollapsed;
  renderSpvActionBox();
}

function spvAccTugas(proyekId, tugasId) {
  const p = db.proyek.find(x => x.id === proyekId);
  const t = p?.tugas.find(x => x.id === tugasId);
  if (!t) return;
  t.status = 'main';
  renderAll();
}

function spvRevisiTugas(proyekId, tugasId) {
  const p = db.proyek.find(x => x.id === proyekId);
  const t = p?.tugas.find(x => x.id === tugasId);
  if (!t) return;
  const note = prompt('Catatan revisi / tindak lanjut (kosongkan jika tidak perlu):', t.catatan || '');
  if (note === null) return;
  t.status = 'progress';
  if (note.trim()) t.catatan = note.trim();
  renderAll();
}

function renderSpvActionBox() {
  const box = document.getElementById('spv-action-box');
  if (!box) return;
  const items = [];
  db.proyek.forEach(p => {
    p.tugas.forEach(t => {
      if (t.status === 'review' || t.status === 'blocked') {
        items.push({ p, t });
      }
    });
  });
  if (!items.length) {
    box.innerHTML = '';
    return;
  }
  const revCount = items.filter(x => x.t.status === 'review').length;
  const blkCount = items.filter(x => x.t.status === 'blocked').length;
  box.innerHTML = `
    <div class="spv-action-box">
      <div class="spv-action-head">
        <div class="spv-action-title">
          <span>Butuh Tindakan SPV</span>
          ${revCount ? `<span class="badge violet">${revCount} Review SPV</span>` : ''}
          ${blkCount ? `<span class="badge red">${blkCount} Blocked</span>` : ''}
        </div>
        <button type="button" class="ghost small" onclick="toggleSpvActionBox()">${spvActionCollapsed ? 'Tampilkan' : 'Sembunyikan'}</button>
      </div>
      ${spvActionCollapsed ? '' : `
        <div class="spv-action-list">
          ${items.map(({ p, t }) => {
            const refId = `proyek|${p.id}|${t.id}`;
            const isRev = t.status === 'review';
            return `
              <div class="spv-action-item">
                <div class="spv-action-info">
                  <div class="spv-action-line">
                    <span>${esc(t.teks)}</span>
                    ${STATUS_BADGE[t.status] || ''}
                    ${renderPicBadge(t.pic)}
                  </div>
                  <div class="spv-action-meta">${esc(p.nama)}${t.catatan ? ` • Catatan: ${esc(t.catatan)}` : ''}</div>
                </div>
                <div class="spv-action-btns">
                  ${isRev ? `<button type="button" class="success small" onclick="spvAccTugas('${p.id}','${t.id}')">ACC → Main</button>` : ''}
                  <button type="button" class="warn small" onclick="spvRevisiTugas('${p.id}','${t.id}')">${isRev ? 'Minta Revisi' : 'Buka Blokir'}</button>
                  <button type="button" class="ghost small" onclick="bukaModalAtur('${refId}')">Atur</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

function getUtamaFilteredProjects() {
  const q = searchUtama;
  const hasFilter = !!(q || filterUtama.pic || filterUtama.status || filterUtama.prio || filterUtama.deadline);
  return db.proyek.map(p => {
    const matchProyek = q && p.nama.toLowerCase().includes(q);
    const tugasFiltered = p.tugas.filter(t => {
      if (!cocokFilterTugas(t)) return false;
      if (!q || matchProyek) return true;
      return t.teks.toLowerCase().includes(q) || (t.catatan || '').toLowerCase().includes(q);
    });
    if (!hasFilter) return { p, tugasFiltered: p.tugas };
    if (matchProyek && !filterUtama.pic && !filterUtama.status && !filterUtama.prio && !filterUtama.deadline) {
      return { p, tugasFiltered: p.tugas };
    }
    if (tugasFiltered.length) return { p, tugasFiltered };
    return null;
  }).filter(Boolean);
}

function renderProyek() {
  renderSpvActionBox();
  renderMainReadyBar();
  const box = document.getElementById('list-proyek');
  if (!db.proyek.length) {
    box.innerHTML = '<div class="empty">Belum ada proyek. Tambahkan proyek di atas.</div>';
    return;
  }

  const q = searchUtama;
  const proyekTampil = getUtamaFilteredProjects();

  if (!proyekTampil.length) {
    box.innerHTML = '<div class="empty">Tidak ada proyek / tugas yang cocok dengan filter atau pencarian.</div>';
    return;
  }

  box.innerHTML = proyekTampil.map(({ p, tugasFiltered }) => {
    const pi = db.proyek.indexOf(p);
    const tugasHtml = tugasFiltered.length ? tugasFiltered.map((t) => {
      const ti = p.tugas.indexOf(t);
      const refId = `proyek|${p.id}|${t.id}`;
      const inTodo = isRefInTodo(refId);
      const isMain = t.status === 'main';
      const prio = t.prioritas || 'biasa';
      const prioClass = prio === 'sedang' ? 'prio-sedang' : prio === 'urgent' ? 'prio-urgent' : '';
      const detailHtml = t.detail
        ? `<div class="task-detail" onclick="bukaModalAtur('${refId}')" title="Klik untuk atur">Detail: ${highlight(t.detail, q)}</div>`
        : '';
      const noteHtml = t.catatan
        ? `<div class="task-note" onclick="bukaModalAtur('${refId}')" title="Klik untuk atur">${highlight(t.catatan, q)}</div>`
        : '';
      return `
        <div class="task draggable-task ${isMain ? 'task-main' : ''} ${prioClass}"
          data-proyek-id="${p.id}" data-tugas-id="${t.id}"
          ondragstart="onDragStartTugas(event, '${p.id}', '${t.id}')"
          ondragover="onDragOverTugas(event, '${p.id}', '${t.id}')"
          ondrop="onDropTugas(event, '${p.id}', '${t.id}')"
          ondragend="onDragEndAll(event)">
          <span class="drag-handle" title="Geser untuk pindah posisi" onmousedown="enableDrag(this, '.task')" onmouseup="disableDrag(this, '.task')">⋮⋮</span>
          <div class="num">${pi+1}.${ti+1}</div>
          <div class="text">
            <div class="title-line">
              <span class="editable edit-input-sm" onclick="editTeksTugas('${p.id}','${t.id}')" title="Klik untuk edit">${highlight(t.teks, q)}</span>
              ${STATUS_BADGE[t.status] || ''}
              ${renderPicBadge(t.pic)}
              ${renderDeadlineBadge(t)}
              ${inTodo ? '<span class="badge yellow">ada di To-Do</span>' : ''}
            </div>
            <div class="meta">Dibuat: ${formatTanggal(t.dibuat)}${t.infoGrup ? ' • Sudah info di grup' : ''}</div>
            ${detailHtml}
            ${noteHtml}
            ${typeof renderTaskAttachmentsStrip === 'function' ? renderTaskAttachmentsStrip(t, refId, true) : ''}
          </div>
          <div class="actions">
            <select class="status-select" onchange="setTaskStatus('${refId}', this.value)">
              ${opsiStatus(t.status)}
            </select>
            ${db.proyek.length > 1 ? `<button class="ghost small" onclick="bukaModalPindahTugas('${p.id}','${t.id}')" title="Pindah tugas ke proyek lain">Pindah</button>` : ''}
            <button class="ghost small" onclick="bukaModalAtur('${refId}')">Atur</button>
            <button class="success small" onclick="arsipkanSelesai('${refId}')" title="Arsipkan ke Selesai">Selesai</button>
          </div>
        </div>
      `;
    }).join('') : '<div class="empty">Belum ada tugas.</div>';

    return `
      <div class="group ${p.collapsed ? 'collapsed' : ''}" data-proyek-id="${p.id}"
        ondragstart="onDragStartProyek(event, '${p.id}')"
        ondragover="onDragOverProyek(event, '${p.id}')"
        ondrop="onDropProyek(event, '${p.id}')"
        ondragend="onDragEndAll(event)">
        <div class="group-head">
          <span class="drag-handle" title="Geser untuk pindah posisi proyek" onmousedown="enableDrag(this, '.group')" onmouseup="disableDrag(this, '.group')">⋮⋮</span>
          <button type="button" class="collapse-btn" onclick="toggleCollapseProyek('${p.id}')" title="${p.collapsed ? 'Buka' : 'Lipat'}">${p.collapsed ? '▸' : '▾'}</button>
          <span class="num-badge">${pi+1}</span>
          <span class="title editable" onclick="editNamaProyek('${p.id}')" title="Klik untuk edit">${highlight(p.nama, q)}</span>
          <span class="count-badge">${p.tugas.length} tugas</span>
          ${db.proyek.length > 1 ? `<button class="ghost small" onclick="bukaModalGabungProyek('${p.id}')" title="Gabungkan semua tugas ke proyek lain lalu hapus proyek ini">Gabung</button>` : ''}
          <button class="success small" onclick="bukaTemplateWA('proyek','${p.id}')" title="Kirim daftar tugas proyek ini ke WhatsApp">WA Proyek</button>
          <button class="danger small" onclick="hapusProyek('${p.id}')">Hapus Proyek</button>
        </div>
        <div class="group-body">
          ${tugasHtml}
          <div class="add-task-row">
            <input type="text" id="input-tugas-${p.id}" placeholder="Tambah tugas baru..."
              onkeydown="if(event.key==='Enter') tambahTugasProyek('${p.id}')">
            <button class="primary" onclick="tambahTugasProyek('${p.id}')">Tambah</button>
          </div>
        </div>
      </div>
    `;
  }).join('');
  if (typeof hydrateTaskThumbnails === 'function') {
    hydrateTaskThumbnails(box);
  }
}

// ============================================================
// TAB BADGE COUNTER
// ============================================================
function updateTabBadges() {
  const totalTugasUtama = db.proyek.reduce((sum, p) => sum + p.tugas.length, 0);
  const totalCatatan = db.catatan.length;
  const totalTodo = db.todo.length;
  const totalSelesai = db.selesai.length;
  let totalScheduled = 0;
  db.proyek.forEach(p => p.tugas.forEach(t => { if (t.mulai || t.deadline) totalScheduled++; }));
  db.catatan.forEach(c => { if (c.mulai || c.deadline) totalScheduled++; });

  document.getElementById('tab-badge-utama').textContent = totalTugasUtama;
  document.getElementById('tab-badge-catatan').textContent = totalCatatan;
  document.getElementById('tab-badge-todo').textContent = totalTodo;
  const tlBadge = document.getElementById('tab-badge-timeline');
  if (tlBadge) tlBadge.textContent = totalScheduled;
  document.getElementById('tab-badge-selesai').textContent = totalSelesai;

  // Highlight To-Do kalau menumpuk
  const badgeTodo = document.getElementById('tab-badge-todo');
  if (totalTodo >= 5) {
    badgeTodo.style.background = '#dc2626';
    badgeTodo.style.color = '#fff';
  } else {
    badgeTodo.style.background = '';
    badgeTodo.style.color = '';
  }
}

// ============================================================
// RENDER ALL + AUTO-SAVE
// ============================================================
function renderAll(options) {
  const opts = options || {};
  const changed = Array.isArray(opts.changedSections) ? opts.changedSections : null;
  const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
  const editingProyekInline = !!(activeEl && activeEl.closest && activeEl.closest('#list-proyek .edit-input'));
  const editingCatatanInline = !!(activeEl && activeEl.closest && activeEl.closest('#list-catatan .edit-input'));

  refreshFilterDropdowns();
  renderWorkloadBar();
  if (!(opts.fromRemote && editingProyekInline && (!changed || !changed.includes('proyek')))) {
    renderProyek();
  }
  if (!(opts.fromRemote && editingCatatanInline && (!changed || !changed.includes('catatan')))) {
    renderCatatan();
  }
  refreshPilihanSumber();
  renderTodo();
  renderTimeline();
  renderLaporan();
  renderLaporanHarian(options);
  renderSelesai();
  updateTabBadges();
  if (typeof renderTeamView === 'function') renderTeamView();
  autoSave(options);
}

// ============================================================
// MENU HEADER, FILTER TOGGLE & MODAL ATUR TUGAS
// ============================================================
function toggleHeaderMenu(e) {
  e.stopPropagation();
  document.getElementById('header-menu-dropdown').classList.toggle('hidden');
}

function tutupHeaderMenu() {
  const el = document.getElementById('header-menu-dropdown');
  if (el) el.classList.add('hidden');
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.menu-wrap')) tutupHeaderMenu();
});

function toggleFilterUtama() {
  const bar = document.getElementById('utama-filter-bar');
  if (!bar) return;
  bar.classList.toggle('hidden');
}

let aturRefId = null;

function onAturKategoriChange() {
  const katSel = document.getElementById('atur-kategori');
  const proyekWrap = document.getElementById('atur-proyek-wrap');
  const proyekSel = document.getElementById('atur-proyek');
  if (!katSel || !proyekWrap || !proyekSel) return;
  if (katSel.value === 'plan' && db.proyek.length) {
    const cur = proyekSel.value;
    proyekSel.innerHTML = '<option value="">— Target Proyek (Opsional) —</option>' +
      db.proyek.map(p => `<option value="${p.id}">${esc(p.nama)}</option>`).join('');
    proyekSel.value = cur;
    proyekWrap.style.display = '';
  } else {
    proyekWrap.style.display = 'none';
  }
}

function bukaModalAtur(refId) {
  const found = findTask(refId);
  if (!found) return;
  aturRefId = refId;
  const t = found.task;
  document.getElementById('atur-teks').value = t.teks || '';
  const statusWrap = document.getElementById('atur-status-wrap');
  const statusSel = document.getElementById('atur-status');
  statusSel.innerHTML = opsiStatus(t.status || 'todo');
  statusWrap.style.display = found.tipe === 'proyek' ? '' : 'none';
  const proyekWrap = document.getElementById('atur-proyek-wrap');
  const proyekSel = document.getElementById('atur-proyek');
  const katWrap = document.getElementById('atur-kategori-wrap');
  const katSel = document.getElementById('atur-kategori');
  if (katWrap && katSel) {
    katWrap.style.display = found.tipe === 'catatan' ? '' : 'none';
    katSel.value = (t.kategori === 'spv' || t.kategori === 'plan') ? t.kategori : 'umum';
  }
  if (proyekWrap && proyekSel) {
    if (found.tipe === 'proyek' && db.proyek.length > 1) {
      proyekSel.innerHTML = db.proyek.map(p => `<option value="${p.id}" ${p.id===found.proyekId?'selected':''}>${esc(p.nama)}</option>`).join('');
      proyekWrap.style.display = '';
    } else if (found.tipe === 'catatan' && t.kategori === 'plan' && db.proyek.length) {
      proyekSel.innerHTML = '<option value="">— Target Proyek (Opsional) —</option>' +
        db.proyek.map(p => `<option value="${p.id}" ${p.id===t.targetProyekId?'selected':''}>${esc(p.nama)}</option>`).join('');
      proyekWrap.style.display = '';
    } else {
      proyekWrap.style.display = 'none';
    }
  }
  document.getElementById('atur-prio').innerHTML = opsiPrioritas(t.prioritas || 'biasa');
  document.getElementById('atur-pic').innerHTML = opsiPic(t.pic || '');
  document.getElementById('atur-mulai').value = t.mulai || '';
  document.getElementById('atur-deadline').value = t.deadline || '';
  document.getElementById('atur-target-durasi').value = t.targetDurasi || '';
  document.getElementById('atur-target-satuan').value = t.targetSatuan === 'jam' ? 'jam' : 'menit';
  document.getElementById('atur-target-jam').value = t.targetJam || '';
  const tungguEl = document.getElementById('atur-menunggu');
  if (tungguEl) tungguEl.value = t.menunggu || '';
  document.getElementById('atur-detail').value = t.detail || '';
  document.getElementById('atur-catatan').value = t.catatan || '';
  document.getElementById('atur-infogrup').checked = !!t.infoGrup;
  updateAturPicInfo();
  renderAturMediaList();
  document.getElementById('modal-atur').classList.remove('hidden');
}

function renderAturMediaList() {
  const box = document.getElementById('atur-media-list');
  if (!box || !aturRefId) return;
  const found = findTask(aturRefId);
  if (!found || typeof renderTaskAttachmentsStrip !== 'function') {
    box.innerHTML = '';
    return;
  }
  box.innerHTML = renderTaskAttachmentsStrip(found.task, aturRefId, true);
  if (typeof hydrateTaskThumbnails === 'function') {
    hydrateTaskThumbnails(box);
  }
}

async function onAturUploadImages(inputEl) {
  if (!aturRefId || !inputEl || !inputEl.files || !inputEl.files.length) return;
  const targetRefId = aturRefId;
  const found = findTask(targetRefId);
  if (!found || typeof uploadImagesToTask !== 'function') return;
  const taskSnapshot = found.task;
  const prevLen = Array.isArray(taskSnapshot.lampiran) ? taskSnapshot.lampiran.length : 0;
  const scope = (typeof isSpvUser === 'function' && !isSpvUser()) ? 'review' : 'spv';
  const count = await uploadImagesToTask(taskSnapshot, inputEl.files, scope);
  inputEl.value = '';
  if (count > 0) {
    const liveFound = findTask(targetRefId);
    if (liveFound && liveFound.task !== taskSnapshot && Array.isArray(taskSnapshot.lampiran)) {
      if (!Array.isArray(liveFound.task.lampiran)) liveFound.task.lampiran = [];
      taskSnapshot.lampiran.slice(prevLen).forEach(att => liveFound.task.lampiran.push(att));
    }
    if (aturRefId === targetRefId) renderAturMediaList();
    renderAll();
  }
}

async function hapusLampiranTugas(refId, mediaId) {
  const found = findTask(refId);
  if (!found || typeof removeTaskAttachment !== 'function') return;
  if (!confirm('Hapus gambar lampiran ini?')) return;
  await removeTaskAttachment(found.task, mediaId);
  if (aturRefId === refId) renderAturMediaList();
  renderAll();
}

function tutupModalAtur() {
  document.getElementById('modal-atur').classList.add('hidden');
  aturRefId = null;
}

function simpanModalAtur() {
  if (!aturRefId) return;
  const found = findTask(aturRefId);
  if (!found) return tutupModalAtur();
  const teks = document.getElementById('atur-teks').value.trim();
  if (!teks) return alert('Judul tugas tidak boleh kosong.');

  const nextPic = document.getElementById('atur-pic').value;
  const nextMulai = document.getElementById('atur-mulai').value || '';
  const nextDeadline = document.getElementById('atur-deadline').value || '';
  const nextTargetJam = document.getElementById('atur-target-jam').value || '';
  const refDate = nextDeadline || nextMulai || todayStr();

  if (nextPic && nextTargetJam) {
    const conflicts = findSameTargetJamConflicts(nextPic, refDate, nextTargetJam, found.task.id);
    if (conflicts.length) {
      const picNama = getPicInfo(nextPic)?.nama || 'PIC';
      const dateLabel = refDate === todayStr() ? 'hari ini' : formatTglPendek(refDate);
      const listTxt = conflicts.map(c => `- ${c.teks} (${c.sumber})`).join('\n');
      const ok = confirm(
        `Perhatian: ${picNama} sudah memiliki ${conflicts.length} tugas dengan target selesai pukul ${nextTargetJam} (${dateLabel}):\n` +
        `${listTxt}\n\nTetap simpan agar dikerjakan bersamaan di jam yang sama?`
      );
      if (!ok) return;
    }
  }

  found.task.teks = teks;
  let targetProyekId = null;
  if (found.tipe === 'proyek') {
    found.task.status = document.getElementById('atur-status').value;
    const proyekSel = document.getElementById('atur-proyek');
    if (proyekSel && proyekSel.value && proyekSel.value !== found.proyekId) {
      targetProyekId = proyekSel.value;
    }
  } else if (found.tipe === 'catatan') {
    const katSel = document.getElementById('atur-kategori');
    if (katSel) {
      found.task.kategori = (katSel.value === 'spv' || katSel.value === 'plan') ? katSel.value : 'umum';
    }
    const proyekSel = document.getElementById('atur-proyek');
    found.task.targetProyekId = (found.task.kategori === 'plan' && proyekSel) ? (proyekSel.value || '') : '';
  }
  found.task.prioritas = document.getElementById('atur-prio').value;
  found.task.pic = nextPic;
  found.task.mulai = nextMulai;
  found.task.deadline = nextDeadline;
  const durRaw = parseInt(document.getElementById('atur-target-durasi').value, 10);
  found.task.targetDurasi = (!isNaN(durRaw) && durRaw > 0) ? String(durRaw) : '';
  found.task.targetSatuan = document.getElementById('atur-target-satuan').value === 'jam' ? 'jam' : 'menit';
  found.task.targetJam = nextTargetJam;
  const tungguVal = (document.getElementById('atur-menunggu')?.value || '').trim();
  if (tungguVal) {
    if (!found.task.menunggu) found.task.menungguSejak = todayStr();
    found.task.menunggu = tungguVal;
  } else {
    found.task.menunggu = '';
    found.task.menungguSejak = '';
  }
  found.task.detail = document.getElementById('atur-detail').value.trim();
  found.task.catatan = document.getElementById('atur-catatan').value.trim();
  found.task.infoGrup = document.getElementById('atur-infogrup').checked;

  if (targetProyekId) {
    pindahTugasKeProyekLangsung(found.proyekId, found.task.id, targetProyekId, true);
  }
  tutupModalAtur();
  renderAll();
}

// ============================================================
// PINDAH TUGAS KE PROYEK LAIN & GABUNG PROYEK
// ============================================================
let pgState = null;

function pindahTugasKeProyekLangsung(fromProyekId, tugasId, toProyekId, skipRender) {
  if (!fromProyekId || !toProyekId || fromProyekId === toProyekId) return false;
  const src = db.proyek.find(p => p.id === fromProyekId);
  const dst = db.proyek.find(p => p.id === toProyekId);
  if (!src || !dst) return false;
  const idx = src.tugas.findIndex(t => t.id === tugasId);
  if (idx === -1) return false;
  const [task] = src.tugas.splice(idx, 1);
  dst.tugas.push(task);
  const oldRef = `proyek|${fromProyekId}|${tugasId}`;
  const newRef = `proyek|${toProyekId}|${tugasId}`;
  db.todo.forEach(td => { if (td.refId === oldRef) td.refId = newRef; });
  if (!skipRender) renderAll();
  return true;
}

function bukaModalPindahTugas(proyekId, tugasId) {
  const src = db.proyek.find(p => p.id === proyekId);
  const task = src ? src.tugas.find(t => t.id === tugasId) : null;
  if (!src || !task) return;
  const others = db.proyek.filter(p => p.id !== proyekId);
  if (!others.length) return alert('Belum ada proyek lain untuk tujuan pemindahan.');

  pgState = { mode: 'pindah_tugas', proyekId, tugasId };
  document.getElementById('pg-modal-title').textContent = 'Pindah Tugas ke Proyek Lain';
  document.getElementById('pg-modal-desc').innerHTML =
    `Tugas: <b>${esc(task.teks)}</b><br>Dari proyek: <b>${esc(src.nama)}</b>`;
  document.getElementById('pg-target-label').textContent = 'Pilih Proyek Tujuan';
  document.getElementById('pg-target-proyek').innerHTML = others.map(p =>
    `<option value="${p.id}">${esc(p.nama)} (${p.tugas.length} tugas)</option>`
  ).join('');
  document.getElementById('pg-confirm-btn').textContent = 'Pindahkan Tugas';
  document.getElementById('modal-pindah-gabung').classList.remove('hidden');
}

function bukaModalGabungProyek(sourceProyekId) {
  const src = db.proyek.find(p => p.id === sourceProyekId);
  if (!src) return;
  const others = db.proyek.filter(p => p.id !== sourceProyekId);
  if (!others.length) return alert('Minimal harus ada 2 proyek untuk menggabungkan proyek.');

  pgState = { mode: 'gabung_proyek', sourceProyekId };
  document.getElementById('pg-modal-title').textContent = 'Gabung Proyek ke Proyek Lain';
  document.getElementById('pg-modal-desc').innerHTML =
    `Semua tugas (${src.tugas.length}) di proyek <b>${esc(src.nama)}</b> akan dipindahkan ke proyek tujuan, lalu proyek <b>${esc(src.nama)}</b> akan menjadi kosong dan dihapus.`;
  document.getElementById('pg-target-label').textContent = 'Gabungkan ke Proyek';
  document.getElementById('pg-target-proyek').innerHTML = others.map(p =>
    `<option value="${p.id}">${esc(p.nama)} (${p.tugas.length} tugas)</option>`
  ).join('');
  document.getElementById('pg-confirm-btn').textContent = 'Gabung & Hapus Proyek Asal';
  document.getElementById('modal-pindah-gabung').classList.remove('hidden');
}

function tutupModalPindahGabung() {
  document.getElementById('modal-pindah-gabung').classList.add('hidden');
  pgState = null;
}

function konfirmasiPindahGabung() {
  if (!pgState) return;
  const targetId = document.getElementById('pg-target-proyek')?.value || '';
  if (!targetId) return alert('Pilih proyek tujuan terlebih dahulu.');

  if (pgState.mode === 'pindah_tugas') {
    const ok = pindahTugasKeProyekLangsung(pgState.proyekId, pgState.tugasId, targetId, false);
    tutupModalPindahGabung();
    if (!ok) alert('Gagal memindahkan tugas.');
  } else if (pgState.mode === 'gabung_proyek') {
    const src = db.proyek.find(p => p.id === pgState.sourceProyekId);
    const dst = db.proyek.find(p => p.id === targetId);
    if (!src || !dst || src.id === dst.id) return;
    const movedIds = src.tugas.map(t => t.id);
    dst.tugas.push(...src.tugas);
    src.tugas = [];
    movedIds.forEach(tid => {
      const oldRef = `proyek|${src.id}|${tid}`;
      const newRef = `proyek|${dst.id}|${tid}`;
      db.todo.forEach(td => { if (td.refId === oldRef) td.refId = newRef; });
    });
    db.proyek = db.proyek.filter(p => p.id !== src.id);
    tutupModalPindahGabung();
    renderAll();
  }
}

function duplikatDariModalAtur() {
  if (!aturRefId) return;
  const found = findTask(aturRefId);
  if (!found) return tutupModalAtur();
  const src = found.task;
  const copy = {
    id: uid(),
    teks: `${src.teks} (Salinan)`,
    status: 'todo',
    infoGrup: false,
    dibuat: todayStr(),
    prioritas: src.prioritas || 'biasa',
    pic: src.pic || '',
    mulai: '',
    deadline: '',
    targetDurasi: src.targetDurasi || '',
    targetSatuan: src.targetSatuan === 'jam' ? 'jam' : 'menit',
    targetJam: src.targetJam || '',
    catatan: src.catatan || '',
    detail: src.detail || '',
    lampiran: Array.isArray(src.lampiran) ? src.lampiran.map(a => ({ ...a })) : [],
    menunggu: '',
    menungguSejak: ''
  };
  if (found.tipe === 'proyek') {
    const p = db.proyek.find(x => x.id === found.proyekId);
    if (p) p.tugas.push(copy);
  } else if (found.tipe === 'catatan') {
    copy.kategori = (src.kategori === 'spv' || src.kategori === 'plan') ? src.kategori : 'umum';
    copy.targetProyekId = src.targetProyekId || '';
    db.catatan.push(copy);
  }
  tutupModalAtur();
  renderAll();
}

function waDariModalAtur() {
  if (!aturRefId) return;
  const parts = aturRefId.split('|');
  tutupModalAtur();
  if (parts[0] === 'proyek') bukaTemplateWA('tugas', parts[1], parts[2]);
  else if (parts[0] === 'catatan') bukaTemplateWA('catatan', parts[1]);
}

function hapusDariModalAtur() {
  if (!aturRefId) return;
  const parts = aturRefId.split('|');
  const ref = aturRefId;
  if (parts[0] === 'proyek') {
    if (cekKunci()) return;
    tutupModalAtur();
    hapusTugasProyek(parts[1], parts[2]);
  } else if (parts[0] === 'catatan') {
    if (cekKunci()) return;
    tutupModalAtur();
    hapusCatatan(parts[1]);
  }
}

// ============================================================
// PENGINGAT SAAT REFRESH (DEADLINE, TERLAMBAT, BLOCKED, REVIEW)
// ============================================================
function cekPengingatRefresh(forceShow) {
  const today = todayStr();
  const overdue = [];
  const dueToday = [];
  const dueTomorrow = [];
  const blocked = [];
  const review = [];

  db.proyek.forEach(p => {
    p.tugas.forEach(t => {
      const pic = getPicInfo(t.pic)?.nama || 'Belum ditugaskan';
      const item = { proyek: p.nama, teks: t.teks, pic, deadline: t.deadline, status: t.status };
      if (t.status !== 'main' && t.deadline) {
        const sisa = diffDays(today, t.deadline);
        if (sisa < 0) overdue.push({ ...item, telat: Math.abs(sisa) });
        else if (sisa === 0) dueToday.push(item);
        else if (sisa === 1) dueTomorrow.push(item);
      }
      if (t.status === 'blocked') blocked.push(item);
      if (t.status === 'review') review.push(item);
    });
  });

  const total = overdue.length + dueToday.length + dueTomorrow.length + blocked.length + review.length;
  if (!total && !forceShow) return;

  const box = document.getElementById('reminder-content');
  if (!box) return;

  if (!total) {
    box.innerHTML = '<div class="empty">Tidak ada tugas terlambat, deadline dekat, blocked, atau menunggu review saat ini.</div>';
  } else {
    const renderSec = (title, color, arr, extraFn) => {
      if (!arr.length) return '';
      return `<div class="reminder-box">
        <div class="reminder-title" style="color:${color};">${title} (${arr.length})</div>
        ${arr.map(x => `<div class="reminder-item"><b>${esc(x.teks)}</b><br><span style="font-size:11.5px;color:var(--t3);">Proyek: ${esc(x.proyek)} | PIC: ${esc(x.pic)}${extraFn(x)}</span></div>`).join('')}
      </div>`;
    };
    box.innerHTML =
      renderSec('Terlambat (Melewati Deadline)', 'var(--red)', overdue, x => ` | Terlambat ${x.telat} hari (${formatTglPendek(x.deadline)})`) +
      renderSec('Deadline Hari Ini', 'var(--amber)', dueToday, () => ' | Hari ini') +
      renderSec('Deadline Besok', 'var(--accent)', dueTomorrow, x => ` | ${formatTglPendek(x.deadline)}`) +
      renderSec('Blocked / Ada Kendala', 'var(--red)', blocked, () => '') +
      renderSec('Menunggu Review SPV', 'var(--violet)', review, () => '');
  }

  document.getElementById('modal-reminder').classList.remove('hidden');
}

function tutupModalReminder() {
  document.getElementById('modal-reminder').classList.add('hidden');
}

function lihatTerlambatDariReminder() {
  tutupModalReminder();
  aktifkanTab('utama');
  simpanTabAktif('utama');
}


// ============================================================
// DRAG & DROP REORDER (PROYEK, TUGAS, CATATAN)
// ============================================================
let dragState = null;

function enableDrag(handle, selector) {
  const el = handle.closest(selector);
  if (el) el.setAttribute('draggable', 'true');
}

function disableDrag(handle, selector) {
  const el = handle.closest(selector);
  if (el) el.removeAttribute('draggable');
}

function clearDropIndicators() {
  document.querySelectorAll('.drop-before, .drop-after, .drop-into').forEach(el => {
    el.classList.remove('drop-before', 'drop-after', 'drop-into');
  });
}

function onDragEndAll() {
  dragState = null;
  clearDropIndicators();
  document.querySelectorAll('.dragging').forEach(el => el.classList.remove('dragging'));
  document.querySelectorAll('[draggable="true"]').forEach(el => el.removeAttribute('draggable'));
}

function onDragStartProyek(e, proyekId) {
  if (e.target.closest('.task')) return;
  dragState = { type: 'proyek', proyekId };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', proyekId);
  const el = e.currentTarget;
  setTimeout(() => el.classList.add('dragging'), 0);
}

function onDragOverProyek(e, targetProyekId) {
  if (!dragState) return;
  if (dragState.type === 'proyek') {
    if (dragState.proyekId === targetProyekId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    clearDropIndicators();
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.classList.add(e.clientY < rect.top + rect.height / 2 ? 'drop-before' : 'drop-after');
  } else if (dragState.type === 'tugas') {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    clearDropIndicators();
    e.currentTarget.classList.add('drop-into');
  }
}

function onDropProyek(e, targetProyekId) {
  if (!dragState) return;
  e.preventDefault();
  e.stopPropagation();

  if (dragState.type === 'proyek' && dragState.proyekId !== targetProyekId) {
    const fromIdx = db.proyek.findIndex(p => p.id === dragState.proyekId);
    if (fromIdx === -1) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const insertAfter = e.clientY >= rect.top + rect.height / 2;
    const [item] = db.proyek.splice(fromIdx, 1);
    const toIdx = db.proyek.findIndex(p => p.id === targetProyekId);
    if (toIdx === -1) db.proyek.push(item);
    else db.proyek.splice(insertAfter ? toIdx + 1 : toIdx, 0, item);
    onDragEndAll();
    renderAll();
  } else if (dragState.type === 'tugas') {
    moveTugas(dragState.proyekId, dragState.tugasId, targetProyekId, null, true);
  }
}

function onDragStartTugas(e, proyekId, tugasId) {
  e.stopPropagation();
  dragState = { type: 'tugas', proyekId, tugasId };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', tugasId);
  const el = e.currentTarget;
  setTimeout(() => el.classList.add('dragging'), 0);
}

function onDragOverTugas(e, targetProyekId, targetTugasId) {
  if (!dragState || dragState.type !== 'tugas') return;
  if (dragState.proyekId === targetProyekId && dragState.tugasId === targetTugasId) return;
  e.preventDefault();
  e.stopPropagation();
  e.dataTransfer.dropEffect = 'move';
  clearDropIndicators();
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.classList.add(e.clientY < rect.top + rect.height / 2 ? 'drop-before' : 'drop-after');
}

function onDropTugas(e, targetProyekId, targetTugasId) {
  if (!dragState || dragState.type !== 'tugas') return;
  e.preventDefault();
  e.stopPropagation();
  if (dragState.proyekId === targetProyekId && dragState.tugasId === targetTugasId) return;
  const rect = e.currentTarget.getBoundingClientRect();
  const insertAfter = e.clientY >= rect.top + rect.height / 2;
  moveTugas(dragState.proyekId, dragState.tugasId, targetProyekId, targetTugasId, insertAfter);
}

function moveTugas(fromProyekId, tugasId, toProyekId, targetTugasId, insertAfter) {
  const fromP = db.proyek.find(p => p.id === fromProyekId);
  const toP = db.proyek.find(p => p.id === toProyekId);
  if (!fromP || !toP) return;
  const fromIdx = fromP.tugas.findIndex(t => t.id === tugasId);
  if (fromIdx === -1) return;

  const [task] = fromP.tugas.splice(fromIdx, 1);
  if (targetTugasId) {
    const toIdx = toP.tugas.findIndex(t => t.id === targetTugasId);
    if (toIdx === -1) toP.tugas.push(task);
    else toP.tugas.splice(insertAfter ? toIdx + 1 : toIdx, 0, task);
  } else {
    toP.tugas.push(task);
  }

  if (fromProyekId !== toProyekId) {
    const oldRef = `proyek|${fromProyekId}|${tugasId}`;
    const newRef = `proyek|${toProyekId}|${tugasId}`;
    db.todo.forEach(t => { if (t.refId === oldRef) t.refId = newRef; });
  }

  onDragEndAll();
  renderAll();
}

function onDragStartCatatan(e, catatanId) {
  dragState = { type: 'catatan', catatanId };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', catatanId);
  const el = e.currentTarget;
  setTimeout(() => el.classList.add('dragging'), 0);
}

function onDragOverCatatan(e, targetCatatanId) {
  if (!dragState || dragState.type !== 'catatan') return;
  if (dragState.catatanId === targetCatatanId) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  clearDropIndicators();
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.classList.add(e.clientY < rect.top + rect.height / 2 ? 'drop-before' : 'drop-after');
}

function onDropCatatan(e, targetCatatanId) {
  if (!dragState || dragState.type !== 'catatan') return;
  e.preventDefault();
  e.stopPropagation();
  if (dragState.catatanId === targetCatatanId) return;
  const fromIdx = db.catatan.findIndex(c => c.id === dragState.catatanId);
  if (fromIdx === -1) return;
  const rect = e.currentTarget.getBoundingClientRect();
  const insertAfter = e.clientY >= rect.top + rect.height / 2;
  const [item] = db.catatan.splice(fromIdx, 1);
  const toIdx = db.catatan.findIndex(c => c.id === targetCatatanId);
  if (toIdx === -1) db.catatan.push(item);
  else db.catatan.splice(insertAfter ? toIdx + 1 : toIdx, 0, item);
  onDragEndAll();
  renderAll();
}

