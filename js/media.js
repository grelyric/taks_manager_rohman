// ============================================================
// LAMPIRAN GAMBAR TERKOMPRESI (INDEXEDDB LOKAL + FIRESTORE TERPISAH)
// ============================================================
const MEDIA_IDB_NAME = 'task_manager_it_media_v1';
const MEDIA_IDB_STORE = 'images';
const MEDIA_MAX_DIM = 1024;
const MEDIA_JPEG_QUALITY = 0.72;

const mediaMemoryCache = new Map();
let mediaIdbPromise = null;

function openMediaIdb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!mediaIdbPromise) {
    mediaIdbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(MEDIA_IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const dbInst = req.result;
          if (!dbInst.objectStoreNames.contains(MEDIA_IDB_STORE)) {
            dbInst.createObjectStore(MEDIA_IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }
  return mediaIdbPromise;
}

async function saveMediaLocal(id, dataUrl) {
  mediaMemoryCache.set(id, dataUrl);
  const idb = await openMediaIdb();
  if (!idb) return;
  await new Promise((resolve) => {
    try {
      const tx = idb.transaction(MEDIA_IDB_STORE, 'readwrite');
      tx.objectStore(MEDIA_IDB_STORE).put(dataUrl, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch (e) {
      resolve();
    }
  });
}

async function getMediaLocal(id) {
  if (mediaMemoryCache.has(id)) return mediaMemoryCache.get(id);
  const idb = await openMediaIdb();
  if (!idb) return null;
  return await new Promise((resolve) => {
    try {
      const tx = idb.transaction(MEDIA_IDB_STORE, 'readonly');
      const req = tx.objectStore(MEDIA_IDB_STORE).get(id);
      req.onsuccess = () => {
        const val = req.result || null;
        if (val) mediaMemoryCache.set(id, val);
        resolve(val);
      };
      req.onerror = () => resolve(null);
    } catch (e) {
      resolve(null);
    }
  });
}

async function deleteMediaLocal(id) {
  mediaMemoryCache.delete(id);
  const idb = await openMediaIdb();
  if (!idb) return;
  await new Promise((resolve) => {
    try {
      const tx = idb.transaction(MEDIA_IDB_STORE, 'readwrite');
      tx.objectStore(MEDIA_IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch (e) {
      resolve();
    }
  });
}

function getMediaDocRef(id) {
  if (typeof cloudDb === 'undefined' || !cloudDb || typeof CLOUD_COLLECTION === 'undefined') return null;
  return cloudDb.collection(CLOUD_COLLECTION).doc('img_' + id);
}

async function saveMediaCloud(id, dataUrl) {
  const docRef = getMediaDocRef(id);
  if (!docRef || typeof cloudReady === 'undefined' || !cloudReady) return false;
  try {
    await docRef.set({
      dataUrl,
      workspace: typeof getWorkspaceId === 'function' ? getWorkspaceId() : 'default',
      createdAt: Date.now()
    });
    return true;
  } catch (e) {
    console.warn('Gagal simpan gambar ke cloud:', e);
    return false;
  }
}

async function getMediaCloud(id) {
  const docRef = getMediaDocRef(id);
  if (!docRef || typeof cloudReady === 'undefined' || !cloudReady) return null;
  try {
    const snap = await docRef.get();
    if (!snap.exists) return null;
    const dataUrl = snap.data()?.dataUrl || null;
    if (dataUrl) {
      await saveMediaLocal(id, dataUrl);
    }
    return dataUrl;
  } catch (e) {
    return null;
  }
}

async function deleteMediaCloud(id) {
  const docRef = getMediaDocRef(id);
  if (!docRef || typeof cloudReady === 'undefined' || !cloudReady) return;
  try {
    await docRef.delete();
  } catch (e) {}
}

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith('image/')) {
      return reject(new Error('File harus berupa gambar.'));
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > MEDIA_MAX_DIM || h > MEDIA_MAX_DIM) {
          if (w >= h) {
            h = Math.round((h * MEDIA_MAX_DIM) / w);
            w = MEDIA_MAX_DIM;
          } else {
            w = Math.round((w * MEDIA_MAX_DIM) / h);
            h = MEDIA_MAX_DIM;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', MEDIA_JPEG_QUALITY);
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function resolveMediaSrc(id) {
  if (!id) return null;
  const local = await getMediaLocal(id);
  if (local) return local;
  return await getMediaCloud(id);
}

function hydrateTaskThumbnails(container) {
  const root = container || document;
  const imgs = root.querySelectorAll('img[data-media-id]');
  imgs.forEach(async (imgEl) => {
    const id = imgEl.getAttribute('data-media-id');
    if (!id || imgEl.dataset.loaded === '1') return;
    const src = await resolveMediaSrc(id);
    if (src) {
      imgEl.src = src;
      imgEl.dataset.loaded = '1';
    }
  });
}

async function uploadImagesToTask(taskObj, fileList, scope, isDraft) {
  if (!taskObj || !fileList || !fileList.length) return 0;
  if (!Array.isArray(taskObj.lampiran)) taskObj.lampiran = [];
  const user = typeof getCurrentAuthUser === 'function' ? getCurrentAuthUser() : null;
  const byName = user ? user.nama : 'SPV';
  let added = 0;

  for (const file of Array.from(fileList)) {
    try {
      const dataUrl = await compressImageFile(file);
      const id = uid() + '_' + Math.random().toString(36).slice(2, 6);
      await saveMediaLocal(id, dataUrl);
      await saveMediaCloud(id, dataUrl);
      const item = {
        id,
        name: file.name || 'gambar.jpg',
        by: byName,
        byId: user ? user.id : '',
        at: Date.now(),
        scope: scope || 'spv'
      };
      if (isDraft) item.draft = true;
      taskObj.lampiran.push(item);
      added++;
    } catch (e) {
      console.warn('Skip gambar gagal:', e);
    }
  }
  return added;
}

async function removeTaskAttachment(taskObj, mediaId) {
  if (!taskObj || !Array.isArray(taskObj.lampiran)) return;
  taskObj.lampiran = taskObj.lampiran.filter(x => x.id !== mediaId);
  await deleteMediaLocal(mediaId);
  await deleteMediaCloud(mediaId);
}

function renderTaskAttachmentsStrip(taskObj, refId, canDelete, includeDrafts) {
  const rawList = Array.isArray(taskObj?.lampiran) ? taskObj.lampiran : [];
  const showDrafts = includeDrafts !== undefined
    ? !!includeDrafts
    : (typeof isSpvUser === 'function' ? !isSpvUser() : true);
  const list = showDrafts ? rawList : rawList.filter(att => !att.draft);
  if (!list.length) return '';
  const curUser = typeof getCurrentAuthUser === 'function' ? getCurrentAuthUser() : null;
  const isCompletedTask = taskObj && taskObj.status === 'main';
  return `
    <div class="task-media-strip">
      ${list.map(att => {
        const badgeTxt = att.draft ? 'Draft' : (att.scope === 'review' ? 'Review' : 'SPV');
        const isTeamOwner = !!(curUser && att.scope === 'review' && (att.byId ? att.byId === curUser.id : att.by === curUser.nama) && !isCompletedTask);
        const allowDel = !!(refId && (canDelete || att.draft || isTeamOwner));
        return `
          <div class="task-media-thumb-wrap">
            <img class="task-media-thumb" data-media-id="${esc(att.id)}" alt="${esc(att.name || 'Gambar')}"
              onclick="bukaPreviewGambar('${esc(att.id)}', '${esc(att.name || 'Lampiran')}', '${esc(att.by || '')}', ${Number(att.at || 0)})">
            <span class="task-media-tag">${badgeTxt}</span>
            ${allowDel ? `<button type="button" class="task-media-del" onclick="event.stopPropagation(); hapusLampiranTugas('${esc(refId)}', '${esc(att.id)}')" title="Hapus gambar">×</button>` : ''}
          </div>
        `;
      }).join('')}
    </div>
  `;
}

async function bukaPreviewGambar(mediaId, name, byName, atTs) {
  const modal = document.getElementById('modal-img-preview');
  const imgEl = document.getElementById('img-preview-el');
  const titleEl = document.getElementById('img-preview-title');
  const metaEl = document.getElementById('img-preview-meta');
  if (!modal || !imgEl) return;

  if (titleEl) titleEl.textContent = name || 'Preview Gambar';
  const timeTxt = atTs ? new Date(atTs).toLocaleString('id-ID') : '';
  if (metaEl) metaEl.textContent = [byName ? `Oleh: ${byName}` : '', timeTxt].filter(Boolean).join(' • ');
  imgEl.src = '';
  modal.classList.remove('hidden');

  const src = await resolveMediaSrc(mediaId);
  if (src) {
    imgEl.src = src;
  } else if (metaEl) {
    metaEl.textContent = 'Gambar belum tersedia atau sudah dihapus.';
  }
}

function tutupPreviewGambar() {
  const modal = document.getElementById('modal-img-preview');
  const imgEl = document.getElementById('img-preview-el');
  if (modal) modal.classList.add('hidden');
  if (imgEl) imgEl.src = '';
}
