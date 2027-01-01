// ============================================================
// SALIN KE WHATSAPP
// ============================================================
function salinKeWhatsApp() {
  if (!db.proyek.length) {
    alert('Belum ada proyek untuk disalin.');
    return;
  }
  bukaTemplateWA('utama');
}

function copyToClipboard(text) {
  // Coba pakai Clipboard API modern
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      tampilNotifSalin();
    }).catch(err => {
      // Fallback kalau gagal (mis. tidak HTTPS)
      fallbackCopy(text);
    });
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  // Cara lama: pakai textarea sementara
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    tampilNotifSalin();
  } catch (err) {
    // Kalau masih gagal, tampilkan prompt supaya user copy manual
    prompt('Tekan Ctrl+C untuk copy:', text);
  }
  document.body.removeChild(ta);
}

function tampilNotifSalin() {
  const flash = document.getElementById('saved-flash');
  const original = flash.textContent;
  flash.textContent = 'Berhasil disalin ke clipboard!';
  flash.classList.add('show');
  setTimeout(() => {
    flash.classList.remove('show');
    setTimeout(() => { flash.textContent = original; }, 300);
  }, 1500);
}

// ============================================================
// TEMPLATE WHATSAPP (PER TUGAS / PER PROYEK / PER CATATAN)
// ============================================================
let waContext = null;

function isPlanWaContext() {
  return !!(waContext && waContext.tipe === 'semua_catatan' && typeof catatanSubTab !== 'undefined' && catatanSubTab === 'plan');
}

function renderWaPlanControls() {
  const picSel = document.getElementById('wa-plan-pic');
  if (picSel) {
    const cur = picSel.value;
    picSel.innerHTML = '<option value="">Semua PIC</option><option value="__none">Belum Ditugaskan</option>' +
      db.tim.map(m => `<option value="${m.id}">${esc(m.nama)}</option>`).join('');
    picSel.value = cur;
  }
}

function bukaTemplateWA(tipe, id1, id2) {
  waContext = { tipe, id1, id2 };
  const isPlanWa = isPlanWaContext();
  const titleMap = {
    utama: 'Template WA — Daftar Tugas Utama',
    tugas: 'Template WA — Per Tugas',
    proyek: 'Template WA — Per Proyek',
    catatan: 'Template WA — Per Catatan',
    semua_catatan: isPlanWa ? 'Template WA — Plan / Next Task' : 'Template WA — Semua Catatan',
    timeline: 'Template WA — Timeline & Jadwal',
    laporan: 'Template WA — Laporan Atasan',
    selesai_pic: 'Template WA — Tugas Selesai',
    team_selesai: 'Template WA — Laporan Tugas Selesai Saya'
  };
  document.getElementById('wa-modal-title').textContent = titleMap[tipe] || 'Template Pesan WhatsApp';
  const isUtama = tipe === 'utama';
  const hideGaya = isUtama || tipe === 'laporan' || isPlanWa;
  document.getElementById('wa-gaya-wrap').style.display = hideGaya ? 'none' : 'flex';
  document.getElementById('wa-utama-controls').classList.toggle('hidden', !isUtama);
  document.getElementById('wa-timeline-controls')?.classList.toggle('hidden', tipe !== 'timeline');
  document.getElementById('wa-plan-controls')?.classList.toggle('hidden', !isPlanWa);
  if (isUtama) {
    renderWaUtamaControls();
  } else if (isPlanWa) {
    renderWaPlanControls();
  }
  generateTemplateWA();
  document.getElementById('modal-wa').classList.remove('hidden');
}

function renderWaUtamaControls() {
  const picSel = document.getElementById('wa-utama-pic');
  if (picSel) {
    const cur = picSel.value;
    picSel.innerHTML = '<option value="">Semua PIC</option><option value="__none">Belum Ditugaskan</option>' +
      db.tim.map(m => `<option value="${m.id}">${esc(m.nama)}</option>`).join('');
    picSel.value = cur;
  }
  const mode = document.getElementById('wa-utama-mode')?.value || 'proyek_pic';
  const showStartNums = mode === 'per_pic' || mode === 'gabungan';
  const showPicFilter = showStartNums || mode === 'per_pic_detail' || mode === 'followup';
  document.getElementById('wa-utama-start-wrap').style.display = showStartNums ? 'block' : 'none';
  if (picSel) picSel.style.display = showPicFilter ? '' : 'none';

  const box = document.getElementById('wa-utama-start-nums');
  if (box) {
    box.innerHTML = db.tim.map(m => `
      <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--t2);background:var(--bg-input);border:1px solid var(--line);padding:4px 8px;border-radius:6px;">
        <span>${esc(m.nama)}:</span>
        <input type="number" min="1" value="${m.noAwal || 1}" oninput="setPicNoAwal('${m.id}', this.value)"
          style="width:58px;height:26px;margin:0;padding:0 6px;font-size:12px;text-align:center;">
      </label>
    `).join('');
  }
}

function onWaUtamaModeChange() {
  renderWaUtamaControls();
  generateTemplateWA();
}

