// ============================================================
// PERPESANAN REAL-TIME (GRUP BESAR & CHAT PRIVAT)
// ============================================================
const CHAT_STORAGE_KEY = 'task_manager_it_chats_v1';
const CHAT_CLEARED_AT_KEY = 'task_manager_it_chat_cleared_at_v1';
const CHAT_READ_KEY_PREFIX = 'task_manager_it_chat_read_';
const CHAT_MAX_MESSAGES = 300;
const CHAT_DELETE_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 1 hari

let chatMessages = [];
let chatClearedAt = 0;
let chatActiveRoomId = 'group:all';
let chatMobilePane = 'list'; // 'list' | 'room'
let chatCloudUnsub = null;
let chatApplyingRemote = false;

function getChatRoomIdForDm(idA, idB) {
  return 'dm:' + [String(idA), String(idB)].sort().join('__');
}

function loadChatClearedAtLocal() {
  try {
    const v = Number(localStorage.getItem(CHAT_CLEARED_AT_KEY) || 0);
    return isNaN(v) ? 0 : v;
  } catch (e) {
    return 0;
  }
}

function saveChatClearedAtLocal(ts) {
  try {
    localStorage.setItem(CHAT_CLEARED_AT_KEY, String(ts || 0));
  } catch (e) {}
}

