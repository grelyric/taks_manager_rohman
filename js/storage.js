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
      renderAll({ forcePushSections: typeof DB_SECTIONS !== 'undefined' ? DB_SECTIONS : ['proyek', 'catatan', 'todo', 'selesai', 'tim', 'laporanHarian'] });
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
  renderAll({ forcePushSections: ['proyek', 'catatan', 'todo', 'selesai', 'laporanHarian'] });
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
const BASELINE_STORAGE_PREFIX = 'task_manager_cloud_base_v2_';
const DIRTY_STORAGE_PREFIX = 'task_manager_cloud_dirty_v2_';
const CLOUD_COLLECTION = 'task_manager_workspaces';
const CLIENT_ID = 'c_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now();
const SYNC_SECTIONS = typeof DB_SECTIONS !== 'undefined'
  ? DB_SECTIONS
  : ['proyek', 'catatan', 'todo', 'selesai', 'tim', 'laporanHarian'];

let cloudDb = null;
let cloudUnsubs = [];
let cloudReady = false;
let cloudInitialSyncDone = false;
let allowCloudPush = false;
let isApplyingRemote = false;
let cloudPushTimer = null;
let cloudRetryTimer = null;
let cloudRetryDelayMs = 4000;
let isPushingCloud = false;
const pushingSections = new Set();
let dirtySections = {};
let forceSections = {};
const dirtyTokens = { proyek: 0, catatan: 0, todo: 0, selesai: 0, tim: 0, laporanHarian: 0 };
let cloudBaseline = {};
let hasCloudBaselineFromServer = false;
let lastLocalSnapshot = {};
let cloudLastRev = {};
let cloudStatusState = 'off';
let cloudLastError = '';
let cloudLastSyncAt = null;
let firebaseSdkPromise = null;

// ============================================================
// THREE-WAY MERGE & SECTION DIFF ENGINE
// ============================================================
function syncDeepClone(val) {
  if (val === undefined || val === null) return val;
  return JSON.parse(JSON.stringify(val));
}

function syncStableSer(val) {
  return val === undefined ? '__UNDEF__' : JSON.stringify(val);
}

function mergeFieldValue3Way(fieldKey, baseVal, localVal, remoteVal) {
  if (fieldKey === 'lampiran') {
    const hasAnyArr = Array.isArray(baseVal) || Array.isArray(localVal) || Array.isArray(remoteVal);
    if (!hasAnyArr) return undefined;
    const mergedAtts = mergeArrayById3Way(
      Array.isArray(baseVal) ? baseVal : [],
      Array.isArray(localVal) ? localVal : [],
      Array.isArray(remoteVal) ? remoteVal : [],
      null
    );
    if (!mergedAtts.length && !Array.isArray(localVal) && !Array.isArray(remoteVal)) {
      return undefined;
    }
    return mergedAtts;
  }

  const bStr = syncStableSer(baseVal);
  const lStr = syncStableSer(localVal);
  const rStr = syncStableSer(remoteVal);

  if (lStr === rStr) return syncDeepClone(localVal);
  if (lStr === bStr) return syncDeepClone(remoteVal);
  if (rStr === bStr) return syncDeepClone(localVal);
  return syncDeepClone(localVal);
}

function mergeObjectItem3Way(baseItem, localItem, remoteItem, nestedArrayMergers) {
  const keys = new Set([
    ...Object.keys(baseItem || {}),
    ...Object.keys(localItem || {}),
    ...Object.keys(remoteItem || {})
  ]);
  const out = {};
  keys.forEach((key) => {
    let val;
    if (nestedArrayMergers && typeof nestedArrayMergers[key] === 'function') {
      val = nestedArrayMergers[key](
        Array.isArray(baseItem?.[key]) ? baseItem[key] : [],
        Array.isArray(localItem?.[key]) ? localItem[key] : [],
        Array.isArray(remoteItem?.[key]) ? remoteItem[key] : []
      );
    } else {
      val = mergeFieldValue3Way(key, baseItem?.[key], localItem?.[key], remoteItem?.[key]);
    }
    if (val !== undefined) {
      out[key] = val;
    }
  });
  return out;
}

