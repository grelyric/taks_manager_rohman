// ============================================================
// SIMPAN / EXPORT / IMPORT
// ============================================================
function buildHtmlSnapshot() {
  const clone = document.documentElement.cloneNode(true);
  clone.querySelector('#embedded-db-script')?.remove();
  const dataBaru = JSON.stringify(db);
  const embeddedTag = clone.ownerDocument.createElement('script');
  embeddedTag.id = 'embedded-db-script';
  embeddedTag.textContent = `window.__EMBEDDED_DB = /* DATA_START */ ${dataBaru} /* DATA_END */;`;
  const dataScript = clone.querySelector('script[src^="js/data.js"]');
  if (dataScript && dataScript.parentNode) {
    dataScript.parentNode.insertBefore(embeddedTag, dataScript);
  }
  return '<!DOCTYPE html>\n' + clone.outerHTML;
}

function simpanKeFile() {
  const htmlBaru = buildHtmlSnapshot();
  const blob = new Blob([htmlBaru], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'task-manager.html';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  alert('✅ File "task-manager.html" telah diunduh berisi data terbaru.');
}

function exportJson() {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'task-data-' + todayStr() + '.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function importJson(ev) {
  const file = ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const obj = JSON.parse(e.target.result);
      if (!obj.proyek || !obj.catatan || !obj.todo || !obj.selesai) {
        throw new Error('Struktur data tidak valid.');
      }
      if (!confirm('Ganti semua data dengan data dari file ini?')) return;
      db = obj;
      normalize();
      renderAll();
      alert('✅ Import berhasil.');
    } catch (err) {
      alert('Gagal import: ' + err.message);
    }
  };
  reader.readAsText(file);
  ev.target.value = '';
}

const THEME_KEY = 'task_manager_it_theme';

