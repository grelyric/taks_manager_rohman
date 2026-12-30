// ============================================================
// IMPORT TUGAS DARI ANALISA AI (GEMINI)
// ============================================================
const AI_PROMPT_TEMPLATE = `Tolong analisa file dan pesan WA dari bos saya ini.

Aturan penting pengelompokan tugas:
- JANGAN memecah sub-langkah teknis menjadi tugas terpisah.
- Sesuaikan jumlah tugas dengan topik/poin inti dari atasan (jika ada 3 poin inti, buat 3 tugas; jika ada poin yang sangat berkaitan dan bisa dikerjakan sekaligus, boleh digabung; hanya pisah jika memang modul berbeda atau dikerjakan oleh orang berbeda).
- Untuk tugas bertipe perbaikan / revisi / penambahan fitur, langkah pengecekan awal (cek kode, cek data, cek penyebab, reproduksi bug, verifikasi hasil) JANGAN dibuat tugas terpisah. Gabungkan sebagai bagian dari langkah pengerjaan di dalam DETAIL, dengan urutan: cek kondisi saat ini -> pengerjaan perbaikan/revisi/penambahan -> verifikasi hasil.
- Buat tugas "Pengecekan" tersendiri HANYA jika permintaan atasan memang murni meminta pengecekan/investigasi/audit tanpa perbaikan, atau pengecekan harus dilakukan lebih dulu oleh orang yang berbeda dan hasilnya menentukan pekerjaan lain.
- Pastikan tidak ada poin dari atasan yang terlewat: seluruh permintaan, angka/jumlah, nama halaman/menu/fitur, batasan, dan hal yang tidak boleh diubah harus tercantum di DETAIL agar programmer atau AI lain bisa mengerjakan tanpa membaca chat aslinya.
- Jika ada hal yang tidak jelas atau butuh konfirmasi atasan, tulis di CATATAN (jangan menebak).
- Masukkan seluruh penjelasan problem, solusi, serta daftar langkah teknis yang harus dilakukan programmer ke dalam bagian DETAIL secara ringkas, lengkap, dan jelas.

Gunakan format persis seperti di bawah ini agar bisa langsung saya import ke Task Manager:

PROYEK: [Nama Proyek atau Umum]
1. TUGAS: [Judul tugas utama yang singkat & jelas]
   DETAIL: [Ringkasan problem/permintaan, lalu langkah kerja berurutan (cek kondisi saat ini, pengerjaan, verifikasi hasil), dan semua poin teknis/detail dari atasan dalam 1 paragraf padat]
   PRIORITAS: [urgent / sedang / biasa]
   ESTIMASI: [angka menit atau jam total untuk cek + pengerjaan + verifikasi, contoh: 45 menit atau 2 jam]
   CATATAN: [Catatan/kendala/koordinasi/hal yang perlu dikonfirmasi jika ada, atau -]`;

let aiParsedTasks = [];
let aiDetectedProject = '';
let aiImportTarget = 'utama'; // 'utama' | 'plan'

function salinPromptAI() {
  copyToClipboard(AI_PROMPT_TEMPLATE);
}

function bukaModalImportAI(mode) {
  aiImportTarget = (mode === 'plan') ? 'plan' : 'utama';
  const isPlan = aiImportTarget === 'plan';

  const titleEl = document.getElementById('ai-modal-title');
  if (titleEl) {
    titleEl.textContent = isPlan ? 'Import Plan / Next Task dari Analisa AI' : 'Import Tugas dari Analisa AI';
  }
  const confirmBtn = document.getElementById('ai-confirm-btn');
  if (confirmBtn) {
    confirmBtn.textContent = isPlan ? 'Masukkan ke Plan / Next Task' : 'Masukkan ke Tugas Utama';
  }

  const sel = document.getElementById('ai-target-proyek');
  if (sel) {
    let opts = isPlan ? '<option value="">— Target Proyek (Opsional) —</option>' : '';
    opts += '<option value="__new">+ Buat Proyek Baru (sesuai hasil AI / nama di bawah)</option>';
    db.proyek.forEach(p => {
      opts += `<option value="${esc(p.id)}">Proyek: ${esc(p.nama)}</option>`;
    });
    sel.innerHTML = opts;
    if (isPlan) {
      const planProySel = document.getElementById('catatan-plan-proyek');
      sel.value = (planProySel && planProySel.value) ? planProySel.value : '';
    } else if (db.proyek.length) {
      sel.value = db.proyek[0].id;
    }
  }
  onAiTargetProyekChange();
  const input = document.getElementById('ai-raw-input');
  if (input && !input.value.trim()) {
    aiParsedTasks = [];
    renderAiImportPreview();
  }
  document.getElementById('modal-import-ai')?.classList.remove('hidden');
}

