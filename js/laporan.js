// ============================================================
// TAB 5: LAPORAN ATASAN
// ============================================================
function getPeriodeRange() {
  const mode = document.getElementById('lap-periode')?.value || 'bulan';
  const today = todayStr();
  const d = new Date(today + 'T00:00:00');
  if (mode === 'minggu') {
    const day = d.getDay() || 7;
    const start = new Date(d);
    start.setDate(d.getDate() - day + 1);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return { dari: start.toISOString().slice(0, 10), sampai: end.toISOString().slice(0, 10) };
  }
  if (mode === 'bulan') {
    const dari = `${today.slice(0, 7)}-01`;
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().slice(0, 10);
    return { dari, sampai: last };
  }
  if (mode === 'bulan_lalu') {
    const first = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    const last = new Date(d.getFullYear(), d.getMonth(), 0);
    return { dari: first.toISOString().slice(0, 10), sampai: last.toISOString().slice(0, 10) };
  }
  if (mode === 'custom') {
    return {
      dari: document.getElementById('lap-dari')?.value || '',
      sampai: document.getElementById('lap-sampai')?.value || ''
    };
  }
  return { dari: '', sampai: '' };
}

function onLaporanPeriodeChange() {
  const mode = document.getElementById('lap-periode')?.value || 'bulan';
  const dariEl = document.getElementById('lap-dari');
  const sampaiEl = document.getElementById('lap-sampai');
  if (mode === 'semua') {
    if (dariEl) dariEl.value = '';
    if (sampaiEl) sampaiEl.value = '';
  } else {
    const range = getPeriodeRange();
    if (dariEl && range.dari) dariEl.value = range.dari;
    if (sampaiEl && range.sampai) sampaiEl.value = range.sampai;
  }
  renderLaporan();
}

function onLaporanDateInput() {
  const sel = document.getElementById('lap-periode');
  if (sel) sel.value = 'custom';
  renderLaporan();
}

function getLaporanData() {
  const mode = document.getElementById('lap-periode')?.value || 'bulan';
  const dari = mode === 'semua' ? '' : (document.getElementById('lap-dari')?.value || getPeriodeRange().dari);
  const sampai = mode === 'semua' ? '' : (document.getElementById('lap-sampai')?.value || getPeriodeRange().sampai);
  const fPic = document.getElementById('lap-pic')?.value || '';
  const fProyekId = document.getElementById('lap-proyek')?.value || '';
  const fProyekNama = fProyekId ? (db.proyek.find(p => p.id === fProyekId)?.nama || '') : '';
  const today = todayStr();

  const aktif = [];
  db.proyek.forEach(p => {
    if (fProyekId && p.id !== fProyekId) return;
    p.tugas.forEach(t => {
      if (fPic && t.pic !== fPic) return;
      aktif.push({ proyek: p.nama, t });
    });
  });

  const selesai = db.selesai.filter(s => {
    if (fProyekNama && s.proyek !== fProyekNama) return false;
    if (fPic && s.pic !== fPic) return false;
    if (dari && s.tanggal < dari) return false;
    if (sampai && s.tanggal > sampai) return false;
    return true;
  });

  const terlambat = aktif.filter(x => x.t.deadline && x.t.status !== 'main' && diffDays(today, x.t.deadline) < 0);
  const blockedOrReview = aktif.filter(x => x.t.status === 'blocked' || x.t.status === 'review');
  const selesaiBerDeadline = selesai.filter(s => s.deadline);
  const tepatWaktu = selesaiBerDeadline.filter(s => s.tanggal <= s.deadline).length;
  const pctTepat = selesaiBerDeadline.length ? Math.round((tepatWaktu / selesaiBerDeadline.length) * 100) : 100;

  return { dari, sampai, aktif, selesai, terlambat, blockedOrReview, pctTepat };
}

let laporanSelesaiShowAll = false;

function toggleLaporanSelesaiShowAll() {
  laporanSelesaiShowAll = !laporanSelesaiShowAll;
  renderLaporan();
}