function applyTheme(theme) {
  const isLight = theme === 'light';
  if (isLight) {
    document.documentElement.setAttribute('data-theme', 'light');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
  const btn = document.getElementById('btn-theme');
  if (btn) btn.textContent = isLight ? 'Mode: Terang' : 'Mode: Gelap';
}

function initTheme() {
  let saved = 'dark';
  try {
    saved = localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch (e) {}
  applyTheme(saved);
}

function toggleTheme() {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  const next = isLight ? 'dark' : 'light';
  try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
  applyTheme(next);
}

function resetSemua() {
  if (cekKunci()) return;
  if (!confirm('Hapus SEMUA data (proyek, catatan, todo, laporan harian, selesai)?\nTindakan ini tidak bisa dibatalkan.')) return;
  db = { tim: db.tim || [], proyek: [], catatan: [], todo: [], selesai: [], laporanHarian: { arsip: {} } };
  renderAll();
}

// ============================================================
// KUNCI DATA (PROTEKSI HAPUS & RESET)
// ============================================================
const LOCK_KEY = 'task_manager_it_lock';
let isLocked = false;
try { isLocked = localStorage.getItem(LOCK_KEY) === '1'; } catch (e) {}

function updateLockUI() {
  const btn = document.getElementById('btn-lock');
  if (!btn) return;
  btn.classList.toggle('locked-item', isLocked);
  btn.textContent = isLocked ? 'Terkunci (Klik Buka)' : 'Kunci Data: OFF';
}

const LOCK_PASSWORD = 'taksmanagerrohman';

function toggleLock() {
  if (isLocked) {
    tutupHeaderMenu();
    bukaModalUnlock();
    return;
  }
  isLocked = true;
  try { localStorage.setItem(LOCK_KEY, '1'); } catch (e) {}
  updateLockUI();
}

function bukaModalUnlock() {
  const inp = document.getElementById('unlock-password-input');
  const err = document.getElementById('unlock-error-msg');
  if (inp) inp.value = '';
  if (err) { err.textContent = ''; err.classList.add('hidden'); }
  document.getElementById('modal-unlock').classList.remove('hidden');
  setTimeout(() => { if (inp) inp.focus(); }, 60);
}

function tutupModalUnlock() {
  document.getElementById('modal-unlock').classList.add('hidden');
}

function konfirmasiUnlock() {
  const inp = document.getElementById('unlock-password-input');
  const err = document.getElementById('unlock-error-msg');
  const pass = inp ? inp.value : '';
  if (pass !== LOCK_PASSWORD) {
    if (err) {
      err.textContent = 'Password salah. Coba lagi.';
      err.classList.remove('hidden');
    }
    if (inp) inp.focus();
    return;
  }
  isLocked = false;
  try { localStorage.setItem(LOCK_KEY, '0'); } catch (e) {}
  updateLockUI();
  tutupModalUnlock();
}

function cekKunci() {
  if (!isLocked) return false;
  alert('Mode Terkunci aktif. Buka lewat Menu → "Terkunci (Klik Buka)" dan masukkan password untuk menghapus atau mereset data.');
  return true;
}

// ============================================================
// SAVE PROGRESS KE FILE HTML (DIRECT / AUTO-SAVE FILE)
// ============================================================
let savedFileHandle = null;
let isWritingFile = false;

function updateSaveProgressUI() {
  const btn = document.getElementById('btn-save-progress');
  if (!btn) return;
  btn.textContent = savedFileHandle ? 'Auto-Save File Lokal: AKTIF' : 'Auto-Save File Lokal: OFF';
}

async function writeToFileHandle(isSilent) {
  if (!savedFileHandle || isWritingFile) return false;
  isWritingFile = true;
  try {
    const content = buildHtmlSnapshot();
    const writable = await savedFileHandle.createWritable();
    await writable.write(content);
    await writable.close();
    const flash = document.getElementById('saved-flash');
    flash.textContent = isSilent ? 'Tersimpan otomatis ke browser & file HTML' : 'Progress tersimpan ke file HTML!';
    flash.classList.add('show');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => flash.classList.remove('show'), 1500);
    return true;
  } catch (err) {
    if (!isSilent) {
      savedFileHandle = null;
      updateSaveProgressUI();
    }
    return false;
  } finally {
    isWritingFile = false;
  }
}

async function saveProgressHtml() {
  if (window.showSaveFilePicker) {
    try {
      if (!savedFileHandle) {
        savedFileHandle = await window.showSaveFilePicker({
          suggestedName: 'task-manager.html',
          types: [{ description: 'HTML File', accept: { 'text/html': ['.html'] } }]
        });
        updateSaveProgressUI();
      }
      const ok = await writeToFileHandle(false);
      if (ok) return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      savedFileHandle = null;
      updateSaveProgressUI();
    }
  }
  simpanKeFile();
}

// ============================================================
// CLOUD SYNC REAL-TIME — FIREBASE FIRESTORE
// ============================================================
// Isi DEFAULT_FIREBASE_CONFIG di bawah ini jika ingin semua perangkat
// langsung terhubung otomatis tanpa perlu paste config lewat modal.
const DEFAULT_FIREBASE_CONFIG = {
  apiKey: "AIzaSyCxYgGPfRbnm_-BkR34-t7kXTTbRtydR_Q",
  authDomain: "taks-manager-rohman.firebaseapp.com",
  projectId: "taks-manager-rohman",
  storageBucket: "taks-manager-rohman.firebasestorage.app",
  messagingSenderId: "407020158529",
  appId: "1:407020158529:web:ab989e78aeac7bbbfdd0c0",
  measurementId: "G-7J2Y0GBYPJ"
};
const DEFAULT_WORKSPACE_ID = 'rohman-spv';
const CLOUD_CONFIG_KEY = 'task_manager_firebase_config_v1';
const CLOUD_WORKSPACE_KEY = 'task_manager_cloud_workspace_v1';
const CLOUD_COLLECTION = 'task_manager_workspaces';
const CLIENT_ID = 'c_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now();

let cloudDb = null;
let cloudUnsub = null;
let cloudReady = false;
let allowCloudPush = false;
let isApplyingRemote = false;
let cloudPushTimer = null;
let lastLocalMutationAt = 0;
let hasPendingLocalPush = false;
let isPushingCloud = false;
let cloudStatusState = 'off';
let cloudLastError = '';
let cloudLastSyncAt = null;
let firebaseSdkPromise = null;

function getSavedCloudConfig() {
  if (DEFAULT_FIREBASE_CONFIG && DEFAULT_FIREBASE_CONFIG.apiKey && DEFAULT_FIREBASE_CONFIG.projectId) {
    return DEFAULT_FIREBASE_CONFIG;
  }
  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_KEY);
    if (!raw) return null;
    const cfg = JSON.parse(raw);
    return (cfg && cfg.apiKey && cfg.projectId) ? cfg : null;
  } catch (e) {
    return null;
  }
}