function tutupModalImportAI() {
  document.getElementById('modal-import-ai')?.classList.add('hidden');
}

function onAiTargetProyekChange() {
  const sel = document.getElementById('ai-target-proyek');
  const newWrap = document.getElementById('ai-new-proyek-wrap');
  if (sel && newWrap) {
    newWrap.style.display = sel.value === '__new' ? '' : 'none';
  }
}

function parsePrioritasAI(raw) {
  const s = (raw || '').toLowerCase();
  if (/urgent|tinggi|high|penting|kritis|segera/.test(s)) return 'urgent';
  if (/sedang|medium|menengah|normal/.test(s)) return 'sedang';
  return 'biasa';
}

function parseEstimasiAI(raw) {
  const s = (raw || '').toLowerCase();
  const m = s.match(/(\d+)\s*(jam|j|hr|hour|menit|mnt|min|m)?/i);
  if (!m) return { durasi: '', satuan: 'menit' };
  const num = parseInt(m[1], 10);
  if (isNaN(num) || num <= 0) return { durasi: '', satuan: 'menit' };
  const unitRaw = (m[2] || '').toLowerCase();
  const satuan = /^(jam|j|hr|hour)/.test(unitRaw) ? 'jam' : 'menit';
  return { durasi: String(num), satuan };
}

function parseAnalisaAIText(rawText) {
  const normalizedRaw = String(rawText || '').replace(/\r\n/g, '\n');
  const hasExplicitTugasTag = /(?:^|\n)\s*(?:[-•*]|\d+[.)])?\s*(?:\*\*|__)?TUGAS(?:\*\*|__)?\s*:/i.test(normalizedRaw);
  const lines = normalizedRaw.split('\n');
  let proyekNama = '';
  const tasks = [];
  let cur = null;
  let lastField = '';

  const flush = () => {
    if (cur && cur.teks) {
      cur.teks = cur.teks.trim();
      cur.detail = cur.detail.trim();
      cur.catatan = cur.catatan.trim();
      if (cur.catatan === '-' || /^tidak ada$/i.test(cur.catatan)) cur.catatan = '';
      tasks.push(cur);
    }
    cur = null;
    lastField = '';
  };

  for (let rawLine of lines) {
    const clean = rawLine.replace(/\*\*/g, '').replace(/__/g, '').trim();
    if (!clean) continue;

    const mProyek = clean.match(/^PROYEK\s*:\s*(.+)$/i);
    if (mProyek) {
      proyekNama = mProyek[1].replace(/^\[|\]$/g, '').trim();
      continue;
    }

    const mTugasPrefix = clean.match(/^(?:[-•*]|\d+[.)])?\s*TUGAS\s*:\s*(.+)$/i);
    const mNumbered = !hasExplicitTugasTag ? clean.match(/^(\d+)[.)]\s+(.+)$/) : null;

    if (mTugasPrefix) {
      flush();
      cur = { teks: mTugasPrefix[1], detail: '', prioritas: 'biasa', targetDurasi: '', targetSatuan: 'menit', includeTiming: true, catatan: '', pic: '', checked: true };
      lastField = 'teks';
      continue;
    }

    if (mNumbered && !/^(DETAIL|SOLUSI|PROBLEM|PRIORITAS|ESTIMASI|DURASI|WAKTU|CATATAN|KENDALA)\s*:/i.test(mNumbered[2])) {
      flush();
      cur = { teks: mNumbered[2].replace(/^TUGAS\s*:\s*/i, ''), detail: '', prioritas: 'biasa', targetDurasi: '', targetSatuan: 'menit', includeTiming: true, catatan: '', pic: '', checked: true };
      lastField = 'teks';
      continue;
    }

    if (!cur) continue;

    const mDetail = clean.match(/^(?:DETAIL|SOLUSI|PROBLEM|DESKRIPSI)\s*:\s*(.+)$/i);
    if (mDetail) {
      cur.detail = cur.detail ? `${cur.detail} ${mDetail[1]}` : mDetail[1];
      lastField = 'detail';
      continue;
    }

    const mPrio = clean.match(/^PRIORITAS\s*:\s*(.+)$/i);
    if (mPrio) {
      cur.prioritas = parsePrioritasAI(mPrio[1]);
      lastField = '';
      continue;
    }

    const mEst = clean.match(/^(?:ESTIMASI|DURASI|WAKTU)\s*:\s*(.+)$/i);
    if (mEst) {
      const est = parseEstimasiAI(mEst[1]);
      cur.targetDurasi = est.durasi;
      cur.targetSatuan = est.satuan;
      lastField = '';
      continue;
    }

    const mCat = clean.match(/^(?:CATATAN|KENDALA)\s*:\s*(.+)$/i);
    if (mCat) {
      cur.catatan = mCat[1];
      lastField = 'catatan';
      continue;
    }

    if (lastField === 'detail') {
      cur.detail += ' ' + clean;
    } else if (lastField === 'catatan') {
      cur.catatan += ' ' + clean;
    }
  }
  flush();

  return { proyekNama, tasks };
}