function mergeArrayById3Way(baseArr, localArr, remoteArr, nestedArrayMergers) {
  const bList = Array.isArray(baseArr) ? baseArr : [];
  const lList = Array.isArray(localArr) ? localArr : [];
  const rList = Array.isArray(remoteArr) ? remoteArr : [];

  const baseMap = new Map();
  const localMap = new Map();
  const remoteMap = new Map();
  bList.forEach(item => { if (item && item.id) baseMap.set(item.id, item); });
  lList.forEach(item => { if (item && item.id) localMap.set(item.id, item); });
  rList.forEach(item => { if (item && item.id) remoteMap.set(item.id, item); });

  const allIds = new Set([...baseMap.keys(), ...localMap.keys(), ...remoteMap.keys()]);
  const resolvedMap = new Map();

  allIds.forEach((id) => {
    const inBase = baseMap.has(id);
    const inLocal = localMap.has(id);
    const inRemote = remoteMap.has(id);

    if (inLocal && !inBase) {
      if (inRemote) {
        resolvedMap.set(id, mergeObjectItem3Way({}, localMap.get(id), remoteMap.get(id), nestedArrayMergers));
      } else {
        resolvedMap.set(id, syncDeepClone(localMap.get(id)));
      }
      return;
    }
    if (inRemote && !inBase) {
      resolvedMap.set(id, syncDeepClone(remoteMap.get(id)));
      return;
    }
    if (inBase && !inLocal) {
      // Dihapus / diarsipkan oleh klien lokal
      return;
    }
    if (inBase && !inRemote) {
      // Dihapus / diarsipkan oleh klien lain di Cloud
      return;
    }
    if (inLocal && inRemote) {
      resolvedMap.set(
        id,
        mergeObjectItem3Way(baseMap.get(id), localMap.get(id), remoteMap.get(id), nestedArrayMergers)
      );
    }
  });

  // Ikuti urutan local jika user lokal mengubah urutan (drag & drop);
  // jika tidak, pertahankan urutan terbaru dari remote agar reorder dari perangkat lain tetap aman.
  const survivingCommonBase = [];
  const survivingCommonLocal = [];
  bList.forEach(item => {
    if (item && item.id && resolvedMap.has(item.id) && localMap.has(item.id)) {
      survivingCommonBase.push(item.id);
    }
  });
  lList.forEach(item => {
    if (item && item.id && resolvedMap.has(item.id) && baseMap.has(item.id)) {
      survivingCommonLocal.push(item.id);
    }
  });
  const localReordered = survivingCommonBase.join('|') !== survivingCommonLocal.join('|');

  const ordered = [];
  const pushed = new Set();
  const primaryList = localReordered ? lList : rList;
  const secondaryList = localReordered ? rList : lList;

  primaryList.forEach(item => {
    const id = item && item.id;
    if (id && resolvedMap.has(id) && !pushed.has(id)) {
      pushed.add(id);
      ordered.push(resolvedMap.get(id));
    }
  });
  secondaryList.forEach(item => {
    const id = item && item.id;
    if (id && resolvedMap.has(id) && !pushed.has(id)) {
      pushed.add(id);
      ordered.push(resolvedMap.get(id));
    }
  });

  return ordered;
}

function mergeTodoSection3Way(baseArr, localArr, remoteArr) {
  const merged = mergeArrayById3Way(baseArr, localArr, remoteArr, null);
  const seenRefs = new Set();
  const deduped = [];
  merged.forEach(item => {
    if (!item || !item.refId) return;
    if (seenRefs.has(item.refId)) return;
    seenRefs.add(item.refId);
    deduped.push(item);
  });
  return deduped;
}

function mergeLaporanHarianSection3Way(baseObj, localObj, remoteObj) {
  const bArsip = (baseObj && baseObj.arsip && typeof baseObj.arsip === 'object') ? baseObj.arsip : {};
  const lArsip = (localObj && localObj.arsip && typeof localObj.arsip === 'object') ? localObj.arsip : {};
  const rArsip = (remoteObj && remoteObj.arsip && typeof remoteObj.arsip === 'object') ? remoteObj.arsip : {};

  const dates = new Set([...Object.keys(bArsip), ...Object.keys(lArsip), ...Object.keys(rArsip)]);
  const outArsip = {};

  dates.forEach((tgl) => {
    const inBase = Object.prototype.hasOwnProperty.call(bArsip, tgl);
    const inLocal = Object.prototype.hasOwnProperty.call(lArsip, tgl);
    const inRemote = Object.prototype.hasOwnProperty.call(rArsip, tgl);

    if (inLocal && !inBase && !inRemote) {
      outArsip[tgl] = syncDeepClone(lArsip[tgl]);
      return;
    }
    if (inRemote && !inBase && !inLocal) {
      outArsip[tgl] = syncDeepClone(rArsip[tgl]);
      return;
    }
    if (inBase && !inLocal) return;
    if (inBase && !inRemote) return;

    if (inLocal && inRemote) {
      const bStr = syncStableSer(bArsip[tgl]);
      const lStr = syncStableSer(lArsip[tgl]);
      const rStr = syncStableSer(rArsip[tgl]);
      if (lStr === rStr) outArsip[tgl] = syncDeepClone(lArsip[tgl]);
      else if (lStr === bStr) outArsip[tgl] = syncDeepClone(rArsip[tgl]);
      else if (rStr === bStr) outArsip[tgl] = syncDeepClone(lArsip[tgl]);
      else {
        const lTime = String(lArsip[tgl]?.updatedAt || '');
        const rTime = String(rArsip[tgl]?.updatedAt || '');
        outArsip[tgl] = rTime > lTime ? syncDeepClone(rArsip[tgl]) : syncDeepClone(lArsip[tgl]);
      }
    }
  });

  return { arsip: outArsip };
}