function loadChatMessagesLocal() {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function saveChatMessagesLocal(list) {
  try {
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {}
}

function getChatReadMap(userId) {
  if (!userId) return {};
  try {
    const raw = localStorage.getItem(CHAT_READ_KEY_PREFIX + userId);
    const obj = raw ? JSON.parse(raw) : {};
    return (obj && typeof obj === 'object') ? obj : {};
  } catch (e) {
    return {};
  }
}

function markChatRoomRead(roomId) {
  const user = getCurrentAuthUser();
  if (!user || !roomId) return;
  const map = getChatReadMap(user.id);
  map[roomId] = Date.now();
  try {
    localStorage.setItem(CHAT_READ_KEY_PREFIX + user.id, JSON.stringify(map));
  } catch (e) {}
  updateChatUnreadBadge();
}

function getChatRoomsForUser(user) {
  if (!user) return [];
  const rooms = [
    {
      id: 'group:all',
      type: 'group',
      title: 'Grup Tim IT (Semua)',
      subtitle: `${db.tim.length} anggota • SPV & Tim`,
      warna: '#7c9eff'
    }
  ];

  db.tim.forEach(m => {
    if (m.id === user.id) return;
    rooms.push({
      id: getChatRoomIdForDm(user.id, m.id),
      type: 'dm',
      peerId: m.id,
      title: m.nama,
      subtitle: m.role || (m.akses === 'spv' ? 'SPV' : 'Anggota Tim'),
      warna: m.warna || '#7c9eff'
    });
  });

  return rooms;
}

function isRoomVisibleToUser(roomId, user) {
  if (!user || !roomId) return false;
  if (roomId === 'group:all') return true;
  if (roomId.startsWith('dm:')) {
    const parts = roomId.slice(3).split('__');
    return parts.includes(String(user.id));
  }
  return false;
}

function canDeleteChatMessage(m, user) {
  if (!m || !user || m.deleted) return false;
  if (m.senderId !== user.id) return false;
  if (!m.createdAt) return false;
  return (Date.now() - m.createdAt) <= CHAT_DELETE_MAX_AGE_MS;
}

function getRoomMessages(roomId) {
  return chatMessages
    .filter(m => m.roomId === roomId)
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}

function getUnreadCountForRoom(roomId, user, readMap) {
  if (!user) return 0;
  const lastRead = readMap[roomId] || 0;
  return chatMessages.filter(m =>
    m.roomId === roomId &&
    !m.deleted &&
    m.senderId !== user.id &&
    (m.createdAt || 0) > lastRead
  ).length;
}

function updateChatUnreadBadge() {
  const user = getCurrentAuthUser();
  const badge = document.getElementById('chat-unread-badge');
  if (!badge) return;
  if (!user) {
    badge.classList.add('hidden');
    badge.textContent = '0';
    return;
  }
  const readMap = getChatReadMap(user.id);
  const rooms = getChatRoomsForUser(user);
  let total = 0;
  rooms.forEach(r => {
    total += getUnreadCountForRoom(r.id, user, readMap);
  });
  badge.textContent = total > 99 ? '99+' : String(total);
  badge.classList.toggle('hidden', total <= 0);
  const btn = document.getElementById('btn-chat-open');
  if (btn) btn.classList.toggle('has-unread', total > 0);
}

function isChatModalOpen() {
  const modal = document.getElementById('modal-chat');
  return !!(modal && !modal.classList.contains('hidden'));
}

function bukaModalChat(roomId) {
  const user = getCurrentAuthUser();
  if (!user) return;
  if (!chatMessages.length) {
    chatMessages = loadChatMessagesLocal();
  }
  if (roomId && isRoomVisibleToUser(roomId, user)) {
    chatActiveRoomId = roomId;
    chatMobilePane = 'room';
  } else {
    if (!isRoomVisibleToUser(chatActiveRoomId, user)) {
      chatActiveRoomId = 'group:all';
    }
    chatMobilePane = 'list';
  }
  document.getElementById('modal-chat')?.classList.remove('hidden');
  if (window.innerWidth > 768 || chatMobilePane === 'room') {
    markChatRoomRead(chatActiveRoomId);
  }
  renderChatModal();
  if (window.innerWidth > 768 || chatMobilePane === 'room') {
    setTimeout(() => document.getElementById('chat-input')?.focus(), 40);
  }
}

function tutupModalChat() {
  document.getElementById('modal-chat')?.classList.add('hidden');
}

function selectChatRoom(roomId) {
  chatActiveRoomId = roomId;
  chatMobilePane = 'room';
  markChatRoomRead(roomId);
  renderChatModal();
  setTimeout(() => document.getElementById('chat-input')?.focus(), 40);
}

function backToChatList() {
  chatMobilePane = 'list';
  renderChatModal();
}

function formatChatTime(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return '';
  }
}

function formatChatDateLabel(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const iso = `${y}-${m}-${day}`;
  if (iso === todayStr()) return 'Hari Ini';
  return formatTanggal(iso);
}

function renderChatModal() {
  const user = getCurrentAuthUser();
  const shell = document.getElementById('chat-shell');
  const sidebar = document.getElementById('chat-room-list');
  const header = document.getElementById('chat-room-header');
  const msgBox = document.getElementById('chat-messages');
  if (!user || !shell || !sidebar || !header || !msgBox) return;

  const clearBtn = document.getElementById('btn-chat-clear-all');
  if (clearBtn) {
    clearBtn.classList.toggle('hidden', typeof isSpvUser !== 'function' || !isSpvUser());
  }

  shell.classList.toggle('mobile-show-room', chatMobilePane === 'room');

  const rooms = getChatRoomsForUser(user);
  const readMap = getChatReadMap(user.id);

  sidebar.innerHTML = rooms.map(r => {
    const msgs = getRoomMessages(r.id);
    const last = msgs[msgs.length - 1];
    const unread = getUnreadCountForRoom(r.id, user, readMap);
    const isActive = r.id === chatActiveRoomId;
    const lastText = last ? (last.deleted ? 'Pesan telah dihapus' : last.text) : '';
    const preview = last
      ? `${last.senderId === user.id ? 'Anda: ' : (r.type === 'group' ? last.senderName + ': ' : '')}${lastText}`
      : r.subtitle;
    const timeStr = last ? formatChatTime(last.createdAt) : '';
    const avatarTxt = r.type === 'group' ? 'GR' : (r.title || '?').slice(0, 2).toUpperCase();
    return `
      <button type="button" class="chat-room-item ${isActive ? 'active' : ''}" onclick="selectChatRoom('${esc(r.id)}')">
        <span class="chat-avatar" style="background:${esc(r.warna)}22;color:${esc(r.warna)};border-color:${esc(r.warna)}55;">${esc(avatarTxt)}</span>
        <span class="chat-room-meta">
          <span class="chat-room-top">
            <span class="chat-room-name">${esc(r.title)}</span>
            <span class="chat-room-time">${esc(timeStr)}</span>
          </span>
          <span class="chat-room-bottom">
            <span class="chat-room-preview">${esc(preview)}</span>
            ${unread ? `<span class="chat-room-unread">${unread}</span>` : ''}
          </span>
        </span>
      </button>
    `;
  }).join('');

  const activeRoom = rooms.find(r => r.id === chatActiveRoomId) || rooms[0];
  if (!activeRoom) return;

  const avatarTxt = activeRoom.type === 'group' ? 'GR' : (activeRoom.title || '?').slice(0, 2).toUpperCase();
  header.innerHTML = `
    <button type="button" class="ghost small chat-back-btn" onclick="backToChatList()">←</button>
    <span class="chat-avatar" style="background:${esc(activeRoom.warna)}22;color:${esc(activeRoom.warna)};border-color:${esc(activeRoom.warna)}55;">${esc(avatarTxt)}</span>
    <div style="min-width:0;flex:1;">
      <div class="chat-active-title">${esc(activeRoom.title)}</div>
      <div class="chat-active-sub">${esc(activeRoom.subtitle)}</div>
    </div>
  `;

  const msgs = getRoomMessages(activeRoom.id);
  if (!msgs.length) {
    msgBox.innerHTML = `<div class="empty" style="margin:auto;">Belum ada pesan di ${esc(activeRoom.title)}. Mulai percakapan sekarang!</div>`;
    return;
  }

  let lastDateLabel = '';
  msgBox.innerHTML = msgs.map(m => {
    const isMe = m.senderId === user.id;
    const dateLabel = formatChatDateLabel(m.createdAt);
    const dateSep = dateLabel !== lastDateLabel
      ? `<div class="chat-date-sep"><span>${esc(dateLabel)}</span></div>`
      : '';
    lastDateLabel = dateLabel;
    const senderInfo = getPicInfo(m.senderId);
    const senderColor = senderInfo?.warna || '#7c9eff';
    return `
      ${dateSep}
      <div class="chat-bubble-row ${isMe ? 'me' : 'other'}">
        <div class="chat-bubble ${isMe ? 'me' : 'other'} ${m.deleted ? 'is-deleted' : ''}">
          ${(!isMe && activeRoom.type === 'group') ? `<div class="chat-sender" style="color:${esc(senderColor)};">${esc(m.senderName || 'Anggota')}</div>` : ''}
          ${m.deleted
            ? `<div class="chat-deleted-text">Pesan telah dihapus</div>`
            : `<div class="chat-text">${esc(m.text).replace(/\n/g, '<br>')}</div>`}
          <div class="chat-bubble-foot">
            ${canDeleteChatMessage(m, user) ? `<button type="button" class="chat-msg-del" onclick="hapusPesanChat('${esc(m.id)}')" title="Hapus pesan ini (maksimal 1 hari setelah dikirim)">Hapus</button>` : ''}
            <span class="chat-time">${esc(formatChatTime(m.createdAt))}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  msgBox.scrollTop = msgBox.scrollHeight;
}

async function kirimPesanChat() {
  const user = getCurrentAuthUser();
  const input = document.getElementById('chat-input');
  if (!user || !input) return;
  const text = input.value.trim();
  if (!text) return;

  if (!isRoomVisibleToUser(chatActiveRoomId, user)) {
    chatActiveRoomId = 'group:all';
  }

  const msg = {
    id: uid(),
    roomId: chatActiveRoomId,
    senderId: user.id,
    senderName: user.nama,
    text,
    createdAt: Date.now()
  };

  chatMessages.push(msg);
  if (chatMessages.length > CHAT_MAX_MESSAGES) {
    chatMessages = chatMessages.slice(-CHAT_MAX_MESSAGES);
  }
  saveChatMessagesLocal(chatMessages);
  input.value = '';
  markChatRoomRead(chatActiveRoomId);
  renderChatModal();
  await pushChatToCloud();
}

function getChatDocRef() {
  if (typeof cloudDb === 'undefined' || !cloudDb || typeof getWorkspaceId !== 'function') return null;
  return cloudDb.collection(CLOUD_COLLECTION).doc(getWorkspaceId() + '_chat');
}

async function hapusPesanChat(msgId) {
  const user = getCurrentAuthUser();
  if (!user || !msgId) return;
  const target = chatMessages.find(m => m.id === msgId && m.senderId === user.id && !m.deleted);
  if (!target) return;
  if (!canDeleteChatMessage(target, user)) {
    alert('Pesan yang sudah lebih dari 1 hari tidak dapat dihapus.');
    renderChatModal();
    return;
  }
  if (!confirm('Hapus pesan ini? Pesan akan berubah menjadi "Pesan telah dihapus".')) return;

  target.deleted = true;
  target.deletedAt = Date.now();
  target.text = '';
  saveChatMessagesLocal(chatMessages);
  updateChatUnreadBadge();
  renderChatModal();
  await pushChatToCloud();
}

function bukaModalClearChat() {
  if (typeof isSpvUser !== 'function' || !isSpvUser()) return;
  const errEl = document.getElementById('clear-chat-error');
  const pwdEl = document.getElementById('clear-chat-password');
  if (errEl) {
    errEl.textContent = '';
    errEl.classList.add('hidden');
  }
  if (pwdEl) pwdEl.value = '';
  document.getElementById('modal-clear-chat')?.classList.remove('hidden');
  setTimeout(() => pwdEl?.focus(), 40);
}

function tutupModalClearChat() {
  document.getElementById('modal-clear-chat')?.classList.add('hidden');
}

async function konfirmasiClearAllChat() {
  const user = getCurrentAuthUser();
  if (!user || typeof isSpvUser !== 'function' || !isSpvUser()) return;
  const pwdEl = document.getElementById('clear-chat-password');
  const errEl = document.getElementById('clear-chat-error');
  const pwd = (pwdEl ? pwdEl.value : '').trim();

  if (!pwd) {
    if (errEl) {
      errEl.textContent = 'Masukkan password SPV terlebih dahulu.';
      errEl.classList.remove('hidden');
    }
    pwdEl?.focus();
    return;
  }

  if (pwd !== (user.pin || '')) {
    if (errEl) {
      errEl.textContent = 'Password SPV salah. Penghapusan dibatalkan.';
      errEl.classList.remove('hidden');
    }
    pwdEl?.focus();
    return;
  }

  const now = Date.now();
  chatClearedAt = now;
  chatMessages = [];
  saveChatClearedAtLocal(chatClearedAt);
  saveChatMessagesLocal(chatMessages);
  tutupModalClearChat();
  updateChatUnreadBadge();
  if (isChatModalOpen()) renderChatModal();
  await pushChatToCloud();
  showChatNoticeToast('Chat Dibersihkan', 'Semua riwayat pesan telah dihapus oleh SPV.');
}

async function pushChatToCloud() {
  const docRef = getChatDocRef();
  if (!docRef || typeof cloudReady === 'undefined' || !cloudReady) return;
  try {
    await docRef.set({
      updatedAt: Date.now(),
      updatedBy: CLIENT_ID,
      clearedAt: chatClearedAt || 0,
      messagesJson: JSON.stringify(chatMessages.slice(-CHAT_MAX_MESSAGES))
    });
  } catch (e) {
    console.warn('Gagal kirim chat ke cloud:', e);
  }
}

function applyRemoteChatMessages(remoteList, remoteClearedAt) {
  if (!Array.isArray(remoteList)) return;
  const user = getCurrentAuthUser();
  const prevClearedAt = chatClearedAt || 0;
  const nextClearedAt = Math.max(prevClearedAt, Number(remoteClearedAt) || 0);
  const wasClearedRemotely = nextClearedAt > prevClearedAt;
  chatClearedAt = nextClearedAt;
  saveChatClearedAtLocal(chatClearedAt);

  const existingMap = new Map();
  chatMessages.forEach(m => { if (m && m.id) existingMap.set(m.id, m); });
  const newlyArrived = [];

  remoteList.forEach(m => {
    if (!m || !m.id) return;
    if ((m.createdAt || 0) <= chatClearedAt) return;
    const prev = existingMap.get(m.id);
    if (!prev && !m.deleted) {
      newlyArrived.push(m);
    }
  });

  // Gabungkan pesan lokal + remote berdasarkan id agar pesan offline & status hapus tetap sinkron
  const mergedMap = new Map();
  chatMessages.forEach(m => {
    if (m && m.id && (m.createdAt || 0) > chatClearedAt) mergedMap.set(m.id, m);
  });
  remoteList.forEach(m => {
    if (!m || !m.id || (m.createdAt || 0) <= chatClearedAt) return;
    const prev = mergedMap.get(m.id);
    if (prev && (prev.deleted || m.deleted)) {
      const deletedAt = Math.max(prev.deletedAt || 0, m.deletedAt || 0) || Date.now();
      mergedMap.set(m.id, { ...prev, ...m, deleted: true, deletedAt, text: '' });
    } else {
      mergedMap.set(m.id, m);
    }
  });

  chatMessages = Array.from(mergedMap.values())
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
    .slice(-CHAT_MAX_MESSAGES);

  saveChatMessagesLocal(chatMessages);

  if (wasClearedRemotely && user) {
    showChatNoticeToast('Chat Dibersihkan', 'Semua riwayat pesan telah dibersihkan oleh SPV.');
  }

  if (user && newlyArrived.length) {
    const visibleNew = newlyArrived.filter(m =>
      m.senderId !== user.id && isRoomVisibleToUser(m.roomId, user)
    );
    if (visibleNew.length) {
      const latest = visibleNew[visibleNew.length - 1];
      const openSameRoom = isChatModalOpen() &&
        chatActiveRoomId === latest.roomId &&
        (window.innerWidth > 768 || chatMobilePane === 'room');

      if (openSameRoom) {
        markChatRoomRead(latest.roomId);
        if (typeof playNotifSound === 'function') playNotifSound('chat');
      } else {
        showChatToast(latest);
      }
    }
  }

  updateChatUnreadBadge();
  if (isChatModalOpen()) {
    renderChatModal();
  }
}

function initChatCloudSync() {
  const docRef = getChatDocRef();
  if (!docRef) return;
  if (chatCloudUnsub) {
    chatCloudUnsub();
    chatCloudUnsub = null;
  }

  chatCloudUnsub = docRef.onSnapshot((snap) => {
    if (!snap.exists) {
      if (chatMessages.length) pushChatToCloud();
      return;
    }
    const payload = snap.data() || {};
    if (payload.updatedBy === CLIENT_ID) return;
    if (typeof payload.messagesJson === 'string') {
      try {
        const parsed = JSON.parse(payload.messagesJson);
        chatApplyingRemote = true;
        applyRemoteChatMessages(parsed, payload.clearedAt || 0);
      } catch (e) {
        console.warn('Gagal parse chat cloud:', e);
      } finally {
        chatApplyingRemote = false;
      }
    }
  }, (err) => {
    console.warn('Chat listener error:', err);
  });
}

function refreshChatAuthState() {
  chatClearedAt = loadChatClearedAtLocal();
  chatMessages = loadChatMessagesLocal().filter(m => (m.createdAt || 0) > chatClearedAt);
  updateChatUnreadBadge();
  if (isChatModalOpen()) {
    renderChatModal();
  }
}

let chatToastTimer = null;

function showChatNoticeToast(title, bodyText) {
  if (typeof document === 'undefined' || !document.body) return;
  let toast = document.getElementById('chat-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'chat-toast';
    toast.className = 'chat-toast hidden';
    document.body.appendChild(toast);
  }
  toast.innerHTML = `
    <div class="chat-toast-body" onclick="tutupChatToast();">
      <div class="chat-toast-title">${esc(title)}</div>
      <div class="chat-toast-text">${esc(bodyText)}</div>
    </div>
    <button type="button" class="chat-toast-close" onclick="tutupChatToast()" title="Tutup">×</button>
  `;
  toast.classList.remove('hidden');
  if (typeof playNotifSound === 'function') playNotifSound('task');
  if (chatToastTimer) clearTimeout(chatToastTimer);
  chatToastTimer = setTimeout(tutupChatToast, 6000);
}

function showChatToast(msg) {
  if (!msg || typeof document === 'undefined' || !document.body) return;
  let toast = document.getElementById('chat-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'chat-toast';
    toast.className = 'chat-toast hidden';
    document.body.appendChild(toast);
  }
  const isGroup = msg.roomId === 'group:all';
  const title = isGroup ? `Grup Tim IT — ${msg.senderName}` : `Pesan Privat dari ${msg.senderName}`;
  toast.innerHTML = `
    <div class="chat-toast-body" onclick="bukaModalChat('${esc(msg.roomId)}'); tutupChatToast();">
      <div class="chat-toast-title">${esc(title)}</div>
      <div class="chat-toast-text">${esc(msg.text)}</div>
    </div>
    <button type="button" class="chat-toast-close" onclick="tutupChatToast()" title="Tutup">×</button>
  `;
  toast.classList.remove('hidden');
  if (typeof playNotifSound === 'function') playNotifSound('chat');
  if (chatToastTimer) clearTimeout(chatToastTimer);
  chatToastTimer = setTimeout(tutupChatToast, 7000);
}

function tutupChatToast() {
  if (chatToastTimer) {
    clearTimeout(chatToastTimer);
    chatToastTimer = null;
  }
  document.getElementById('chat-toast')?.classList.add('hidden');
}

window.addEventListener('storage', (e) => {
  if ((e.key === CHAT_STORAGE_KEY || e.key === CHAT_CLEARED_AT_KEY) && !chatApplyingRemote) {
    try {
      const remoteClearedAt = loadChatClearedAtLocal();
      const remoteList = loadChatMessagesLocal();
      applyRemoteChatMessages(remoteList, remoteClearedAt);
    } catch (err) {}
  }
});