function setPicNoAwal(picId, val) {
  const m = db.tim.find(x => x.id === picId);
  if (!m) return;
  const n = parseInt(val, 10);
  m.noAwal = (!isNaN(n) && n >= 1) ? n : 1;
  autoSave();
  generateTemplateWA();
}

function naikkanNoAwalPic() {
  const fPic = document.getElementById('wa-utama-pic')?.value || '';
  const counts = {};
  db.proyek.forEach(p => {
    p.tugas.forEach(t => {
      if (t.pic) counts[t.pic] = (counts[t.pic] || 0) + 1;
    });
  });
  let changed = 0;
  db.tim.forEach(m => {
    if (fPic && m.id !== fPic) return;
    const c = counts[m.id] || 0;
    if (c > 0) {
      m.noAwal = (m.noAwal || 1) + c;
      changed++;
    }
  });
  if (!changed) return alert('Belum ada tugas yang ditugaskan ke PIC terpilih.');
  autoSave();
  renderWaUtamaControls();
  generateTemplateWA();
}

function getWaUtamaProjects() {
  if (typeof getUtamaFilteredProjects === 'function') {
    return getUtamaFilteredProjects();
  }
  return db.proyek.map(p => ({ p, tugasFiltered: p.tugas }));
}

function buildUtamaProyekText(withPicHeaderAndSummary, useStrike) {
  let text = 'Daftar Tugas\n';
  text += 'Update: ' + formatTanggal(todayStr()) + '\n\n';
  let nomorGlobal = 1;
  const picCounts = {};

  getWaUtamaProjects().forEach(({ p, tugasFiltered }) => {
    const picNamesInProject = [];
    tugasFiltered.forEach(t => {
      const picNama = getPicInfo(t.pic)?.nama || 'Belum Ditugaskan';
      if (t.pic && !picNamesInProject.includes(picNama)) picNamesInProject.push(picNama);
      picCounts[picNama] = (picCounts[picNama] || 0) + 1;
    });

    if (withPicHeaderAndSummary && picNamesInProject.length) {
      text += `*_${p.nama}_* (Dikerjakan: ${picNamesInProject.join(', ')})\n`;
    } else {
      text += `*_${p.nama}_*\n`;
    }

    if (!tugasFiltered.length) {
      text += '   (belum ada tugas)\n';
    } else {
      tugasFiltered.forEach((t) => {
        const isMain = t.status === 'main';
        const teksTugas = (useStrike && isMain) ? `~${t.teks}~` : t.teks;
        const picNama = getPicInfo(t.pic)?.nama;
        const picTag = (withPicHeaderAndSummary && picNama) ? ` (${picNama})` : '';
        text += `   ${nomorGlobal}. ${teksTugas}${picTag}\n`;
        nomorGlobal++;
      });
    }
    text += '\n';
  });

  if (withPicHeaderAndSummary) {
    text += '---\n';
    text += '*Rangkuman Pengerjaan:*\n';
    const entries = Object.entries(picCounts);
    if (!entries.length) {
      text += '- Belum ada tugas\n';
    } else {
      entries.forEach(([nama, jumlah]) => {
        text += `- ${nama}: ${jumlah} tugas\n`;
      });
    }
  } else {
    text += '---';
  }
  return text.trim();
}

function buildUtamaPerPicText(picFilter, useStrike) {
  const proyekList = getWaUtamaProjects();
  const groups = [];
  db.tim.forEach(m => {
    if (picFilter && m.id !== picFilter) return;
    const tasks = [];
    proyekList.forEach(({ p, tugasFiltered }) => {
      tugasFiltered.forEach(t => {
        if (t.pic === m.id) tasks.push({ proyek: p.nama, t });
      });
    });
    if (tasks.length) {
      groups.push({
        nama: m.nama,
        role: m.role || 'Staff IT',
        noAwal: m.noAwal || 1,
        tasks
      });
    }
  });

  if (!picFilter || picFilter === '__none') {
    const unassigned = [];
    proyekList.forEach(({ p, tugasFiltered }) => {
      tugasFiltered.forEach(t => {
        if (!t.pic) unassigned.push({ proyek: p.nama, t });
      });
    });
    if (unassigned.length) {
      groups.push({ nama: 'Belum Ditugaskan', role: 'Staff IT', noAwal: 1, tasks: unassigned });
    }
  }

  if (!groups.length) return '(Tidak ada tugas untuk PIC yang dipilih)';

  return groups.map(g => {
    let block = `Laporan Koordinasi Pengerjaan Tugas Oleh ${g.role} (${g.nama})\n`;
    let no = g.noAwal;
    g.tasks.forEach(({ t }) => {
      const teksTugas = (useStrike && t.status === 'main') ? `~${t.teks}~` : t.teks;
      block += `${no}. ${teksTugas}\n`;
      no++;
    });
    return block.trim();
  }).join('\n\n');
}

function tutupModalWA() {
  document.getElementById('modal-wa').classList.add('hidden');
  waContext = null;
}

function getPrioLabel(item) {
  return PRIORITY_LIST.find(p => p.key === ((item && item.prioritas) || 'biasa'))?.label || 'Biasa';
}