function mergeSection3Way(sec, baseData, localData, remoteData) {
  if (sec === 'proyek') {
    return mergeArrayById3Way(baseData, localData, remoteData, {
      tugas: (b, l, r) => mergeArrayById3Way(b, l, r, null)
    });
  }
  if (sec === 'catatan' || sec === 'selesai' || sec === 'tim') {
    return mergeArrayById3Way(baseData, localData, remoteData, null);
  }
  if (sec === 'todo') {
    return mergeTodoSection3Way(baseData, localData, remoteData);
  }
  if (sec === 'laporanHarian') {
    return mergeLaporanHarianSection3Way(baseData, localData, remoteData);
  }
  return syncDeepClone(localData);
}

// ============================================================
// LOCAL DIRTY TRACKING & BASELINE PERSISTENCE
// ============================================================
function hasAnyDirtySection() {
  return SYNC_SECTIONS.some(sec => !!dirtySections[sec]);
}

function getDirtySectionNames() {
  return SYNC_SECTIONS.filter(sec => !!dirtySections[sec]);
}

function getDefaultEmptySection(sec) {
  if (sec === 'tim') {
    return [
      { id: 'spv', nama: 'Saya (SPV)', role: 'SPV IT', warna: '#7c9eff', noAwal: 1, akses: 'spv', username: 'rohman', pin: '1234' },
      { id: 'tim1', nama: 'Mahen', role: 'Developer', warna: '#5dd39e', noAwal: 1, akses: 'tim', username: '', pin: '' },
      { id: 'tim2', nama: 'Staf IT', role: 'IT Support', warna: '#e5b567', noAwal: 1, akses: 'tim', username: '', pin: '' }
    ];
  }
  if (sec === 'laporanHarian') return { arsip: {} };
  return [];
}

function safeNormalizeSection(sec, val) {
  if (typeof normalizeSectionData === 'function') {
    return normalizeSectionData(sec, val);
  }
  return val;
}

function saveSyncMetaToLocal(wsId) {
  const ws = wsId || getWorkspaceId();
  try {
    localStorage.setItem(
      DIRTY_STORAGE_PREFIX + ws,
      JSON.stringify({ dirty: dirtySections, force: forceSections })
    );
  } catch (e) {}

  try {
    localStorage.setItem(
      BASELINE_STORAGE_PREFIX + ws,
      JSON.stringify({ hasServerBase: hasCloudBaselineFromServer, partial: false, data: cloudBaseline })
    );
  } catch (e) {
    // Jika quota localStorage hampir penuh, minimal simpan baseline untuk section yang sedang antre (dirty)
    try {
      const partialData = {};
      SYNC_SECTIONS.forEach(sec => {
        if (dirtySections[sec] && cloudBaseline[sec] !== undefined) {
          partialData[sec] = cloudBaseline[sec];
        }
      });
      localStorage.setItem(
        BASELINE_STORAGE_PREFIX + ws,
        JSON.stringify({ hasServerBase: hasCloudBaselineFromServer, partial: true, data: partialData })
      );
    } catch (err2) {}
  }
}

function loadSyncMetaFromLocal(wsId) {
  const ws = wsId || getWorkspaceId();
  dirtySections = {};
  forceSections = {};
  cloudBaseline = {};
  hasCloudBaselineFromServer = false;

  try {
    const rawDirty = localStorage.getItem(DIRTY_STORAGE_PREFIX + ws);
    if (rawDirty) {
      const parsed = JSON.parse(rawDirty);
      if (parsed && typeof parsed === 'object') {
        SYNC_SECTIONS.forEach(sec => {
          if (parsed.dirty && parsed.dirty[sec]) dirtySections[sec] = true;
          if (parsed.force && parsed.force[sec]) forceSections[sec] = true;
        });
      }
    }
  } catch (e) {}

  try {
    const rawBase = localStorage.getItem(BASELINE_STORAGE_PREFIX + ws);
    if (rawBase) {
      const parsed = JSON.parse(rawBase);
      if (parsed && typeof parsed === 'object' && parsed.data) {
        hasCloudBaselineFromServer = !!parsed.hasServerBase;
        SYNC_SECTIONS.forEach(sec => {
          if (parsed.data[sec] !== undefined) {
            cloudBaseline[sec] = safeNormalizeSection(sec, syncDeepClone(parsed.data[sec]));
          }
        });
      }
    }
  } catch (e) {}

  if (typeof db !== 'undefined' && db) {
    SYNC_SECTIONS.forEach(sec => {
      if (cloudBaseline[sec] === undefined) {
        cloudBaseline[sec] = syncDeepClone(db[sec] !== undefined ? db[sec] : getDefaultEmptySection(sec));
      }
      lastLocalSnapshot[sec] = JSON.stringify(db[sec] !== undefined ? db[sec] : getDefaultEmptySection(sec));
    });
  }
}