function getWorkspaceId() {
  try {
    const v = (localStorage.getItem(CLOUD_WORKSPACE_KEY) || '').trim();
    return v || DEFAULT_WORKSPACE_ID;
  } catch (e) {
    return DEFAULT_WORKSPACE_ID;
  }
}

function sanitizeWorkspaceId(raw) {
  return String(raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64) || DEFAULT_WORKSPACE_ID;
}

function parseFirebaseConfig(raw) {
  let s = String(raw || '').trim();
  if (!s) throw new Error('Config Firebase kosong.');
  const firstBrace = s.indexOf('{');
  const lastBrace = s.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('Format harus berupa objek JSON / firebaseConfig ({ ... }).');
  }
  s = s.slice(firstBrace, lastBrace + 1);
  try {
    return JSON.parse(s);
  } catch (_) {
    // Izinkan JS object literal langsung dari Firebase Console (tanpa eval)
    let normalized = s
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')
      .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
      .replace(/'([^']*)'/g, '"$1"')
      .replace(/,\s*}/g, '}');
    return JSON.parse(normalized);
  }
}

function updateCloudUI(state, detail) {
  cloudStatusState = state;
  if (detail) cloudLastError = detail;
  else if (state !== 'error') cloudLastError = '';

  const btn = document.getElementById('btn-cloud-sync');
  if (btn) {
    btn.classList.remove('success', 'danger', 'ghost');
    if (state === 'synced') {
      btn.textContent = 'Cloud: Tersinkron';
      btn.classList.add('success');
      btn.title = 'Terhubung real-time ke Firebase Firestore';
    } else if (state === 'saving') {
      btn.textContent = 'Cloud: Menyimpan...';
      btn.classList.add('ghost');
    } else if (state === 'connecting') {
      btn.textContent = 'Cloud: Menghubungkan...';
      btn.classList.add('ghost');
    } else if (state === 'error') {
      btn.textContent = 'Cloud: Error / Offline';
      btn.classList.add('danger');
      btn.title = cloudLastError || 'Gagal terhubung ke Firebase';
    } else {
      btn.textContent = 'Cloud Sync: OFF';
      btn.classList.add('ghost');
      btn.title = 'Klik untuk menghubungkan sinkronisasi real-time Firebase Firestore';
    }
  }

  const banner = document.getElementById('cloud-status-banner');
  if (banner) {
    const ws = getWorkspaceId();
    const jam = cloudLastSyncAt ? new Date(cloudLastSyncAt).toLocaleTimeString('id-ID') : '-';
    if (state === 'synced') {
      banner.innerHTML = `<b style="color:var(--green);">Terhubung real-time</b> — Workspace: <code>${esc(ws)}</code> | Sinkron terakhir: ${esc(jam)}`;
    } else if (state === 'saving') {
      banner.innerHTML = `<b style="color:var(--accent);">Menyimpan perubahan ke Cloud...</b> — Workspace: <code>${esc(ws)}</code>`;
    } else if (state === 'connecting') {
      banner.innerHTML = `<b style="color:var(--amber);">Menghubungkan ke Firebase Firestore...</b>`;
    } else if (state === 'error') {
      banner.innerHTML = `<b style="color:var(--red);">Gagal / Offline:</b> ${esc(cloudLastError || 'Periksa config, koneksi internet, atau Firestore Rules.')}`;
    } else {
      banner.textContent = 'Status: Belum terhubung ke Firebase. Data saat ini tersimpan di browser lokal (localStorage).';
    }
  }
}

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === '1') return resolve();
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Gagal memuat ' + src)), { once: true });
      return;
    }
    const sc = document.createElement('script');
    sc.src = src;
    sc.async = true;
    sc.onload = () => { sc.dataset.loaded = '1'; resolve(); };
    sc.onerror = () => reject(new Error('Gagal memuat SDK Firebase dari CDN.'));
    document.head.appendChild(sc);
  });
}