function getUnscheduledReason(t) {
  if (!t) return 'Tanggal mulai & deadline belum diisi (kosong)';
  if (t.menunggu) return `Menunggu konfirmasi (${t.menunggu})`;
  if (t.status === 'blocked' && t.catatan) return `Blocked (${t.catatan})`;
  if (t.catatan) return t.catatan;
  if (!t.pic) return 'Belum ada PIC & tanggal belum diisi (kosong)';
  return 'Tanggal mulai & deadline belum diisi (kosong)';
}

function formatItemWAText(item, gaya, proyekNama, nomorPrefix) {
  const pic = getPicInfo(item.pic)?.nama || '';
  const statusLabel = STATUS_LIST.find(s => s.key === item.status)?.label || item.status || 'To-Do';
  const prioLabel = getPrioLabel(item);
  const targetTxt = formatTargetText(item);
  const jadwal = (item.mulai || item.deadline)
    ? `${item.mulai ? formatTglPendek(item.mulai) : '?'} → ${item.deadline ? formatTglPendek(item.deadline) : '?'}`
    : '';

  const targetProy = (item.kategori === 'plan' && item.targetProyekId)
    ? (db.proyek.find(p => p.id === item.targetProyekId)?.nama || '')
    : '';
  const effProyek = proyekNama || targetProy;

  if (gaya === 'ringkas') {
    let line = `${nomorPrefix || '•'} ${item.teks}`;
    const meta = [];
    if (effProyek && !proyekNama) meta.push(`Proyek: ${effProyek}`);
    if (pic) meta.push(`PIC: ${pic}`);
    meta.push(statusLabel);
    meta.push(`Prioritas: ${prioLabel}`);
    if (jadwal) meta.push(`Jadwal: ${jadwal}`);
    if (targetTxt) meta.push(`Target: ${targetTxt}`);
    if (meta.length) line += ` (${meta.join(' | ')})`;
    if (item.detail) line += `\n   Detail: ${item.detail.replace(/\n+/g, '; ')}`;
    if (item.catatan) line += `\n   Catatan: ${item.catatan}`;
    return line;
  }

  let lines = [];
  if (nomorPrefix) lines.push(`${nomorPrefix} *${item.teks}*`);
  else lines.push(`*Tugas:* ${item.teks}`);
  if (effProyek && (!nomorPrefix || !proyekNama)) lines.push(`*Proyek:* ${effProyek}`);
  if (pic) lines.push(`*PIC:* ${pic}`);
  lines.push(`*Status:* ${statusLabel} | *Prioritas:* ${prioLabel}`);
  if (jadwal) lines.push(`*Timeline:* ${jadwal}`);
  if (targetTxt) lines.push(`*Target Selesai:* ${targetTxt}`);
  if (item.detail) lines.push(`*Detail:* ${item.detail.replace(/\n+/g, '; ')}`);
  if (item.catatan) lines.push(`*Catatan/Kendala:* ${item.catatan}`);
  return lines.join('\n');
}