function recordLocalDirtySections(options) {
  if (typeof db === 'undefined' || !db) return;
  const opts = options || {};
  if (opts.fromRemote || isApplyingRemote || opts.skipCloud) {
    SYNC_SECTIONS.forEach(sec => {
      lastLocalSnapshot[sec] = JSON.stringify(db[sec]);
    });
    return;
  }

  const forceList = Array.isArray(opts.forcePushSections) ? opts.forcePushSections : [];
  let changed = false;

  SYNC_SECTIONS.forEach(sec => {
    const curStr = JSON.stringify(db[sec]);
    const isForced = forceList.includes(sec);
    if (isForced || curStr !== lastLocalSnapshot[sec]) {
      dirtySections[sec] = true;
      dirtyTokens[sec] = (dirtyTokens[sec] || 0) + 1;
      if (isForced) forceSections[sec] = true;
      lastLocalSnapshot[sec] = curStr;
      changed = true;
    }
  });

  if (changed) {
    saveSyncMetaToLocal();
  }
}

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
      btn.title = 'Terhubung real-time per bagian ke Firebase Firestore';
    } else if (state === 'saving') {
      btn.textContent = 'Cloud: Menyimpan...';
      btn.classList.add('ghost');
    } else if (state === 'connecting') {
      btn.textContent = 'Cloud: Menghubungkan...';
      btn.classList.add('ghost');
    } else if (state === 'error') {
      const pendingCount = getDirtySectionNames().length;
      btn.textContent = pendingCount ? `Cloud: Antre (${pendingCount})` : 'Cloud: Error / Offline';
      btn.classList.add('danger');
      btn.title = cloudLastError || 'Gagal terhubung ke Firebase (perubahan aman tersimpan lokal & otomatis sinkron ulang)';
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
    const pendingList = getDirtySectionNames();
    if (state === 'synced') {
      banner.innerHTML = `<b style="color:var(--green);">Terhubung real-time (Per Bagian &amp; Anti-Timpa)</b> — Workspace: <code>${esc(ws)}</code> | Sinkron terakhir: ${esc(jam)}`;
    } else if (state === 'saving') {
      banner.innerHTML = `<b style="color:var(--accent);">Menyimpan perubahan ke Cloud (${esc(pendingList.join(', ') || '-')})...</b> — Workspace: <code>${esc(ws)}</code>`;
    } else if (state === 'connecting') {
      banner.innerHTML = `<b style="color:var(--amber);">Menghubungkan ke Firebase Firestore...</b>`;
    } else if (state === 'error') {
      const antreInfo = pendingList.length ? ` | Antre sync: <code>${esc(pendingList.join(', '))}</code> (aman tersimpan di browser &amp; akan digabung otomatis saat online)` : '';
      banner.innerHTML = `<b style="color:var(--red);">Gagal / Offline:</b> ${esc(cloudLastError || 'Periksa config, koneksi internet, atau Firestore Rules.')}${antreInfo}`;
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

function getSectionDocRef(sec) {
  if (!cloudDb) return null;
  return cloudDb.collection(CLOUD_COLLECTION).doc(`${getWorkspaceId()}_sec_${sec}`);
}

function clearCloudListeners() {
  cloudUnsubs.forEach(fn => {
    try { if (typeof fn === 'function') fn(); } catch (e) {}
  });
  cloudUnsubs = [];
}

async function getDocFromServerFirst(ref) {
  try {
    return await ref.get({ source: 'server' });
  } catch (err) {
    if (err && (err.code === 'unavailable' || /offline|network|failed to get document/i.test(err.message || ''))) {
      throw err;
    }
    return await ref.get();
  }
}

function parseSectionPayload(sec, snapData) {
  if (!snapData || typeof snapData.dataJson !== 'string') return null;
  try {
    const parsed = JSON.parse(snapData.dataJson);
    return safeNormalizeSection(sec, parsed);
  } catch (e) {
    return null;
  }
}

function scheduleCloudRetry() {
  clearTimeout(cloudRetryTimer);
  const cfg = getSavedCloudConfig();
  if (!cfg) return;
  const delay = cloudRetryDelayMs;
  cloudRetryDelayMs = Math.min(30000, Math.round(cloudRetryDelayMs * 1.5));
  cloudRetryTimer = setTimeout(() => {
    if (!cloudInitialSyncDone) {
      initCloudSync();
    } else if (hasAnyDirtySection() && !isPushingCloud) {
      pushSectionsToCloud(true);
    }
  }, delay);
}

function extractSectionsFromSnaps(secSnaps, legacyFallbackObj) {
  const secs = {};
  const revs = {};
  let latestAt = 0;

  SYNC_SECTIONS.forEach((sec, idx) => {
    const snap = secSnaps[idx];
    if (snap && snap.exists) {
      const p = snap.data() || {};
      const parsed = parseSectionPayload(sec, p);
      secs[sec] = parsed !== null ? parsed : getDefaultEmptySection(sec);
      revs[sec] = Number(p.rev) || 1;
      if (p.updatedAt && p.updatedAt > latestAt) latestAt = p.updatedAt;
    } else if (legacyFallbackObj && legacyFallbackObj[sec] !== undefined) {
      secs[sec] = safeNormalizeSection(sec, syncDeepClone(legacyFallbackObj[sec]));
      revs[sec] = 0;
    } else {
      secs[sec] = getDefaultEmptySection(sec);
      revs[sec] = 0;
    }
  });

  return { secs, revs, latestAt };
}

function writeInitialSectionsInTx(tx, secRefs, sourceObj, updatedByTag, now) {
  const obj = syncDeepClone(sourceObj);
  if (typeof normalizeDbObject === 'function') normalizeDbObject(obj);
  const secs = {};
  const revs = {};
  SYNC_SECTIONS.forEach((sec, idx) => {
    const val = safeNormalizeSection(sec, obj[sec] !== undefined ? obj[sec] : getDefaultEmptySection(sec));
    secs[sec] = val;
    revs[sec] = 1;
    tx.set(secRefs[idx], {
      section: sec,
      dataJson: JSON.stringify(val),
      updatedAt: now,
      updatedBy: updatedByTag,
      rev: 1
    });
  });
  return { secs, revs };
}

async function bootstrapCloudWorkspace() {
  const legacyRef = getWorkspaceDocRef();
  const secRefs = SYNC_SECTIONS.map(sec => getSectionDocRef(sec));
  const [secSnaps, legacySnap] = await Promise.all([
    Promise.all(secRefs.map(r => getDocFromServerFirst(r))),
    getDocFromServerFirst(legacyRef)
  ]);

  let remoteSections = {};
  let remoteRevs = {};
  let latestRemoteAt = 0;

  if (secSnaps.some(s => s.exists)) {
    let legacyParsed = null;
    if (legacySnap.exists && typeof legacySnap.data()?.dataJson === 'string') {
      try {
        legacyParsed = JSON.parse(legacySnap.data().dataJson);
        if (typeof normalizeDbObject === 'function') normalizeDbObject(legacyParsed);
      } catch (e) {
        legacyParsed = null;
      }
    }
    const extracted = extractSectionsFromSnaps(secSnaps, legacyParsed);
    remoteSections = extracted.secs;
    remoteRevs = extracted.revs;
    latestRemoteAt = extracted.latestAt;
  } else {
    // Belum ada dokumen per-bagian: migrasi otomatis dari dokumen tunggal lama atau inisialisasi workspace baru
    const txRes = await cloudDb.runTransaction(async (tx) => {
      const txSecSnaps = await Promise.all(secRefs.map(r => tx.get(r)));
      const txLegacySnap = await tx.get(legacyRef);

      if (txSecSnaps.some(s => s.exists)) {
        const extracted = extractSectionsFromSnaps(txSecSnaps, null);
        return { secs: extracted.secs, revs: extracted.revs, now: extracted.latestAt || Date.now(), seededFromLocal: false };
      }

      const now = Date.now();
      let legacyObj = null;
      if (txLegacySnap.exists && typeof txLegacySnap.data()?.dataJson === 'string') {
        try {
          legacyObj = JSON.parse(txLegacySnap.data().dataJson);
        } catch (e) {
          legacyObj = null;
        }
      }

      if (legacyObj && typeof legacyObj === 'object') {
        const written = writeInitialSectionsInTx(tx, secRefs, legacyObj, 'mig_' + CLIENT_ID, now);
        tx.set(legacyRef, { migratedToSections: true, migratedAt: now }, { merge: true });
        return { secs: written.secs, revs: written.revs, now, seededFromLocal: false };
      }

      const written = writeInitialSectionsInTx(tx, secRefs, db, CLIENT_ID, now);
      return { secs: written.secs, revs: written.revs, now, seededFromLocal: true };
    });

    remoteSections = txRes.secs;
    remoteRevs = txRes.revs;
    latestRemoteAt = txRes.now;
    if (txRes.seededFromLocal) {
      SYNC_SECTIONS.forEach(sec => {
        dirtySections[sec] = false;
        delete forceSections[sec];
      });
    }
  }

  let anyCleanSectionUpdated = false;
  let proyekChangedFromRemote = false;

  SYNC_SECTIONS.forEach(sec => {
    cloudLastRev[sec] = remoteRevs[sec] || 0;
    if (dirtySections[sec]) {
      // Klien punya edit lokal yang belum tersinkron (mis. saat offline/boot):
      // Jangan timpa edit lokal; biarkan cloudBaseline[sec] tetap sebagai base sebelum edit
      // agar pushSectionsToCloud() dapat melakukan 3-way merge ke remoteSections[sec].
      return;
    }
    const remoteJson = JSON.stringify(remoteSections[sec]);
    const localJson = JSON.stringify(db[sec]);
    if (remoteJson !== localJson) {
      if (sec === 'proyek') proyekChangedFromRemote = true;
      anyCleanSectionUpdated = true;
    }
    db[sec] = syncDeepClone(remoteSections[sec]);
    cloudBaseline[sec] = syncDeepClone(remoteSections[sec]);
    lastLocalSnapshot[sec] = JSON.stringify(db[sec]);
  });

  hasCloudBaselineFromServer = true;
  if (typeof normalize === 'function') normalize();
  saveSyncMetaToLocal();

  if (anyCleanSectionUpdated) {
    isApplyingRemote = true;
    try {
      renderAll({ skipCloud: true, fromRemote: true });
      if (typeof applyAuthUI === 'function') applyAuthUI();
      if (proyekChangedFromRemote && typeof checkRealtimeNotifications === 'function') {
        checkRealtimeNotifications(true);
      }
    } finally {
      isApplyingRemote = false;
    }
  } else {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch (e) {}
  }

  cloudLastSyncAt = latestRemoteAt || Date.now();
}

function onSectionRemoteSnapshot(sec, snap) {
  if (!snap || !snap.exists) return;
  const payload = snap.data() || {};

  if (payload.updatedBy === CLIENT_ID) {
    cloudLastSyncAt = Math.max(cloudLastSyncAt || 0, payload.updatedAt || Date.now());
    if (!hasAnyDirtySection()) updateCloudUI('synced');
    return;
  }

  // Jika bagian ini sedang memiliki perubahan lokal yang belum selesai dikirim,
  // biarkan transaksi pushSectionsToCloud() membaca versi server terbaru dan menggabungkan (3-way merge).
  if (dirtySections[sec] || pushingSections.has(sec)) {
    return;
  }

  const remoteData = parseSectionPayload(sec, payload);
  if (remoteData === null) {
    updateCloudUI('error', `Format data Cloud untuk bagian ${sec} tidak valid.`);
    return;
  }

  const remoteJson = JSON.stringify(remoteData);
  const currentJson = JSON.stringify(db[sec]);

  cloudLastRev[sec] = Number(payload.rev) || cloudLastRev[sec] || 1;
  cloudBaseline[sec] = syncDeepClone(remoteData);
  saveSyncMetaToLocal();

  if (remoteJson === currentJson) {
    cloudLastSyncAt = Math.max(cloudLastSyncAt || 0, payload.updatedAt || Date.now());
    if (!hasAnyDirtySection()) updateCloudUI('synced');
    return;
  }

  isApplyingRemote = true;
  try {
    db[sec] = syncDeepClone(remoteData);
    if (typeof normalize === 'function') normalize();
    lastLocalSnapshot[sec] = JSON.stringify(db[sec]);
    cloudBaseline[sec] = syncDeepClone(db[sec]);
    saveSyncMetaToLocal();
    renderAll({ skipCloud: true, fromRemote: true, changedSections: [sec] });
    if (typeof applyAuthUI === 'function') applyAuthUI();
    if (sec === 'proyek' && typeof checkRealtimeNotifications === 'function') {
      checkRealtimeNotifications(true);
    }
    cloudLastSyncAt = Math.max(cloudLastSyncAt || 0, payload.updatedAt || Date.now());
    if (!hasAnyDirtySection()) updateCloudUI('synced');
  } catch (err) {
    updateCloudUI('error', 'Gagal menerapkan update Cloud: ' + (err?.message || err));
  } finally {
    isApplyingRemote = false;
  }
}

async function initCloudSync() {
  const cfg = getSavedCloudConfig();
  if (!cfg) {
    updateCloudUI('off');
    return;
  }
  clearTimeout(cloudRetryTimer);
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
    clearCloudListeners();
    cloudReady = true;
    cloudInitialSyncDone = false;
    allowCloudPush = false;

    if (typeof initChatCloudSync === 'function') {
      initChatCloudSync();
    }

    await bootstrapCloudWorkspace();

    cloudInitialSyncDone = true;
    allowCloudPush = true;
    cloudRetryDelayMs = 4000;

    SYNC_SECTIONS.forEach(sec => {
      const ref = getSectionDocRef(sec);
      if (!ref) return;
      const unsub = ref.onSnapshot(
        (snap) => onSectionRemoteSnapshot(sec, snap),
        (err) => {
          updateCloudUI('error', err && err.message ? err.message : 'Koneksi Firestore terputus.');
          scheduleCloudRetry();
        }
      );
      cloudUnsubs.push(unsub);
    });

    if (hasAnyDirtySection()) {
      await pushSectionsToCloud(true);
    } else {
      updateCloudUI('synced');
    }
  } catch (err) {
    cloudReady = false;
    cloudInitialSyncDone = false;
    allowCloudPush = false;
    updateCloudUI('error', err && err.message ? err.message : 'Gagal inisialisasi Firebase.');
    scheduleCloudRetry();
  }
}

function scheduleCloudPush(options) {
  if (!cloudReady || !allowCloudPush || !cloudDb || !cloudInitialSyncDone) {
    if (hasAnyDirtySection() && cloudStatusState === 'error') {
      updateCloudUI('error', cloudLastError);
    }
    return;
  }
  if (!hasAnyDirtySection()) return;

  const opts = options || {};
  const delay = typeof opts.immediateDelayMs === 'number' ? opts.immediateDelayMs : 220;
  clearTimeout(cloudPushTimer);
  clearTimeout(cloudRetryTimer);
  updateCloudUI('saving');
  cloudPushTimer = setTimeout(() => {
    pushSectionsToCloud(false);
  }, delay);
}

async function pushSectionsToCloud(silentIfError) {
  if (!cloudDb || !cloudReady || !allowCloudPush || !cloudInitialSyncDone) return false;
  if (isPushingCloud) return false;

  const sectionsToPush = getDirtySectionNames();
  if (!sectionsToPush.length) {
    updateCloudUI('synced');
    return true;
  }

  isPushingCloud = true;
  sectionsToPush.forEach(sec => pushingSections.add(sec));

  const attemptTokens = {};
  const attemptForce = {};
  const attemptLocal = {};
  const attemptBase = {};

  sectionsToPush.forEach(sec => {
    attemptTokens[sec] = dirtyTokens[sec] || 0;
    attemptForce[sec] = !!forceSections[sec];
    attemptLocal[sec] = safeNormalizeSection(sec, syncDeepClone(db[sec]));
    attemptBase[sec] = cloudBaseline[sec] !== undefined
      ? safeNormalizeSection(sec, syncDeepClone(cloudBaseline[sec]))
      : syncDeepClone(attemptLocal[sec]);
  });

  let pushSucceeded = false;
  try {
    updateCloudUI('saving');
    const secRefs = sectionsToPush.map(sec => getSectionDocRef(sec));

    const txRes = await cloudDb.runTransaction(async (tx) => {
      const snaps = await Promise.all(secRefs.map(r => tx.get(r)));
      const now = Date.now();
      const mergedBySec = {};
      const newRevs = {};

      sectionsToPush.forEach((sec, idx) => {
        const snap = snaps[idx];
        const prevData = snap.exists ? (snap.data() || {}) : {};
        const prevRev = Number(prevData.rev) || 0;
        const remoteData = snap.exists ? parseSectionPayload(sec, prevData) : null;

        let merged;
        if (attemptForce[sec] || remoteData === null) {
          merged = syncDeepClone(attemptLocal[sec]);
        } else {
          merged = mergeSection3Way(sec, attemptBase[sec], attemptLocal[sec], remoteData);
        }
        merged = safeNormalizeSection(sec, merged);

        const nextRev = prevRev + 1;
        mergedBySec[sec] = merged;
        newRevs[sec] = nextRev;

        tx.set(secRefs[idx], {
          section: sec,
          dataJson: JSON.stringify(merged),
          updatedAt: now,
          updatedBy: CLIENT_ID,
          rev: nextRev
        });
      });

      return { mergedBySec, newRevs, now };
    });

    let needReRender = false;
    sectionsToPush.forEach(sec => {
      const committed = txRes.mergedBySec[sec];
      cloudLastRev[sec] = txRes.newRevs[sec];
      cloudBaseline[sec] = syncDeepClone(committed);

      const editedDuringFlight = (dirtyTokens[sec] || 0) !== attemptTokens[sec];
      if (editedDuringFlight) {
        // Gabungkan perubahan remote yg masuk ke dalam transaksi ke state lokal terbaru tanpa menghapus edit baru
        const reconciled = forceSections[sec]
          ? syncDeepClone(db[sec])
          : safeNormalizeSection(sec, mergeSection3Way(sec, attemptLocal[sec], db[sec], committed));
        if (JSON.stringify(reconciled) !== JSON.stringify(db[sec])) {
          db[sec] = reconciled;
          needReRender = true;
        }
        lastLocalSnapshot[sec] = JSON.stringify(db[sec]);
      } else {
        dirtySections[sec] = false;
        delete forceSections[sec];
        if (JSON.stringify(committed) !== JSON.stringify(attemptLocal[sec])) {
          db[sec] = syncDeepClone(committed);
          needReRender = true;
        }
        lastLocalSnapshot[sec] = JSON.stringify(db[sec]);
      }
    });

    hasCloudBaselineFromServer = true;
    if (typeof normalize === 'function') normalize();
    saveSyncMetaToLocal();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch (e) {}

    if (needReRender) {
      isApplyingRemote = true;
      try {
        renderAll({ skipCloud: true, fromRemote: true, changedSections: sectionsToPush });
        if (typeof applyAuthUI === 'function') applyAuthUI();
      } finally {
        isApplyingRemote = false;
      }
    }

    cloudRetryDelayMs = 4000;
    cloudLastSyncAt = txRes.now;
    pushSucceeded = true;
    if (!hasAnyDirtySection()) {
      updateCloudUI('synced');
    }
    return true;
  } catch (err) {
    // JANGAN hapus dirtySections agar perubahan tetap aman dan otomatis dicoba lagi saat online
    const msg = err && err.message ? err.message : 'Gagal menulis ke Firestore.';
    updateCloudUI('error', msg);
    scheduleCloudRetry();
    if (!silentIfError) {
      console.warn('Cloud push ditunda/gagal (tersimpan di antrean lokal):', msg);
    }
    return false;
  } finally {
    pushingSections.clear();
    isPushingCloud = false;
    if (pushSucceeded && hasAnyDirtySection()) {
      scheduleCloudPush({ immediateDelayMs: 60 });
    }
  }
}

async function pushDbToCloud(silentIfError) {
  return await pushSectionsToCloud(silentIfError);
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
    const prevWs = getWorkspaceId();
    const ws = sanitizeWorkspaceId(rawWs);
    localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(cfg));
    localStorage.setItem(CLOUD_WORKSPACE_KEY, ws);
    if (ws !== prevWs) {
      loadSyncMetaFromLocal(ws);
    }
    await initCloudSync();
    alert('Konfigurasi Firebase disimpan. Cek indikator status Cloud di pojok kanan atas.');
  } catch (err) {
    alert('Config tidak valid: ' + err.message);
  }
}