function prosesPreviewImportAI() {
  const raw = document.getElementById('ai-raw-input')?.value || '';
  const res = parseAnalisaAIText(raw);
  const globalInclude = document.getElementById('ai-include-timing')?.checked ?? true;
  aiDetectedProject = res.proyekNama;
  aiParsedTasks = res.tasks.map(t => ({ ...t, includeTiming: globalInclude }));

  const newNamaEl = document.getElementById('ai-new-proyek-nama');
  if (newNamaEl && res.proyekNama && !newNamaEl.value.trim()) {
    newNamaEl.value = res.proyekNama;
  }
  renderAiImportPreview();
}

function onAiIncludeTimingChange() {
  const checked = document.getElementById('ai-include-timing')?.checked ?? true;
  aiParsedTasks.forEach(t => { t.includeTiming = checked; });
  renderAiImportPreview();
}

function onAiTaskTimingToggle(idx, checked) {
  if (!aiParsedTasks[idx]) return;
  aiParsedTasks[idx].includeTiming = checked;
  const masterEl = document.getElementById('ai-include-timing');
  if (masterEl) {
    const withDur = aiParsedTasks.filter(t => t.targetDurasi);
    if (withDur.length) {
      masterEl.checked = withDur.every(t => t.includeTiming);
    }
  }
  renderAiImportPreview();
}

function renderAiImportPreview() {
  const wrap = document.getElementById('ai-import-preview');
  const btn = document.getElementById('ai-confirm-btn');
  if (!wrap) return;

  if (!aiParsedTasks.length) {
    wrap.innerHTML = '<div class="empty" style="padding:14px;">Tempel hasil analisa AI di atas lalu klik <b>Proses &amp; Preview</b>.</div>';
    if (btn) btn.disabled = true;
    return;
  }

  if (btn) btn.disabled = false;
  const prioBadge = p => p === 'urgent'
    ? '<span class="badge red">Urgent</span>'
    : p === 'sedang'
      ? '<span class="badge orange">Sedang</span>'
      : '<span class="badge gray">Biasa</span>';
  wrap.innerHTML = aiParsedTasks.map((t, idx) => `
    <div class="ai-preview-card">
      <div class="ai-preview-top">
        <label class="checklist" style="margin:0;align-items:flex-start;gap:8px;flex:1;cursor:pointer;">
          <input type="checkbox" ${t.checked ? 'checked' : ''} onchange="aiParsedTasks[${idx}].checked = this.checked">
          <div style="flex:1;min-width:0;">
            <div style="font-weight:600;color:var(--t1);font-size:14px;line-height:1.45;">${esc(t.teks)}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px;">
              ${prioBadge(t.prioritas)}
              ${t.targetDurasi ? (() => {
                const jamEst = hitungTargetJamOtomatis(t.targetDurasi, t.targetSatuan);
                const jamTxt = jamEst ? ` → selesai ~${jamEst}` : '';
                return `<label class="checklist" style="margin:0;gap:5px;cursor:pointer;" onclick="event.stopPropagation()">
                  <input type="checkbox" ${t.includeTiming ? 'checked' : ''} onchange="onAiTaskTimingToggle(${idx}, this.checked)">
                  <span class="badge ${t.includeTiming ? 'blue' : 'gray'}" style="${t.includeTiming ? '' : 'text-decoration:line-through;opacity:0.7;'}">Estimasi: ${esc(t.targetDurasi)} ${t.targetSatuan}${jamTxt}</span>
                </label>`;
              })() : ''}
            </div>
            ${t.detail ? `<div style="font-size:13px;color:var(--t2);margin-top:7px;line-height:1.55;"><b>Detail:</b> ${esc(t.detail)}</div>` : ''}
            ${t.catatan ? `<div style="font-size:12.5px;color:var(--amber);margin-top:5px;line-height:1.45;"><b>Catatan:</b> ${esc(t.catatan)}</div>` : ''}
          </div>
        </label>
        <select class="pic-select" onchange="aiParsedTasks[${idx}].pic = this.value" style="min-width:130px;margin:0;">
          ${opsiPic(t.pic)}
        </select>
      </div>
    </div>
  `).join('');
}