function generateTemplateWA() {
  if (!waContext) return;
  const gaya = document.getElementById('wa-gaya')?.value || 'delegasi';
  const { tipe, id1, id2 } = waContext;
  let text = '';

  if (tipe === 'laporan') {
    text = buildLaporanWAText();
  } else if (tipe === 'utama') {
    const mode = document.getElementById('wa-utama-mode')?.value || 'proyek_pic';
    const picFilter = document.getElementById('wa-utama-pic')?.value || '';
    const useStrike = !!document.getElementById('wa-utama-strike')?.checked;
    if (mode === 'standar') {
      text = buildUtamaProyekText(false, useStrike);
    } else if (mode === 'proyek_pic') {
      text = buildUtamaProyekText(true, useStrike);
    } else if (mode === 'per_pic') {
      text = buildUtamaPerPicText(picFilter, useStrike);
    } else if (mode === 'per_pic_detail') {
      text = buildUtamaPerPicDetailText(picFilter, useStrike);
    } else if (mode === 'followup') {
      text = buildUtamaFollowupText(picFilter);
    } else if (mode === 'gabungan') {
      text = buildUtamaProyekText(false, useStrike) + '\n\n' + buildUtamaPerPicText(picFilter, useStrike);
    }
  } else if (tipe === 'tugas') {
    const p = db.proyek.find(x => x.id === id1);
    const t = p?.tugas.find(x => x.id === id2);
    if (!p || !t) return;
    const pic = getPicInfo(t.pic)?.nama;
    if (gaya === 'delegasi') {
      text += pic ? `Halo *${pic}*, berikut detail tugas:\n\n` : `Halo tim, berikut detail tugas:\n\n`;
      text += formatItemWAText(t, gaya, p.nama);
      text += `\n\nMohon dikabari progres atau jika ada kendala ya. Terima kasih `;
    } else if (gaya === 'atasan') {
      text += `*Update Progres Tugas IT*\nTanggal: ${formatTanggal(todayStr())}\n\n`;
      text += formatItemWAText(t, gaya, p.nama);
    } else {
      text += `*${p.nama}*\n` + formatItemWAText(t, 'ringkas', p.nama, '•');
    }
  } else if (tipe === 'proyek') {
    const p = db.proyek.find(x => x.id === id1);
    if (!p) return;
    const entry = getWaUtamaProjects().find(x => x.p.id === id1);
    const tugasList = entry ? entry.tugasFiltered : [];
    if (gaya === 'delegasi') {
      text += `*Daftar Tugas Proyek: ${p.nama}*\nUpdate: ${formatTanggal(todayStr())}\n\n`;
      text += tugasList.length
        ? tugasList.map((t, i) => formatItemWAText(t, gaya, p.nama, `${i + 1}.`)).join('\n\n')
        : '(Belum ada tugas sesuai filter)';
      text += `\n\nMohon dicek masing-masing PIC dan update progresnya ya. Terima kasih `;
    } else if (gaya === 'atasan') {
      text += `*Laporan Proyek: ${p.nama}*\nTanggal: ${formatTanggal(todayStr())}\nTotal Tugas Aktif: ${tugasList.length}\n\n`;
      text += tugasList.length
        ? tugasList.map((t, i) => formatItemWAText(t, gaya, p.nama, `${i + 1}.`)).join('\n\n')
        : '(Belum ada tugas aktif sesuai filter)';
    } else {
      text += `*${p.nama}*\n`;
      text += tugasList.length
        ? tugasList.map((t, i) => formatItemWAText(t, 'ringkas', p.nama, `${i + 1}.`)).join('\n')
        : '(Belum ada tugas sesuai filter)';
    }
  } else if (tipe === 'catatan') {
    const c = db.catatan.find(x => x.id === id1);
    if (!c) return;
    const pic = getPicInfo(c.pic)?.nama;
    if (gaya === 'delegasi') {
      text += pic ? `Halo *${pic}*, ada catatan tugas baru:\n\n` : `Halo tim, ada catatan tugas baru:\n\n`;
      text += formatItemWAText(c, gaya, 'Catatan Tugas');
      text += `\n\nMohon dibantu cek & tindak lanjut ya. Terima kasih `;
    } else if (gaya === 'atasan') {
      text += `*Info Catatan Tugas IT*\nTanggal: ${formatTanggal(todayStr())}\n\n`;
      text += formatItemWAText(c, gaya, 'Catatan Tugas');
    } else {
      text += formatItemWAText(c, 'ringkas', '', '•');
    }
  } else if (tipe === 'semua_catatan') {
    if (isPlanWaContext()) {
      text = buildPlanWAText();
    } else {
      const list = getCatatanFiltered();
      const labelTab = catatanSubTab === 'spv' ? 'Catatan SPV' : 'Catatan Umum';
      const emptyLabel = '(Belum ada catatan)';
      if (gaya === 'delegasi') {
        text += `*Daftar ${labelTab}*\nUpdate: ${formatTanggal(todayStr())}\n\n`;
        text += list.length
          ? list.map((c, i) => formatItemWAText(c, gaya, '', `${i + 1}.`)).join('\n\n')
          : emptyLabel;
      } else if (gaya === 'atasan') {
        text += `*Rekap ${labelTab}*\nTanggal: ${formatTanggal(todayStr())}\nTotal: ${list.length}\n\n`;
        text += list.length
          ? list.map((c, i) => formatItemWAText(c, gaya, '', `${i + 1}.`)).join('\n\n')
          : emptyLabel;
      } else {
        text += `*Daftar ${labelTab}*\n`;
        text += list.length
          ? list.map((c, i) => formatItemWAText(c, 'ringkas', '', `${i + 1}.`)).join('\n')
          : emptyLabel;
      }
    }
  } else if (tipe === 'timeline') {
    const fPic = document.getElementById('tl-filter-pic')?.value || '';
    const fProyek = document.getElementById('tl-filter-proyek')?.value || '';
    const incTarget = !!document.getElementById('wa-tl-include-target')?.checked;
    const incPrio = !!document.getElementById('wa-tl-include-prio')?.checked;
    const incProyek = !!document.getElementById('wa-tl-include-proyek')?.checked;
    const incCatatan = !!document.getElementById('wa-tl-include-catatan')?.checked;
    const incUnscheduled = !!document.getElementById('wa-tl-include-unscheduled')?.checked;
    const today = todayStr();
    const items = [];
    db.proyek.forEach(p => {
      if (fProyek && p.id !== fProyek) return;
      p.tugas.forEach(t => {
        if (fPic && t.pic !== fPic) return;
        if (t.mulai || t.deadline) {
          items.push({ source: p.nama, t, unscheduled: false });
        } else if (incUnscheduled && t.status !== 'main') {
          items.push({ source: p.nama, t, unscheduled: true });
        }
      });
    });
    if (!fProyek) {
      db.catatan.forEach(c => {
        if (fPic && c.pic !== fPic) return;
        if (c.mulai || c.deadline) {
          items.push({ source: 'Catatan', t: c, unscheduled: false });
        }
      });
    }

    const fmtLine = (x, idx, showProyekInline) => {
      const pic = getPicInfo(x.t.pic)?.nama || 'Belum ditugaskan';
      const st = STATUS_LIST.find(s => s.key === x.t.status)?.label || x.t.status;
      const prioLabel = getPrioLabel(x.t);
      const targetTxt = formatTargetText(x.t);
      let dlTag = '';
      let jadwalTxt = '';
      if (x.unscheduled) {
        jadwalTxt = 'Belum dijadwalkan';
      } else {
        const s = x.t.mulai ? formatTglPendek(x.t.mulai) : '?';
        const e = x.t.deadline ? formatTglPendek(x.t.deadline) : '?';
        jadwalTxt = `${s} - ${e}`;
        if (x.t.deadline && x.t.status !== 'main') {
          const sisa = diffDays(today, x.t.deadline);
          if (sisa < 0) dlTag = ` [TERLAMBAT ${Math.abs(sisa)}h]`;
          else if (sisa === 0) dlTag = ' [DEADLINE HARI INI]';
          else if (sisa === 1) dlTag = ' [BESOK]';
        }
      }
      let out = `${idx + 1}. ${x.t.teks}${dlTag}\n   PIC: ${pic} | Jadwal: ${jadwalTxt} | Status: ${st}`;
      if (incPrio) out += ` | Prioritas: ${prioLabel}`;
      if (showProyekInline && incProyek) out += ` | Proyek: ${x.source}`;
      if (incTarget && targetTxt) out += `\n   Target Selesai: ${targetTxt}`;
      if (x.unscheduled) {
        out += `\n   Alasan: ${getUnscheduledReason(x.t)}`;
        if (incCatatan && x.t.catatan && !getUnscheduledReason(x.t).includes(x.t.catatan)) {
          out += `\n   Catatan: ${x.t.catatan}`;
        }
      } else if (incCatatan && x.t.catatan) {
        out += `\n   Catatan: ${x.t.catatan}`;
      }
      return out;
    };

    if (!items.length) {
      text = 'Belum ada tugas terjadwal pada filter timeline saat ini.';
    } else if (gaya === 'atasan') {
      text = `*TIMELINE & JADWAL PER ANGGOTA TIM*\nUpdate: ${formatTanggal(today)}\n--------------------------------\n`;
      const byPic = {};
      items.forEach(x => {
        const k = getPicInfo(x.t.pic)?.nama || 'Belum Ditugaskan';
        if (!byPic[k]) byPic[k] = [];
        byPic[k].push(x);
      });
      Object.keys(byPic).forEach(k => {
        text += `\n*${k}* (${byPic[k].length} tugas)\n`;
        byPic[k].forEach((x, i) => {
          text += fmtLine(x, i, true) + '\n';
        });
      });
    } else if (gaya === 'ringkas') {
      const sorted = [...items].sort((a, b) => {
        if (a.unscheduled !== b.unscheduled) return a.unscheduled ? 1 : -1;
        return (a.t.deadline || a.t.mulai || '9999').localeCompare(b.t.deadline || b.t.mulai || '9999');
      });
      text = `*JADWAL TIMELINE (URUT DEADLINE)*\nUpdate: ${formatTanggal(today)}\n\n`;
      text += sorted.map((x, i) => fmtLine(x, i, true)).join('\n');
    } else {
      text = `*TIMELINE & JADWAL TUGAS TIM IT*\nUpdate: ${formatTanggal(today)}\n--------------------------------\n`;
      if (incProyek) {
        const byProyek = {};
        items.forEach(x => {
          if (!byProyek[x.source]) byProyek[x.source] = [];
          byProyek[x.source].push(x);
        });
        Object.keys(byProyek).forEach(pNama => {
          text += `\n*${pNama}* (${byProyek[pNama].length} tugas)\n`;
          text += byProyek[pNama].map((x, i) => fmtLine(x, i, false)).join('\n') + '\n';
        });
      } else {
        text += '\n' + items.map((x, i) => fmtLine(x, i, false)).join('\n');
      }
    }
  } else if (tipe === 'selesai_pic' || tipe === 'team_selesai') {
    const isTeamSelf = tipe === 'team_selesai';
    const user = isTeamSelf ? getCurrentAuthUser() : null;
    const picFilter = isTeamSelf ? (user?.nama || '') : (id1 || '');
    const items = isTeamSelf
      ? getTeamDoneFiltered(user)
      : getSelesaiFiltered(picFilter === 'Tanpa PIC' ? '__none' : picFilter);
    const labelPic = picFilter ? (picFilter === '__none' ? 'Tanpa PIC' : picFilter) : 'Semua PIC';
    const labelPeriode = isTeamSelf
      ? getTeamDonePeriodLabel()
      : (() => {
          const dari = document.getElementById('selesai-dari')?.value || '';
          const sampai = document.getElementById('selesai-sampai')?.value || '';
          return (dari || sampai)
            ? `${dari ? formatTglPendek(dari) : '...'} - ${sampai ? formatTglPendek(sampai) : '...'}`
            : 'Semua Waktu';
        })();

    if (gaya === 'ringkas') {
      text = `*Tugas Selesai (${labelPic} — ${labelPeriode})*\nTotal: ${items.length} tugas\n\n`;
      text += items.length
        ? items.map((s, i) => `${i + 1}. ${s.teks} (${s.proyek || '-'} | ${getSelesaiPicName(s)} | ${formatTglPendek(s.tanggal)})`).join('\n')
        : '(Belum ada tugas selesai)';
    } else if (gaya === 'delegasi') {
      if (isTeamSelf) {
        text = `Berikut laporan tugas yang sudah selesai saya kerjakan (*${labelPic}*):\n`;
      } else {
        text = picFilter && picFilter !== '__none'
          ? `Halo *${labelPic}*, berikut rekap tugas yang sudah selesai dikerjakan:\n`
          : `Halo tim, berikut rekap tugas yang sudah selesai dikerjakan:\n`;
      }
      text += `Periode: ${labelPeriode} | Total: ${items.length} tugas\n\n`;
      if (!items.length) {
        text += '(Belum ada tugas selesai)';
      } else {
        items.forEach((s, i) => {
          const pic = getSelesaiPicName(s);
          text += `${i + 1}. *${s.teks}*\n`;
          text += `   Proyek: ${s.proyek || '-'} | PIC: ${pic} | Selesai: ${formatTglPendek(s.tanggal)}\n`;
          if (s.detail) text += `   Detail: ${s.detail.replace(/\n+/g, '; ')}\n`;
          if (s.catatan) text += `   Catatan: ${s.catatan}\n`;
        });
        text += isTeamSelf ? `\nTerima kasih.` : `\nTerima kasih atas kerja samanya!`;
      }
    } else {
      const withDl = items.filter(s => s.deadline);
      const onTime = withDl.filter(s => s.tanggal <= s.deadline).length;
      const pct = withDl.length ? `${Math.round((onTime / withDl.length) * 100)}%` : '-';
      text = `*LAPORAN TUGAS SELESAI (${labelPic})*\nPeriode : ${labelPeriode}\nUpdate  : ${formatTanggal(todayStr())}\nTotal   : ${items.length} tugas (Tepat waktu: ${pct})\n--------------------------------\n\n`;
      if (!items.length) {
        text += '(Belum ada tugas selesai)';
      } else {
        items.forEach((s, i) => {
          const pic = getSelesaiPicName(s);
          const dlTag = s.deadline ? (s.tanggal <= s.deadline ? ' [Tepat Waktu]' : ' [Lewat Deadline]') : '';
          text += `${i + 1}. ${s.teks}${dlTag}\n`;
          text += `   Proyek: ${s.proyek || '-'} | PIC: ${pic} | Selesai: ${formatTglPendek(s.tanggal)}\n`;
          if (s.detail) text += `   Detail: ${s.detail.replace(/\n+/g, '; ')}\n`;
          if (s.catatan) text += `   Catatan: ${s.catatan}\n`;
        });
      }
    }
  }

  document.getElementById('wa-preview').value = text;
}