function bukaModalPrintLaporan() {
  const { aktif, selesai } = getLaporanData();
  const cAktif = document.getElementById('print-opt-aktif-count');
  const cSelesai = document.getElementById('print-opt-selesai-count');
  if (cAktif) cAktif.textContent = `(${aktif.length})`;
  if (cSelesai) cSelesai.textContent = `(${selesai.length})`;
  document.getElementById('modal-print-laporan')?.classList.remove('hidden');
}

function tutupModalPrintLaporan() {
  document.getElementById('modal-print-laporan')?.classList.add('hidden');
}

function eksekusiPrintLaporan() {
  const content = document.getElementById('laporan-content');
  const incAktif = document.getElementById('print-opt-aktif')?.checked ?? true;
  const incSelesai = document.getElementById('print-opt-selesai')?.checked ?? true;
  if (content) {
    content.classList.toggle('hide-print-aktif', !incAktif);
    content.classList.toggle('hide-print-selesai', !incSelesai);
  }
  tutupModalPrintLaporan();
  window.print();
}

function renderLaporan() {
  const box = document.getElementById('laporan-content');
  if (!box) return;
  const dariEl = document.getElementById('lap-dari');
  const sampaiEl = document.getElementById('lap-sampai');
  if (dariEl && !dariEl.value && document.getElementById('lap-periode')?.value !== 'semua') {
    const r = getPeriodeRange();
    dariEl.value = r.dari;
    sampaiEl.value = r.sampai;
  }

  const { dari, sampai, aktif, selesai, terlambat, blockedOrReview, pctTepat } = getLaporanData();
  const labelPeriode = (dari || sampai)
    ? `${dari ? formatTanggal(dari) : '...'} s/d ${sampai ? formatTanggal(sampai) : '...'}`
    : 'Semua Waktu';
  const fPicId = document.getElementById('lap-pic')?.value || '';
  const fProyekId = document.getElementById('lap-proyek')?.value || '';
  const labelPic = fPicId ? (getPicInfo(fPicId)?.nama || '-') : 'Semua PIC';
  const labelProyek = fProyekId ? (db.proyek.find(p => p.id === fProyekId)?.nama || '-') : 'Semua Proyek';

  const rekapTim = db.tim.map(m => {
    const mAktif = aktif.filter(x => x.t.pic === m.id);
    const mSelesai = selesai.filter(s => s.pic === m.id);
    const mSelesaiDL = mSelesai.filter(s => s.deadline);
    const mTepat = mSelesaiDL.filter(s => s.tanggal <= s.deadline).length;
    const pctOnTime = mSelesaiDL.length ? `${Math.round((mTepat / mSelesaiDL.length) * 100)}%` : '-';
    const mTelat = terlambat.filter(x => x.t.pic === m.id);
    const mReview = mAktif.filter(x => x.t.status === 'review' || x.t.status === 'blocked');
    return { m, aktif: mAktif.length, selesai: mSelesai.length, pctOnTime, telat: mTelat.length, review: mReview.length };
  });

  box.innerHTML = `
    <div class="print-header">
      <div class="print-title">LAPORAN KINERJA &amp; PROGRES TIM IT</div>
      <div class="print-meta">
        Periode: <b>${labelPeriode}</b> | PIC: <b>${esc(labelPic)}</b> | Proyek: <b>${esc(labelProyek)}</b> | Dicetak: <b>${formatTanggal(todayStr())}</b>
      </div>
    </div>
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Tugas Aktif</div>
        <div class="kpi-val">${aktif.length}</div>
        <div class="kpi-sub">Sedang dikerjakan / antri</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Selesai (Periode Ini)</div>
        <div class="kpi-val is-green">${selesai.length}</div>
        <div class="kpi-sub">Tepat waktu: ${pctTepat}%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Terlambat (Overdue)</div>
        <div class="kpi-val ${terlambat.length ? 'is-red' : ''}">${terlambat.length}</div>
        <div class="kpi-sub">Melewati deadline</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Review SPV / Blocked</div>
        <div class="kpi-val ${blockedOrReview.length ? 'is-amber' : ''}">${blockedOrReview.length}</div>
        <div class="kpi-sub">Perlu tindak lanjut</div>
      </div>
    </div>

    <div class="section-title">Ringkasan Per Anggota Tim</div>
    <div class="report-table-wrap">
      <table class="report-table">
        <thead><tr><th>Nama</th><th>Role</th><th>Tugas Aktif</th><th>Review / Blocked</th><th>Selesai (Periode)</th><th>% Tepat Waktu</th><th>Terlambat</th></tr></thead>
        <tbody>
          ${rekapTim.map(r => `<tr>
            <td><span class="pic-badge"><span class="pic-dot" style="background:${esc(r.m.warna)}"></span>${esc(r.m.nama)}</span></td>
            <td>${esc(r.m.role || '-')}</td>
            <td>${r.aktif}</td>
            <td>${r.review}</td>
            <td>${r.selesai}</td>
            <td>${r.pctOnTime}</td>
            <td style="${r.telat ? 'color:#b91c1c;font-weight:700;' : ''}">${r.telat}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>

    <div class="lap-section-aktif">
      <div class="section-title">Detail Tugas Aktif (${aktif.length})</div>
      <div class="report-table-wrap">
        <table class="report-table">
          <thead><tr><th style="width:34px;">No</th><th>Proyek</th><th>Tugas</th><th>PIC</th><th>Status</th><th>Timeline</th><th>Catatan / Kendala</th></tr></thead>
          <tbody>
            ${aktif.length ? aktif.map((x, idx) => {
              const pObj = getPicInfo(x.t.pic);
              const tl = (x.t.mulai || x.t.deadline) ? `${x.t.mulai ? formatTglPendek(x.t.mulai) : '?'} - ${x.t.deadline ? formatTglPendek(x.t.deadline) : '?'}` : '-';
              return `<tr>
                <td>${idx + 1}</td>
                <td>${esc(x.proyek)}</td>
                <td>${esc(x.t.teks)}</td>
                <td>${pObj ? esc(pObj.nama) : '-'}</td>
                <td>${STATUS_BADGE[x.t.status] || x.t.status}</td>
                <td>${tl}</td>
                <td>${esc(x.t.catatan || '-')}</td>
              </tr>`;
            }).join('') : '<tr><td colspan="7" class="empty">Tidak ada tugas aktif.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <div class="lap-section-selesai">
      <div class="section-title">Tugas Selesai Pada Periode Ini (${selesai.length})</div>
      <div class="report-table-wrap">
        <table class="report-table">
          <thead><tr><th style="width:34px;">No</th><th>Tanggal Selesai</th><th>Proyek</th><th>Tugas</th><th>PIC</th><th>Deadline</th></tr></thead>
          <tbody>
            ${selesai.length ? selesai.map((s, idx) => {
              const extraCls = idx >= 10 ? ` class="lap-selesai-extra${laporanSelesaiShowAll ? '' : ' is-hidden-row'}"` : '';
              return `<tr${extraCls}>
                <td>${idx + 1}</td>
                <td>${formatTglPendek(s.tanggal)}</td>
                <td>${esc(s.proyek || '-')}</td>
                <td>${esc(s.teks)}</td>
                <td>${esc(s.picNama || getPicInfo(s.pic)?.nama || '-')}</td>
                <td>${s.deadline ? formatTglPendek(s.deadline) : '-'}</td>
              </tr>`;
            }).join('') : '<tr><td colspan="6" class="empty">Belum ada tugas selesai pada periode ini.</td></tr>'}
          </tbody>
        </table>
      </div>
      ${selesai.length > 10 ? `
        <div class="show-more-wrap no-print">
          <button type="button" class="ghost small" onclick="toggleLaporanSelesaiShowAll()">
            ${laporanSelesaiShowAll ? 'Sembunyikan lainnya (tampilkan 10)' : `Tampilkan semua (${selesai.length - 10} lainnya)`}
          </button>
        </div>
      ` : ''}
    </div>
  `;
}

function buildLaporanWAText() {
  const { dari, sampai, aktif, selesai, terlambat, blockedOrReview, pctTepat } = getLaporanData();
  const labelPeriode = (dari || sampai)
    ? `${dari ? formatTglPendek(dari) : '...'} - ${sampai ? formatTglPendek(sampai) : '...'}`
    : 'Semua Waktu';
  const today = todayStr();

  let text = `*LAPORAN PROGRES TIM IT*\n`;
  text += `Periode : ${labelPeriode}\n`;
  text += `Update  : ${formatTanggal(today)}\n`;
  text += `--------------------------------\n\n`;

  text += `*1. RINGKASAN KINERJA*\n`;
  text += `- Tugas Aktif        : ${aktif.length}\n`;
  text += `- Selesai (Periode)  : ${selesai.length} (Tepat waktu: ${pctTepat}%)\n`;
  text += `- Terlambat          : ${terlambat.length}\n`;
  text += `- Review SPV/Blocked : ${blockedOrReview.length}\n\n`;

  text += `*2. RINGKASAN PER ANGGOTA TIM*\n`;
  db.tim.forEach(m => {
    const mAktif = aktif.filter(x => x.t.pic === m.id).length;
    const mSelesai = selesai.filter(s => s.pic === m.id).length;
    const mTelat = terlambat.filter(x => x.t.pic === m.id).length;
    text += `- ${m.nama} : ${mAktif} aktif | ${mSelesai} selesai | ${mTelat} terlambat\n`;
  });
  text += `\n`;

  if (aktif.length) {
    text += `*3. PROGRES TUGAS AKTIF*\n`;
    const perProyek = {};
    aktif.forEach(x => {
      if (!perProyek[x.proyek]) perProyek[x.proyek] = [];
      perProyek[x.proyek].push(x.t);
    });
    Object.keys(perProyek).forEach(pNama => {
      text += `\n*${pNama}* (${perProyek[pNama].length} tugas)\n`;
      perProyek[pNama].forEach((t, i) => {
        const pic = getPicInfo(t.pic)?.nama || 'Belum ditugaskan';
        const st = STATUS_LIST.find(s => s.key === t.status)?.label || t.status;
        const prioLabel = PRIORITY_LIST.find(p => p.key === (t.prioritas || 'biasa'))?.label || 'Biasa';
        const targetTxt = formatTargetText(t);
        const tl = (t.mulai || t.deadline)
          ? ` | Jadwal: ${t.mulai ? formatTglPendek(t.mulai) : '?'} - ${t.deadline ? formatTglPendek(t.deadline) : '?'}`
          : '';
        const telatTag = (t.deadline && t.status !== 'main' && diffDays(today, t.deadline) < 0)
          ? ' [TERLAMBAT]'
          : '';
        text += `${i + 1}. ${t.teks}${telatTag}\n`;
        text += `   PIC: ${pic} | Status: ${st} | Prioritas: ${prioLabel}${tl}\n`;
        if (targetTxt) text += `   Target Selesai: ${targetTxt}\n`;
        if (t.detail) text += `   Detail: ${t.detail.replace(/\n+/g, '; ')}\n`;
        if (t.catatan) text += `   Catatan: ${t.catatan}\n`;
      });
    });
    text += `\n`;
  }

  if (selesai.length) {
    text += `*4. TUGAS SELESAI (${selesai.length})*\n`;
    selesai.slice(0, 30).forEach((s, i) => {
      const pic = s.picNama || getPicInfo(s.pic)?.nama || '-';
      text += `${i + 1}. [${s.proyek}] ${s.teks} (${pic}, ${formatTglPendek(s.tanggal)})\n`;
    });
    if (selesai.length > 30) text += `...dan ${selesai.length - 30} tugas lainnya.\n`;
  }

  return text;
}

function salinLaporanWA() {
  bukaTemplateWA('laporan');
}



// ============================================================
// TAB 5B: LAPORAN HARIAN (RICH TEXT EDITOR -> WA & PDF, PER HARI)
// ============================================================
let lhSaveTimer = null;
let lhSelectedDate = todayStr();

function ensureLaporanHarianStore() {
  if (!db.laporanHarian || typeof db.laporanHarian !== 'object') {
    db.laporanHarian = { arsip: {} };
  }
  if (!db.laporanHarian.arsip || typeof db.laporanHarian.arsip !== 'object' || Array.isArray(db.laporanHarian.arsip)) {
    db.laporanHarian.arsip = {};
  }
  return db.laporanHarian.arsip;
}

function getLaporanTextLength(html) {
  if (!html) return 0;
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  return (tmp.innerText || tmp.textContent || '').trim().length;
}

function renderLaporanHarianHistory() {
  const wrap = document.getElementById('lh-history');
  if (!wrap) return;
  const arsip = ensureLaporanHarianStore();
  const dates = Object.keys(arsip)
    .filter(tgl => {
      const item = arsip[tgl];
      return item && (getLaporanTextLength(item.isiHtml) > 0 || (item.judul && item.judul.trim() !== `Laporan Harian IT — ${formatTanggal(tgl)}`));
    })
    .sort((a, b) => b.localeCompare(a));

  const countText = dates.length ? `${dates.length} hari tersimpan` : 'Belum ada riwayat tersimpan';
  let html = `<div class="lh-history-head"><span>Riwayat Laporan Harian</span><span class="lh-history-count">${countText}</span></div>`;

  if (!dates.length) {
    html += `<div style="font-size:12px;color:var(--t3);">Mulai tulis laporan untuk tanggal yang dipilih — laporan akan tersimpan otomatis per hari.</div>`;
  } else {
    html += `<div class="lh-history-list">` + dates.map(tgl => {
      const active = tgl === lhSelectedDate ? ' active' : '';
      const label = tgl === todayStr() ? `Hari Ini (${formatTanggal(tgl)})` : formatTanggal(tgl);
      return `<div class="lh-history-item${active}" onclick="pilihTanggalLaporanHarian('${esc(tgl)}')" title="Buka laporan ${esc(tgl)}">
        <span>${esc(label)}</span>
        <button type="button" class="lh-history-del" onclick="hapusLaporanHarian('${esc(tgl)}', event)" title="Hapus laporan tanggal ini">&times;</button>
      </div>`;
    }).join('') + `</div>`;
  }
  wrap.innerHTML = html;
}

function renderLaporanHarian(options) {
  const opts = options || {};
  const tglEl = document.getElementById('lh-tanggal');
  const judulEl = document.getElementById('lh-judul');
  const editorEl = document.getElementById('lh-editor');
  if (!judulEl || !editorEl) return;

  if (!lhSelectedDate || !/^\d{4}-\d{2}-\d{2}$/.test(lhSelectedDate)) {
    lhSelectedDate = todayStr();
  }
  if (tglEl && tglEl.value !== lhSelectedDate) {
    tglEl.value = lhSelectedDate;
  }

  const arsip = ensureLaporanHarianStore();
  const entry = arsip[lhSelectedDate] || { judul: '', isiHtml: '' };

  const remoteLhChanged = !!(opts.fromRemote && (!Array.isArray(opts.changedSections) || opts.changedSections.includes('laporanHarian')));
  if (opts.forceLoad || (document.activeElement !== judulEl && (!opts.fromRemote || remoteLhChanged))) {
    judulEl.value = entry.judul || `Laporan Harian IT — ${formatTanggal(lhSelectedDate)}`;
  }
  if (opts.forceLoad || (document.activeElement !== editorEl && (!opts.fromRemote || remoteLhChanged))) {
    editorEl.innerHTML = entry.isiHtml || '';
  }

  renderLaporanHarianHistory();
}

function onLaporanHarianTanggalChange(tgl) {
  lhSelectedDate = (tgl && /^\d{4}-\d{2}-\d{2}$/.test(tgl)) ? tgl : todayStr();
  renderLaporanHarian({ forceLoad: true });
}

function pilihTanggalLaporanHarian(tgl) {
  lhSelectedDate = tgl || todayStr();
  renderLaporanHarian({ forceLoad: true });
}

function hapusLaporanHarian(tgl, ev) {
  if (ev) ev.stopPropagation();
  if (!confirm(`Hapus laporan harian tanggal ${formatTanggal(tgl)}?`)) return;
  const arsip = ensureLaporanHarianStore();
  delete arsip[tgl];
  autoSave();
  renderLaporanHarian({ forceLoad: true });
}

function onLaporanHarianInput() {
  const judulEl = document.getElementById('lh-judul');
  const editorEl = document.getElementById('lh-editor');
  const arsip = ensureLaporanHarianStore();
  const judul = judulEl ? judulEl.value : '';
  const isiHtml = editorEl ? editorEl.innerHTML : '';

  if (getLaporanTextLength(isiHtml) > 0 || (judul.trim() && judul.trim() !== `Laporan Harian IT — ${formatTanggal(lhSelectedDate)}`)) {
    arsip[lhSelectedDate] = {
      judul,
      isiHtml,
      updatedAt: new Date().toISOString()
    };
  } else {
    delete arsip[lhSelectedDate];
  }

  clearTimeout(lhSaveTimer);
  lhSaveTimer = setTimeout(() => {
    autoSave();
    renderLaporanHarianHistory();
  }, 400);
}

function lhExec(cmd, val) {
  const editorEl = document.getElementById('lh-editor');
  if (editorEl) editorEl.focus();
  try {
    document.execCommand(cmd, false, val || null);
  } catch (e) {}
  onLaporanHarianInput();
}

function lhFormatHeading() {
  const editorEl = document.getElementById('lh-editor');
  if (editorEl) editorEl.focus();
  try {
    document.execCommand('formatBlock', false, 'h3');
  } catch (e) {}
  onLaporanHarianInput();
}

function lhMakeSubBullet() {
  const editorEl = document.getElementById('lh-editor');
  if (editorEl) editorEl.focus();
  try {
    document.execCommand('indent', false, null);
    const sel = window.getSelection();
    if (sel && sel.rangeCount) {
      let node = sel.getRangeAt(0).startContainer;
      while (node && node !== editorEl) {
        if (node.nodeType === 1 && node.tagName.toLowerCase() === 'ol') {
          const parentLi = node.parentElement;
          if (parentLi && parentLi.tagName && parentLi.tagName.toLowerCase() === 'li') {
            document.execCommand('insertUnorderedList', false, null);
          }
          break;
        }
        node = node.parentNode;
      }
    }
  } catch (e) {}
  onLaporanHarianInput();
}

function lhKeyDown(e) {
  if (e.key === 'Tab') {
    e.preventDefault();
    if (e.shiftKey) {
      lhExec('outdent');
    } else {
      lhMakeSubBullet();
    }
  }
}

function isiTemplateLaporanHarian() {
  const editorEl = document.getElementById('lh-editor');
  const judulEl = document.getElementById('lh-judul');
  if (!editorEl) return;
  const tgl = lhSelectedDate || todayStr();
  if (editorEl.innerText.trim() && !confirm(`Isi otomatis template laporan untuk ${formatTanggal(tgl)} dari data tugas?`)) return;
  if (judulEl) judulEl.value = `Laporan Harian IT — ${formatTanggal(tgl)}`;

  const selesaiHari = db.selesai.filter(s => s.tanggal === tgl);
  const selesaiLis = selesaiHari.length
    ? selesaiHari.map(s => {
        const pic = s.picNama || getPicInfo(s.pic)?.nama || '';
        return `<li>[${esc(s.proyek || 'Umum')}] ${esc(s.teks)}${pic ? ` (${esc(pic)})` : ''}</li>`;
      }).join('')
    : '<li></li>';

  const progresList = [];
  const kendalaList = [];
  db.proyek.forEach(p => {
    p.tugas.forEach(t => {
      const pic = getPicInfo(t.pic)?.nama || '';
      const stLabel = STATUS_LIST.find(s => s.key === t.status)?.label || t.status;
      if (t.status === 'blocked') {
        kendalaList.push(`<li>[${esc(p.nama)}] ${esc(t.teks)}${t.catatan ? `: ${esc(t.catatan)}` : ''}${pic ? ` (${esc(pic)})` : ''}</li>`);
      } else if (t.status === 'progress' || t.status === 'lokal' || t.status === 'staging' || t.status === 'review') {
        progresList.push(`<li>[${esc(p.nama)}] ${esc(t.teks)} — ${esc(stLabel)}${pic ? ` (${esc(pic)})` : ''}</li>`);
      }
    });
  });

  const progresLis = progresList.length ? progresList.join('') : '<li></li>';
  const kendalaLis = kendalaList.length ? kendalaList.join('') : '<li>Tidak ada kendala</li>';

  editorEl.innerHTML =
    `<h3>A. Pekerjaan Selesai (${formatTglPendek(tgl)})</h3>` +
    `<ol>${selesaiLis}</ol>` +
    `<h3>B. Sedang Dikerjakan / Review</h3>` +
    `<ol>${progresLis}</ol>` +
    `<h3>C. Kendala / Catatan</h3>` +
    `<ul>${kendalaLis}</ul>`;
  onLaporanHarianInput();
  editorEl.focus();
}

function nodeToWaText(node, listCtx) {
  if (!node) return '';
  if (node.nodeType === 3) {
    return node.nodeValue.replace(/\u00a0/g, ' ');
  }
  if (node.nodeType !== 1) return '';

  const tag = node.tagName.toLowerCase();
  if (tag === 'br') return '\n';
  if (tag === 'hr') return '\n---\n';

  if (tag === 'ol' || tag === 'ul') {
    const ordered = tag === 'ol';
    const depth = listCtx ? listCtx.depth + 1 : 0;
    const indent = '   '.repeat(depth);
    let idx = 1;
    let out = '\n';
    Array.from(node.children).forEach(ch => {
      if (ch.tagName && ch.tagName.toLowerCase() === 'li') {
        const prefix = ordered ? `${idx++}. ` : '- ';
        const inner = Array.from(ch.childNodes).map(c => nodeToWaText(c, { depth })).join('').trim();
        out += `${indent}${prefix}${inner}\n`;
      }
    });
    return out;
  }

  let inner = Array.from(node.childNodes).map(c => nodeToWaText(c, listCtx)).join('');
  const hasNestedList = !!(node.querySelector && node.querySelector('ol, ul'));
  if (tag === 'b' || tag === 'strong') {
    const t = inner.trim();
    if (hasNestedList || inner.includes('\n')) return inner;
    return t ? `*${t}*` : '';
  }
  if (tag === 'i' || tag === 'em') {
    const t = inner.trim();
    if (hasNestedList || inner.includes('\n')) return inner;
    return t ? `_${t}_` : '';
  }
  if (tag === 's' || tag === 'strike' || tag === 'del') {
    const t = inner.trim();
    if (hasNestedList || inner.includes('\n')) return inner;
    return t ? `~${t}~` : '';
  }
  if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
    const t = inner.trim();
    if (!t) return '';
    if (hasNestedList || inner.includes('\n')) return `\n${t}\n`;
    return `\n*${t}*\n`;
  }
  if (tag === 'p' || tag === 'div') {
    const t = inner.replace(/\n{3,}/g, '\n\n').trim();
    return t ? `${t}\n` : '\n';
  }
  return inner;
}

function salinLaporanHarianWA() {
  const judul = (document.getElementById('lh-judul')?.value || '').trim();
  const editorEl = document.getElementById('lh-editor');
  if (!editorEl || !editorEl.innerText.trim()) {
    return alert('Isi laporan harian masih kosong.');
  }
  let body = Array.from(editorEl.childNodes).map(n => nodeToWaText(n, null)).join('');
  body = body.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const full = judul ? `*${judul}*\n\n${body}` : body;
  copyToClipboard(full);
}

function cetakLaporanHarian() {
  const tgl = lhSelectedDate || todayStr();
  const judul = (document.getElementById('lh-judul')?.value || '').trim() || `Laporan Harian IT — ${formatTanggal(tgl)}`;
  const titleEl = document.getElementById('lh-print-title');
  const metaEl = document.getElementById('lh-print-meta');
  if (titleEl) titleEl.textContent = judul;
  if (metaEl) metaEl.textContent = `Tanggal Laporan: ${formatTanggal(tgl)} • Dicetak: ${formatTanggal(todayStr())}`;
  window.print();
}