async function cloudPullManual() {
  if (!cloudDb) return alert('Hubungkan Firebase terlebih dahulu.');
  try {
    const legacyRef = getWorkspaceDocRef();
    const secSnaps = await Promise.all(SYNC_SECTIONS.map(sec => getDocFromServerFirst(getSectionDocRef(sec))));
    const hasAnySec = secSnaps.some(s => s.exists);
    let pulledObj = null;
    let maxUpdatedAt = 0;

    if (hasAnySec) {
      pulledObj = {};
      SYNC_SECTIONS.forEach((sec, idx) => {
        const snap = secSnaps[idx];
        if (snap.exists) {
          const p = snap.data() || {};
          pulledObj[sec] = parseSectionPayload(sec, p) ?? getDefaultEmptySection(sec);
          if (p.updatedAt && p.updatedAt > maxUpdatedAt) maxUpdatedAt = p.updatedAt;
        } else {
          pulledObj[sec] = getDefaultEmptySection(sec);
        }
      });
    } else {
      const legacySnap = await getDocFromServerFirst(legacyRef);
      if (!legacySnap.exists) return alert('Data di Cloud belum ada untuk workspace ini.');
      const payload = legacySnap.data() || {};
      if (typeof payload.dataJson !== 'string') return alert('Data di Cloud kosong / format berbeda.');
      pulledObj = JSON.parse(payload.dataJson);
      maxUpdatedAt = payload.updatedAt || 0;
    }

    if (!pulledObj || !pulledObj.proyek || !pulledObj.catatan || !pulledObj.todo || !pulledObj.selesai) {
      return alert('Struktur data di Cloud tidak valid.');
    }
    if (!confirm('Ganti data lokal saat ini dengan data terbaru dari Cloud?')) return;

    isApplyingRemote = true;
    db = pulledObj;
    if (typeof normalize === 'function') normalize();
    dirtySections = {};
    forceSections = {};
    SYNC_SECTIONS.forEach(sec => {
      cloudBaseline[sec] = syncDeepClone(db[sec]);
      lastLocalSnapshot[sec] = JSON.stringify(db[sec]);
    });
    hasCloudBaselineFromServer = true;
    saveSyncMetaToLocal();
    renderAll({ skipCloud: true, fromRemote: true });
    if (typeof applyAuthUI === 'function') applyAuthUI();
    isApplyingRemote = false;
    cloudLastSyncAt = maxUpdatedAt || Date.now();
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
  if (!confirm('Timpa seluruh data di Cloud dengan data lokal saat ini?')) return;
  SYNC_SECTIONS.forEach(sec => {
    dirtySections[sec] = true;
    forceSections[sec] = true;
    dirtyTokens[sec] = (dirtyTokens[sec] || 0) + 1;
  });
  saveSyncMetaToLocal();
  const ok = await pushSectionsToCloud(false);
  if (ok) {
    alert('Data lokal berhasil dikirim ke Cloud.');
  } else {
    alert('Gagal mengirim ke Cloud: ' + (cloudLastError || 'Periksa koneksi internet.'));
  }
}

function disconnectCloud() {
  if (!confirm('Putuskan koneksi Cloud Sync dari browser ini?\n(Data lokal di browser tetap aman.)')) return;
  clearCloudListeners();
  clearTimeout(cloudPushTimer);
  clearTimeout(cloudRetryTimer);
  cloudReady = false;
  cloudInitialSyncDone = false;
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

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  loadSyncMetaFromLocal();

  window.addEventListener('online', () => {
    if (!getSavedCloudConfig()) return;
    if (!cloudInitialSyncDone) {
      initCloudSync();
    } else if (hasAnyDirtySection() && !isPushingCloud) {
      pushSectionsToCloud(true);
    }
  });

  window.addEventListener('storage', (e) => {
    if (typeof STORAGE_KEY !== 'undefined' && e.key === STORAGE_KEY && e.newValue && !isApplyingRemote) {
      try {
        const otherDb = JSON.parse(e.newValue);
        if (!otherDb || typeof otherDb !== 'object') return;
        let changedClean = false;
        isApplyingRemote = true;
        SYNC_SECTIONS.forEach(sec => {
          if (dirtySections[sec] || pushingSections.has(sec)) return;
          if (otherDb[sec] === undefined) return;
          const normSec = safeNormalizeSection(sec, otherDb[sec]);
          if (JSON.stringify(normSec) !== JSON.stringify(db[sec])) {
            db[sec] = normSec;
            lastLocalSnapshot[sec] = JSON.stringify(normSec);
            changedClean = true;
          }
        });
        if (changedClean) {
          if (typeof normalize === 'function') normalize();
          renderAll({ skipCloud: true, fromRemote: true });
          if (typeof applyAuthUI === 'function') applyAuthUI();
        }
      } catch (err) {
      } finally {
        isApplyingRemote = false;
      }
    }
  });
}