function salinDariModalWA() {
  const text = document.getElementById('wa-preview').value;
  if (!text.trim()) return;
  copyToClipboard(text);
}

function kirimLangsungWA() {
  const text = document.getElementById('wa-preview').value;
  if (!text.trim()) return;
  const url = 'https://wa.me/?text=' + encodeURIComponent(text);
  window.open(url, '_blank');
}


function buildUtamaFollowupText(picFilter) {
  const today = todayStr();
  let out = `*FOLLOW-UP PROGRES TIM IT*\nTanggal: ${formatTanggal(today)}\n`;
  const members = picFilter
    ? (picFilter === '__none' ? [null] : db.tim.filter(m => m.id === picFilter))
    : [...db.tim, null];

  let totalItems = 0;
  const proyekList = getWaUtamaProjects();
  members.forEach(m => {
    const list = [];
    proyekList.forEach(({ p, tugasFiltered }) => {
      tugasFiltered.forEach(t => {
        if (t.status === 'main') return;
        const matchPic = m ? t.pic === m.id : !t.pic;
        if (!matchPic) return;
        const sisa = t.deadline ? diffDays(today, t.deadline) : null;
        const isUrgentDeadline = sisa !== null && sisa <= 0;
        const isNeedAction = t.status === 'blocked' || t.status === 'review' || isUrgentDeadline;
        if (!isNeedAction) return;
        list.push({ pNama: p.nama, t, sisa });
      });
    });
    if (!list.length) return;
    totalItems += list.length;
    out += m
      ? `\nHalo *${m.nama}*, mohon update progres tugas berikut:\n`
      : `\n*Belum Ditugaskan* (perlu PIC):\n`;
    list.forEach((x, idx) => {
      const st = STATUS_LIST.find(s => s.key === x.t.status)?.label || x.t.status;
      const prioLabel = getPrioLabel(x.t);
      const targetTxt = formatTargetText(x.t);
      let tag = '';
      if (x.sisa !== null && x.sisa < 0) tag = ` [TERLAMBAT ${Math.abs(x.sisa)}h]`;
      else if (x.sisa === 0) tag = ' [DEADLINE HARI INI]';
      const dl = x.t.deadline ? ` | DL: ${formatTglPendek(x.t.deadline)}` : '';
      out += `${idx + 1}. [${x.pNama}] ${x.t.teks}${tag}\n   Status: ${st} | Prioritas: ${prioLabel}${dl}\n`;
      if (targetTxt) out += `   Target Selesai: ${targetTxt}\n`;
      if (x.t.menunggu) out += `   Menunggu: ${x.t.menunggu}\n`;
      if (x.t.catatan) out += `   Catatan: ${x.t.catatan}\n`;
    });
  });
  if (!totalItems) {
    out += `\nSemua tugas aktif aman (tidak ada yang terlambat, deadline hari ini, review, atau blocked).`;
  }
  return out.trim();
}

