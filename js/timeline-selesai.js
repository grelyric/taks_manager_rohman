// ============================================================
// TAB 4: TIMELINE (GANTT)
// ============================================================
let timelineOffsetDays = -2;

function geserTimeline(delta) {
  timelineOffsetDays += delta;
  renderTimeline();
}

function resetTimelineOffset() {
  timelineOffsetDays = -2;
  renderTimeline();
}

function addDaysIso(baseIso, delta) {
  const d = new Date(baseIso + 'T00:00:00');
  d.setDate(d.getDate() + delta);
  return d.toISOString().slice(0, 10);
}

function renderTimeline() {
  const box = document.getElementById('timeline-content');
  if (!box) return;
  const fPic = document.getElementById('tl-filter-pic')?.value || '';
  const fProyek = document.getElementById('tl-filter-proyek')?.value || '';
  const numDays = parseInt(document.getElementById('tl-days')?.value || '14', 10);
  const today = todayStr();

  const dates = [];
  for (let i = 0; i < numDays; i++) {
    dates.push(addDaysIso(today, timelineOffsetDays + i));
  }

  const allItems = [];
  db.proyek.forEach(p => {
    if (fProyek && p.id !== fProyek) return;
    p.tugas.forEach(t => {
      if (fPic && t.pic !== fPic) return;
      allItems.push({ refId: `proyek|${p.id}|${t.id}`, source: p.nama, t });
    });
  });
  if (!fProyek) {
    db.catatan.forEach(c => {
      if (fPic && c.pic !== fPic) return;
      allItems.push({ refId: `catatan|${c.id}`, source: 'Catatan', t: c });
    });
  }

  const scheduled = allItems.filter(x => x.t.mulai || x.t.deadline);
  const unscheduled = allItems.filter(x => !x.t.mulai && !x.t.deadline);

  let html = '';
  if (!scheduled.length) {
    html += '<div class="empty">Belum ada tugas yang memiliki tanggal Mulai atau Deadline pada filter ini.</div>';
  } else {
    const headerCols = dates.map(d => {
      const dt = new Date(d + 'T00:00:00');
      const hari = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'][dt.getDay()];
      return `<th class="${d===today?'today-col':''}">${hari}<br>${dt.getDate()}/${dt.getMonth()+1}</th>`;
    }).join('');

    const rowsHtml = scheduled.map(({ source, t }) => {
      const start = t.mulai || t.deadline;
      const end = t.deadline || t.mulai;
      const s = start <= end ? start : end;
      const e = start <= end ? end : start;
      const picObj = getPicInfo(t.pic);
      const barColor = picObj ? picObj.warna : '#7c9eff';
      const isOverdue = t.deadline && t.status !== 'main' && diffDays(today, t.deadline) < 0;

      const cells = dates.map(d => {
        const inRange = d >= s && d <= e;
        return `<td class="tl-bar-cell ${d===today?'today-col':''}">
          ${inRange ? `<div class="tl-bar ${isOverdue?'overdue':''}" style="background:${esc(barColor)}" title="${esc(t.teks)} (${s} s/d ${e})"></div>` : ''}
        </td>`;
      }).join('');

      const targetTxt = formatTargetText(t);
      return `<tr>
        <td class="tl-task-col">
          <div style="font-weight:600;color:var(--t1);">${esc(t.teks)}</div>
          <div style="font-size:11px;color:var(--t3);margin-top:2px;">
            ${esc(source)} ${picObj ? `• ${esc(picObj.nama)}` : ''} • ${s} → ${e}${targetTxt ? ` • Target: ${esc(targetTxt)}` : ''}
          </div>
        </td>
        ${cells}
      </tr>`;
    }).join('');

    html += `<div class="timeline-wrap">
      <table class="timeline-table">
        <thead><tr><th class="tl-task-col">Tugas / Proyek</th>${headerCols}</tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>`;
  }

  html += `<div class="section-title">Tugas Belum Dijadwalkan (${unscheduled.length})</div>`;
  if (!unscheduled.length) {
    html += '<div class="empty">Semua tugas aktif sudah terjadwal.</div>';
  } else {
    html += `<div class="report-table-wrap"><table class="report-table">
      <thead><tr><th>Sumber</th><th>Tugas</th><th>PIC</th><th>Set Mulai</th><th>Set Deadline</th><th>Target Lama</th><th>Target Jam</th></tr></thead>
      <tbody>${unscheduled.map(({ refId, source, t }) => `
        <tr>
          <td>${esc(source)}</td>
          <td>${esc(t.teks)}</td>
          <td><select class="pic-select" onchange="setTaskPic('${refId}', this.value)">${opsiPic(t.pic)}</select></td>
          <td><input type="date" style="width:130px;margin:0;padding:4px 7px;font-size:12px;" value="${esc(t.mulai || '')}" onchange="setTaskMulai('${refId}', this.value)"></td>
          <td><input type="date" style="width:130px;margin:0;padding:4px 7px;font-size:12px;" value="${esc(t.deadline || '')}" onchange="setTaskDeadline('${refId}', this.value)"></td>
          <td>
            <div style="display:flex;gap:4px;align-items:center;">
              <input type="number" min="1" placeholder="-" style="width:54px;margin:0;padding:4px 6px;font-size:12px;" value="${esc(t.targetDurasi || '')}" onchange="setTaskTargetDurasi('${refId}', this.value)">
              <select style="width:68px;margin:0;padding:4px 4px;font-size:12px;" onchange="setTaskTargetSatuan('${refId}', this.value)">
                <option value="menit" ${t.targetSatuan!=='jam'?'selected':''}>Menit</option>
                <option value="jam" ${t.targetSatuan==='jam'?'selected':''}>Jam</option>
              </select>
            </div>
          </td>
          <td><input type="time" style="width:100px;margin:0;padding:4px 7px;font-size:12px;" value="${esc(t.targetJam || '')}" onchange="setTaskTargetJam('${refId}', this.value)"></td>
        </tr>
      `).join('')}</tbody>
    </table></div>`;
  }

  box.innerHTML = html;
}