function ensureFirebaseSdk() {
  if (window.firebase && window.firebase.firestore) return Promise.resolve();
  if (!firebaseSdkPromise) {
    firebaseSdkPromise = loadScriptOnce('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js')
      .then(() => loadScriptOnce('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js'));
  }
  return firebaseSdkPromise;
}

function getWorkspaceDocRef() {
  if (!cloudDb) return null;
  return cloudDb.collection(CLOUD_COLLECTION).doc(getWorkspaceId());
}

async function initCloudSync() {
  const cfg = getSavedCloudConfig();
  if (!cfg) {
    updateCloudUI('off');
    return;
  }
  updateCloudUI('connecting');
  try {
    await ensureFirebaseSdk();
    let app;
    if (window.firebase.apps && window.firebase.apps.length) {
      app = window.firebase.apps[0];
    } else {
      app = window.firebase.initializeApp(cfg);
    }
    cloudDb = app.firestore();
    if (cloudUnsub) { cloudUnsub(); cloudUnsub = null; }

    const docRef = getWorkspaceDocRef();
    cloudReady = true;
    allowCloudPush = false;

    if (typeof initChatCloudSync === 'function') {
      initChatCloudSync();
    }

    cloudUnsub = docRef.onSnapshot(async (snap) => {
      if (!snap.exists) {
        // Dokumen cloud belum ada: izinkan push dan unggah state saat ini sebagai data awal
        allowCloudPush = true;
        cloudLastSyncAt = Date.now();
        updateCloudUI('synced');
        await pushDbToCloud(true);
        return;
      }

      const payload = snap.data() || {};
      allowCloudPush = true;

      if (payload.updatedBy === CLIENT_ID) {
        cloudLastSyncAt = payload.updatedAt || Date.now();
        updateCloudUI('synced');
        return;
      }

      // Jangan timpa perubahan lokal yang belum selesai dikirim ke Cloud
      if (hasPendingLocalPush || isPushingCloud) {
        return;
      }
      if (payload.updatedAt && lastLocalMutationAt && payload.updatedAt < lastLocalMutationAt) {
        return;
      }

      if (typeof payload.dataJson === 'string') {
        try {
          const remoteObj = JSON.parse(payload.dataJson);
          if (remoteObj && remoteObj.proyek && remoteObj.catatan && remoteObj.todo && remoteObj.selesai) {
            isApplyingRemote = true;
            db = remoteObj;
            if (typeof normalize === 'function') normalize();
            renderAll({ skipCloud: true, fromRemote: true });
            if (typeof applyAuthUI === 'function') applyAuthUI();
            if (typeof checkRealtimeNotifications === 'function') checkRealtimeNotifications(true);
            isApplyingRemote = false;
            cloudLastSyncAt = payload.updatedAt || Date.now();
            updateCloudUI('synced');
          }
        } catch (err) {
          isApplyingRemote = false;
          updateCloudUI('error', 'Format data di Cloud tidak valid: ' + err.message);
        }
      } else {
        cloudLastSyncAt = payload.updatedAt || Date.now();
        updateCloudUI('synced');
      }
    }, (err) => {
      updateCloudUI('error', err && err.message ? err.message : 'Koneksi Firestore terputus.');
    });
  } catch (err) {
    cloudReady = false;
    allowCloudPush = false;
    updateCloudUI('error', err && err.message ? err.message : 'Gagal inisialisasi Firebase.');
  }
}

function scheduleCloudPush() {
  if (!cloudReady || !allowCloudPush || !cloudDb) return;
  lastLocalMutationAt = Date.now();
  hasPendingLocalPush = true;
  clearTimeout(cloudPushTimer);
  updateCloudUI('saving');
  cloudPushTimer = setTimeout(() => {
    pushDbToCloud(false);
  }, 250);
}

async function pushDbToCloud(silentIfError) {
  const docRef = getWorkspaceDocRef();
  if (!docRef) {
    hasPendingLocalPush = false;
    return false;
  }
  const pushStartedAt = lastLocalMutationAt || Date.now();
  isPushingCloud = true;
  try {
    updateCloudUI('saving');
    const now = Date.now();
    await docRef.set({
      dataJson: JSON.stringify(db),
      updatedAt: now,
      updatedBy: CLIENT_ID
    }, { merge: true });
    if (lastLocalMutationAt <= pushStartedAt) {
      hasPendingLocalPush = false;
    }
    cloudLastSyncAt = now;
    updateCloudUI('synced');
    return true;
  } catch (err) {
    hasPendingLocalPush = false;
    const msg = err && err.message ? err.message : 'Gagal menulis ke Firestore.';
    updateCloudUI('error', msg);
    if (!silentIfError) alert('Gagal sync ke Cloud: ' + msg);
    return false;
  } finally {
    isPushingCloud = false;
  }
}