function buildUtamaPerPicDetailText(picFilter, useStrike) {
  let out = `*DAFTAR TUGAS PER ANGGOTA TIM*\nUpdate: ${formatTanggal(todayStr())}\n`;
  const members = picFilter
    ? (picFilter === '__none' ? [null] : db.tim.filter(m => m.id === picFilter))
    : [...db.tim, null];

  const proyekList = getWaUtamaProjects();
  members.forEach(m => {
    const list = [];
    proyekList.forEach(({ p, tugasFiltered }) => {
      tugasFiltered.forEach(t => {
        const match = m ? t.pic === m.id : !t.pic;
        if (!match) return;
        if (useStrike && t.status === 'main') return;
        list.push({ pNama: p.nama, t });
      });
    });
    if (!list.length) return;
    out += `\n*${m ? m.nama : 'Belum Ditugaskan'}* (${list.length} tugas)\n`;
    list.forEach((x, idx) => {
      const st = STATUS_LIST.find(s => s.key === x.t.status)?.label || x.t.status;
      const prioLabel = getPrioLabel(x.t);
      const targetTxt = formatTargetText(x.t);
      const dl = x.t.deadline ? ` | DL: ${formatTglPendek(x.t.deadline)}` : '';
      out += `${idx + 1}. [${x.pNama}] ${x.t.teks} (${st} | Prioritas: ${prioLabel}${dl})\n`;
      if (targetTxt) out += `   Target Selesai: ${targetTxt}\n`;
      if (x.t.catatan) out += `   Catatan: ${x.t.catatan}\n`;
    });
  });
  return out.trim();
}