// ============================================================
// TAB 6: SELESAI
// ============================================================
let selesaiShowAll = false;

function toggleSelesaiShowAll() {
  selesaiShowAll = !selesaiShowAll;
  renderSelesai();
}

async function hapusSelesai(id) {
  if (cekKunci()) return;
  if (!confirm('Hapus riwayat ini?')) return;
  const target = db.selesai.find(x => x.id === id);
  if (target && Array.isArray(target.lampiran) && typeof deleteMediaLocal === 'function') {
    for (const att of target.lampiran) {
      await deleteMediaLocal(att.id);
      if (typeof deleteMediaCloud === 'function') await deleteMediaCloud(att.id);
    }
  }
  db.selesai = db.selesai.filter(x => x.id !== id);
  renderAll();
}

function getSelesaiPicName(s) {
  return s.picNama || getPicInfo(s.pic)?.nama || 'Tanpa PIC';
}

function getSelesaiFiltered(picOverride) {
  const q = searchSelesai;
  const dari = document.getElementById('selesai-dari')?.value || '';
  const sampai = document.getElementById('selesai-sampai')?.value || '';
  const fPic = picOverride !== undefined ? picOverride : (document.getElementById('selesai-filter-pic')?.value || '');
  return db.selesai.filter(s => {
    if (dari && s.tanggal < dari) return false;
    if (sampai && s.tanggal > sampai) return false;
    if (fPic) {
      const pName = getSelesaiPicName(s);
      if (fPic === '__none') {
        if (pName !== 'Tanpa PIC') return false;
      } else if (pName !== fPic) {
        return false;
      }
    }
    if (!q) return true;
    return [s.teks, s.proyek, s.picNama, s.detail, s.catatan].some(v => (v || '').toLowerCase().includes(q));
  });
}

function resetFilterSelesai() {
  const p = document.getElementById('selesai-filter-pic');
  const d = document.getElementById('selesai-dari');
  const sp = document.getElementById('selesai-sampai');
  if (p) p.value = '';
  if (d) d.value = '';
  if (sp) sp.value = '';
  renderSelesai();
}

function cetakSelesai(picName) {
  const sel = document.getElementById('selesai-filter-pic');
  const prev = sel ? sel.value : '';
  const prevShowAll = selesaiShowAll;
  selesaiShowAll = true;
  if (picName !== undefined && sel) {
    sel.value = picName === 'Tanpa PIC' ? '__none' : picName;
  }
  renderSelesai();
  let restored = false;
  const restore = () => {
    if (restored) return;
    restored = true;
    selesaiShowAll = prevShowAll;
    if (picName !== undefined && sel) {
      sel.value = prev;
    }
    renderSelesai();
  };
  window.addEventListener('afterprint', restore, { once: true });
  window.print();
  setTimeout(restore, 1200);
}