function bukaModalCloud() {
  const cfgInput = document.getElementById('cloud-config-input');
  const wsInput = document.getElementById('cloud-workspace-id');
  const savedCfg = getSavedCloudConfig();
  if (cfgInput) cfgInput.value = savedCfg ? JSON.stringify(savedCfg, null, 2) : '';
  if (wsInput) wsInput.value = getWorkspaceId();
  updateCloudUI(cloudStatusState, cloudLastError);
  document.getElementById('modal-cloud').classList.remove('hidden');
}

function tutupModalCloud() {
  document.getElementById('modal-cloud').classList.add('hidden');
}

async function simpanDanHubungkanCloud() {
  const rawCfg = document.getElementById('cloud-config-input')?.value || '';
  const rawWs = document.getElementById('cloud-workspace-id')?.value || '';
  try {
    const cfg = parseFirebaseConfig(rawCfg);
    if (!cfg.apiKey || !cfg.projectId) {
      throw new Error('Field apiKey dan projectId wajib ada di firebaseConfig.');
    }
    const ws = sanitizeWorkspaceId(rawWs);
    localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(cfg));
    localStorage.setItem(CLOUD_WORKSPACE_KEY, ws);
    await initCloudSync();
    alert('Konfigurasi Firebase disimpan. Cek indikator status Cloud di pojok kanan atas.');
  } catch (err) {
    alert('Config tidak valid: ' + err.message);
  }
}

async function cloudPullManual() {
  const docRef = getWorkspaceDocRef();
  if (!docRef) return alert('Hubungkan Firebase terlebih dahulu.');
  try {
    const snap = await docRef.get();
    if (!snap.exists) return alert('Data di Cloud belum ada untuk workspace ini.');
    const payload = snap.data() || {};
    if (typeof payload.dataJson !== 'string') return alert('Data di Cloud kosong / format berbeda.');
    const remoteObj = JSON.parse(payload.dataJson);
    if (!remoteObj.proyek || !remoteObj.catatan || !remoteObj.todo || !remoteObj.selesai) {
      return alert('Struktur data di Cloud tidak valid.');
    }
    if (!confirm('Ganti data lokal saat ini dengan data terbaru dari Cloud?')) return;
    isApplyingRemote = true;
    db = remoteObj;
    if (typeof normalize === 'function') normalize();
    renderAll({ skipCloud: true, fromRemote: true });
    isApplyingRemote = false;
    cloudLastSyncAt = payload.updatedAt || Date.now();
    updateCloudUI('synced');
    alert('Data berhasil ditarik dari Cloud.');
  } catch (err) {
    isApplyingRemote = false;
    updateCloudUI('error', err.message);
    alert('Gagal menarik dari Cloud: ' + err.message);
  }
}

async function cloudPushManual() {
  if (!cloudDb) return alert('Hubungkan Firebase terlebih dahulu.');
  if (!confirm('Timpa data di Cloud dengan data lokal saat ini?')) return;
  const ok = await pushDbToCloud(false);
  if (ok) alert('Data lokal berhasil dikirim ke Cloud.');
}

function disconnectCloud() {
  if (!confirm('Putuskan koneksi Cloud Sync dari browser ini?\n(Data lokal di browser tetap aman.)')) return;
  if (cloudUnsub) { cloudUnsub(); cloudUnsub = null; }
  clearTimeout(cloudPushTimer);
  cloudReady = false;
  allowCloudPush = false;
  cloudDb = null;
  try { localStorage.removeItem(CLOUD_CONFIG_KEY); } catch (e) {}
  updateCloudUI('off');
}

function bukaModalPanduan() {
  document.getElementById('modal-panduan').classList.remove('hidden');
}

function tutupModalPanduan() {
  document.getElementById('modal-panduan').classList.add('hidden');
}