function buildPlanWAText() {
  const mode = document.getElementById('wa-plan-mode')?.value || 'proyek_pic';
  const picFilter = document.getElementById('wa-plan-pic')?.value || '';
  const incProyek = !!document.getElementById('wa-plan-include-proyek')?.checked;
  const incPrio = !!document.getElementById('wa-plan-include-prio')?.checked;
  const incJadwal = !!document.getElementById('wa-plan-include-jadwal')?.checked;
  const incTarget = !!document.getElementById('wa-plan-include-target')?.checked;
  const incDetail = !!document.getElementById('wa-plan-include-detail')?.checked;
  const incCatatan = !!document.getElementById('wa-plan-include-catatan')?.checked;

  const baseList = getCatatanFiltered().filter(c => {
    if (!picFilter) return true;
    if (picFilter === '__none') return !c.pic;
    return c.pic === picFilter;
  });

  if (!baseList.length) return '(Belum ada Plan / Next Task sesuai filter)';

  const getPlanProyekNama = (c) => c.targetProyekId
    ? (db.proyek.find(p => p.id === c.targetProyekId)?.nama || 'Umum / Belum Dipilih')
    : 'Umum / Belum Dipilih';

  const fmtPlanLines = (c, num, showProyekInline, showPicInline) => {
    const meta = [];
    if (showProyekInline && incProyek && c.targetProyekId) {
      meta.push(`Proyek: ${getPlanProyekNama(c)}`);
    }
    if (showPicInline && c.pic) {
      meta.push(`PIC: ${getPicInfo(c.pic)?.nama || '-'}`);
    }
    if (incPrio) meta.push(`Prioritas: ${getPrioLabel(c)}`);
    if (incJadwal && (c.mulai || c.deadline)) {
      const s = c.mulai ? formatTglPendek(c.mulai) : '?';
      const e = c.deadline ? formatTglPendek(c.deadline) : '?';
      meta.push(`Jadwal: ${s} - ${e}`);
    }
    const targetTxt = incTarget ? formatTargetText(c) : '';
    let out = `${num}. ${c.teks}`;
    if (meta.length) out += `\n   ${meta.join(' | ')}`;
    if (targetTxt) out += `\n   Target Selesai: ${targetTxt}`;
    if (incDetail && c.detail) out += `\n   Detail: ${c.detail.replace(/\n+/g, '; ')}`;
    if (incCatatan && c.catatan) out += `\n   Catatan: ${c.catatan}`;
    return out;
  };

  if (mode === 'per_pic' || mode === 'per_pic_detail') {
    const isDetail = mode === 'per_pic_detail';
    const members = picFilter
      ? (picFilter === '__none' ? [null] : db.tim.filter(m => m.id === picFilter))
      : [...db.tim, null];

    const blocks = [];
    members.forEach(m => {
      const items = baseList.filter(c => (m ? c.pic === m.id : !c.pic));
      if (!items.length) return;
      const head = m
        ? (isDetail ? `*${m.nama}* (${items.length} rencana)` : `Rencana Tugas Berikutnya — ${m.role || 'Staff IT'} (${m.nama})`)
        : `*Belum Ditugaskan* (${items.length} rencana)`;
      let block = `${head}\n`;
      items.forEach((c, idx) => {
        if (isDetail) {
          block += fmtPlanLines(c, idx + 1, true, false) + '\n';
        } else {
          const extra = [];
          if (incProyek && c.targetProyekId) extra.push(getPlanProyekNama(c));
          if (incJadwal && (c.mulai || c.deadline)) {
            extra.push(`${c.mulai ? formatTglPendek(c.mulai) : '?'} - ${c.deadline ? formatTglPendek(c.deadline) : '?'}`);
          }
          block += `${idx + 1}. ${c.teks}${extra.length ? ` (${extra.join(' | ')})` : ''}\n`;
          if (incDetail && c.detail) block += `   Detail: ${c.detail.replace(/\n+/g, '; ')}\n`;
          if (incCatatan && c.catatan) block += `   Catatan: ${c.catatan}\n`;
        }
      });
      blocks.push(block.trim());
    });
    return blocks.length ? blocks.join('\n\n') : '(Tidak ada Plan untuk PIC yang dipilih)';
  }

  if (mode === 'standar') {
    let text = `*DAFTAR PLAN / NEXT TASK*\nUpdate: ${formatTanggal(todayStr())}\n\n`;
    text += baseList.map((c, idx) => fmtPlanLines(c, idx + 1, true, true)).join('\n');
    return text.trim();
  }

  // Default: proyek_pic (Per Target Proyek + PIC & Rangkuman)
  let text = `*DAFTAR PLAN / NEXT TASK*\nUpdate: ${formatTanggal(todayStr())}\n\n`;
  const byProyek = new Map();
  const picCounts = {};
  baseList.forEach(c => {
    const key = incProyek ? getPlanProyekNama(c) : 'Semua Plan';
    if (!byProyek.has(key)) byProyek.set(key, []);
    byProyek.get(key).push(c);
    const picNama = getPicInfo(c.pic)?.nama || 'Belum Ditugaskan';
    picCounts[picNama] = (picCounts[picNama] || 0) + 1;
  });

  let no = 1;
  byProyek.forEach((items, proyekNama) => {
    const picNames = [];
    items.forEach(c => {
      const pn = getPicInfo(c.pic)?.nama;
      if (pn && !picNames.includes(pn)) picNames.push(pn);
    });
    text += picNames.length
      ? `*_${proyekNama}_* (PIC: ${picNames.join(', ')})\n`
      : `*_${proyekNama}_*\n`;
    items.forEach(c => {
      text += fmtPlanLines(c, no, false, true) + '\n';
      no++;
    });
    text += '\n';
  });

  text += '---\n*Rangkuman Plan per PIC:*\n';
  Object.entries(picCounts).forEach(([nama, jumlah]) => {
    text += `- ${nama}: ${jumlah} tugas\n`;
  });
  return text.trim();
}