function renderSelesai() {
  const box = document.getElementById('list-selesai');
  if (!db.selesai.length) {
    box.innerHTML = '<div class="empty">Belum ada tugas selesai.</div>';
    return;
  }

  const selesaiTampil = getSelesaiFiltered();
  if (!selesaiTampil.length) {
    box.innerHTML = '<div class="empty">Tidak ada tugas selesai yang cocok dengan filter atau pencarian.</div>';
    return;
  }

  const q = searchSelesai;
  const groupBy = document.getElementById('selesai-group-by')?.value || 'tanggal';
  const grup = {};
  selesaiTampil.forEach(s => {
    const key = groupBy === 'pic' ? getSelesaiPicName(s) : s.tanggal;
    if (!grup[key]) grup[key] = [];
    grup[key].push(s);
  });

  const keysSorted = groupBy === 'pic'
    ? Object.keys(grup).sort()
    : Object.keys(grup).sort().reverse();

  const grupTampil = {};
  const keysTampil = [];
  if (!selesaiShowAll && selesaiTampil.length > 10) {
    let sisa = 10;
    for (const key of keysSorted) {
      if (sisa <= 0) break;
      const sliceItems = grup[key].slice(0, sisa);
      if (sliceItems.length) {
        grupTampil[key] = sliceItems;
        keysTampil.push(key);
        sisa -= sliceItems.length;
      }
    }
  } else {
    keysSorted.forEach(key => {
      grupTampil[key] = grup[key];
      keysTampil.push(key);
    });
  }

  const dari = document.getElementById('selesai-dari')?.value || '';
  const sampai = document.getElementById('selesai-sampai')?.value || '';
  const fPicVal = document.getElementById('selesai-filter-pic')?.value || '';
  const labelPeriode = (dari || sampai)
    ? `${dari ? formatTglPendek(dari) : '...'} - ${sampai ? formatTglPendek(sampai) : '...'}`
    : 'Semua Waktu';
  const labelPic = fPicVal ? (fPicVal === '__none' ? 'Tanpa PIC' : fPicVal) : 'Semua PIC';

  const headerHtml = `<div class="print-header">
    <div class="print-title">REKAP TUGAS SELESAI TIM IT</div>
    <div class="print-meta">Periode: <b>${labelPeriode}</b> | PIC: <b>${esc(labelPic)}</b> | Total: <b>${selesaiTampil.length} tugas</b> | Dicetak: <b>${formatTanggal(todayStr())}</b></div>
  </div>`;

  const toggleBtnHtml = selesaiTampil.length > 10
    ? `<div class="show-more-wrap no-print">
        <button type="button" class="ghost small" onclick="toggleSelesaiShowAll()">
          ${selesaiShowAll ? 'Sembunyikan lainnya (tampilkan 10)' : `Tampilkan semua (${selesaiTampil.length - 10} lainnya)`}
        </button>
      </div>`
    : '';

  box.innerHTML = headerHtml + keysTampil.map(key => {
    const items = grupTampil[key];
    const totalGroupCount = grup[key].length;
    const countLabel = items.length < totalGroupCount ? `${items.length}/${totalGroupCount} selesai` : `${totalGroupCount} selesai`;
    const titleText = groupBy === 'pic' ? `PIC: ${esc(key)}` : formatTanggal(key);
    const picActionBtns = groupBy === 'pic'
      ? `<button class="success small no-print" onclick="bukaTemplateWA('selesai_pic', '${esc(key)}')">Kirim WA</button>
         <button class="primary small no-print" onclick="cetakSelesai('${esc(key)}')">Cetak / PDF</button>`
      : '';
    return `
      <div class="group">
        <div class="group-head">
          <span class="title">${titleText}</span>
          <span class="count-badge">${countLabel}</span>
          ${picActionBtns}
        </div>
        <div class="group-body">
          ${items.map(s => {
            const picName = s.picNama || getPicInfo(s.pic)?.nama || '';
            const onTimeBadge = s.deadline
              ? (s.tanggal <= s.deadline ? '<span class="badge green">Tepat Waktu</span>' : '<span class="badge red">Lewat Deadline</span>')
              : '';
            return `
            <div class="task done">
              <div class="num">-</div>
              <div class="text">
                <div class="title-line">
                  ${highlight(s.teks, q)} ${STATUS_BADGE[s.status] || ''}
                  ${picName ? `<span class="pic-badge">${esc(picName)}</span>` : ''}
                  ${onTimeBadge}
                </div>
                <div class="meta">${highlight(s.proyek || '', q)} ${groupBy === 'pic' ? `• Selesai: ${formatTglPendek(s.tanggal)}` : ''}</div>
                ${s.detail ? `<div class="meta">Detail: ${highlight(s.detail, q)}</div>` : ''}
                ${s.catatan ? `<div class="meta">Catatan: ${esc(s.catatan)}</div>` : ''}
                ${s.infoGrup ? '<div class="meta">Sudah info di grup</div>' : ''}
                ${typeof renderTaskAttachmentsStrip === 'function' ? renderTaskAttachmentsStrip(s, '', false, false) : ''}
              </div>
              <div class="actions">
                <button class="danger small" onclick="hapusSelesai('${s.id}')">Hapus</button>
              </div>
            </div>
          `;
          }).join('')}
        </div>
      </div>
    `;
  }).join('') + toggleBtnHtml;
  if (typeof hydrateTaskThumbnails === 'function') {
    hydrateTaskThumbnails(box);
  }
}