function konfirmasiImportAI() {
  const dipilih = aiParsedTasks.filter(t => t.checked);
  if (!dipilih.length) return alert('Pilih minimal 1 tugas untuk dimasukkan.');

  const sel = document.getElementById('ai-target-proyek');
  let targetProyek = null;
  if (sel && sel.value === '__new') {
    const namaBaru = (document.getElementById('ai-new-proyek-nama')?.value || aiDetectedProject || 'Tugas Baru dari AI').trim();
    targetProyek = db.proyek.find(p => p.nama.toLowerCase() === namaBaru.toLowerCase());
    if (!targetProyek) {
      targetProyek = { id: uid(), nama: namaBaru, tugas: [], collapsed: false };
      db.proyek.push(targetProyek);
    }
  } else if (sel && sel.value) {
    targetProyek = db.proyek.find(p => p.id === sel.value) || null;
  }

  if (aiImportTarget === 'plan') {
    const targetProyekId = targetProyek ? targetProyek.id : '';
    dipilih.forEach(item => {
      const useTiming = !!item.includeTiming && !!item.targetDurasi;
      const targetJam = useTiming ? hitungTargetJamOtomatis(item.targetDurasi, item.targetSatuan) : '';
      db.catatan.push({
        id: uid(),
        teks: item.teks,
        dibuat: todayStr(),
        status: 'todo',
        infoGrup: false,
        prioritas: item.prioritas || 'biasa',
        pic: item.pic || '',
        mulai: '',
        deadline: '',
        targetDurasi: useTiming ? item.targetDurasi : '',
        targetSatuan: useTiming && item.targetSatuan === 'jam' ? 'jam' : 'menit',
        targetJam,
        catatan: item.catatan || '',
        detail: item.detail || '',
        menunggu: '',
        menungguSejak: '',
        targetProyekId,
        kategori: 'plan'
      });
    });
  } else {
    if (!targetProyek) {
      const namaBaru = (document.getElementById('ai-new-proyek-nama')?.value || aiDetectedProject || 'Tugas Baru dari AI').trim();
      targetProyek = db.proyek.find(p => p.nama.toLowerCase() === namaBaru.toLowerCase());
      if (!targetProyek) {
        targetProyek = { id: uid(), nama: namaBaru, tugas: [], collapsed: false };
        db.proyek.push(targetProyek);
      }
    }

    dipilih.forEach(item => {
      const useTiming = !!item.includeTiming && !!item.targetDurasi;
      const targetJam = useTiming ? hitungTargetJamOtomatis(item.targetDurasi, item.targetSatuan) : '';
      targetProyek.tugas.push({
        id: uid(),
        teks: item.teks,
        status: 'todo',
        infoGrup: false,
        dibuat: todayStr(),
        prioritas: item.prioritas || 'biasa',
        pic: item.pic || '',
        mulai: '',
        deadline: '',
        targetDurasi: useTiming ? item.targetDurasi : '',
        targetSatuan: useTiming && item.targetSatuan === 'jam' ? 'jam' : 'menit',
        targetJam,
        catatan: item.catatan || '',
        detail: item.detail || '',
        menunggu: '',
        menungguSejak: ''
      });
    });
  }

  const input = document.getElementById('ai-raw-input');
  if (input) input.value = '';
  aiParsedTasks = [];
  tutupModalImportAI();
  renderAll();
}