function cetakDaftarTim() {
  const area = document.getElementById('print-tim-area');
  if (!area) return;
  let html = `<div class="print-header"><div class="print-title">DAFTAR TUGAS PER ANGGOTA TIM IT</div><div class="print-meta">Dicetak: <b>${formatTanggal(todayStr())}</b></div></div>`;
  const members = [...db.tim, null];
  const proyekList = getWaUtamaProjects();
  members.forEach(m => {
    const list = [];
    proyekList.forEach(({ p, tugasFiltered }) => {
      tugasFiltered.forEach(t => {
        if (m ? t.pic === m.id : !t.pic) list.push({ proyek: p.nama, t });
      });
    });
    if (!list.length) return;
    html += `<div class="section-title">${m ? esc(m.nama) + (m.role ? ' (' + esc(m.role) + ')' : '') : 'Belum Ditugaskan'} (${list.length})</div>`;
    html += `<div class="report-table-wrap"><table class="report-table"><thead><tr><th style="width:34px;">No</th><th>Proyek</th><th>Tugas</th><th>Status</th><th>Mulai</th><th>Deadline</th><th>Catatan</th></tr></thead><tbody>`;
    html += list.map((x, idx) => `<tr><td>${idx + 1}</td><td>${esc(x.proyek)}</td><td>${esc(x.t.teks)}</td><td>${STATUS_BADGE[x.t.status] || x.t.status}</td><td>${x.t.mulai ? formatTglPendek(x.t.mulai) : '-'}</td><td>${x.t.deadline ? formatTglPendek(x.t.deadline) : '-'}</td><td>${esc(x.t.catatan || '-')}</td></tr>`).join('');
    html += `</tbody></table></div>`;
  });
  area.innerHTML = html;
  document.body.classList.add('printing-tim');
  const cleanup = () => { document.body.classList.remove('printing-tim'); };
  window.addEventListener('afterprint', cleanup, { once: true });
  window.print();
  setTimeout(cleanup, 1200);
}
