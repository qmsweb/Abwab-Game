/* ============================================================
   أبواب — وضع الغرف الفردي (أونلاين) عبر Supabase
   كل الكتابة عبر RPC، والأدوار والمقاعد ثابتة من الخادم.
   ============================================================ */
(function () {
  'use strict';

  const SUPABASE_URL = 'https://veydmfljebzqwrolvuhe.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_oXDBwGE8QOVhj1sNsjK_rQ_hBva9IPm';

  const NAME_KEY = 'abwab.live.name.v1';
  const CODE_KEY = 'abwab.live.code.v1';
  const SESSION_KEY = 'abwab.live.session.v1';
  const CLOCK_KEY = 'abwab.live.clock.v1';
  const DOORS_KEY = 'abwab.live.lobbydoors.v1';
  const MAX_PLAYERS = 4;
  const MIN_BOARD_DOORS = 2;
  const MAX_BOARD_DOORS = 8;
  const BOARD_DOORS = MAX_BOARD_DOORS;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const ERROR_MESSAGES = {
    AUTH_REQUIRED: 'تعذّر التحقق من هويتك. أعد المحاولة.',
    NAME_REQUIRED: 'اكتب اسمك أولًا.',
    ROOM_NOT_FOUND: 'الرمز غير صحيح',
    ROOM_FULL: 'الغرفة ممتلئة',
    ROOM_STARTED: 'اللعبة بدأت بالفعل',
    ALREADY_STARTED: 'اللعبة بدأت بالفعل',
    NEED_TWO_PLAYERS: 'تحتاج اللعبة إلى لاعبين اثنين على الأقل.',
    BAD_BOARD: 'تعذّر تجهيز اللوحة. أعد المحاولة.',
    HOST_ONLY: 'هذا الإجراء للمضيف فقط.',
    NOT_MEMBER: 'أنت لست عضوًا في هذه الغرفة.',
    NOT_YOUR_SLOT: 'هذه الخانة ليست لك.',
    NOT_YOUR_TURN: 'ليس دورك الآن.',
    SLOT_NOT_IDLE: 'هذه الخانة لعبت بالفعل.',
    ANOTHER_OPEN: 'هناك سؤال مفتوح بالفعل.',
    NOT_OPEN: 'السؤال غير مفتوح.',
    TOO_EARLY: 'انتظر انتهاء العدّاد أولًا.',
    NOT_REVEALED: 'لم تُكشف الإجابة بعد.',
    ALREADY_SCORED: 'تم احتساب هذه الجولة بالفعل.',
    NOT_PLAYING: 'اللعبة ليست قيد التشغيل الآن.',
    SLOT_NOT_FOUND: 'الخانة غير موجودة.',
    CODE_FAILED: 'تعذّر إنشاء رمز الغرفة. أعد المحاولة.',
    ACCOUNT_REQUIRED: 'إنشاء الغرفة يتطلب الدخول بحساب مخوَّل.',
    LOGIN_FAILED: 'اسم المستخدم أو كلمة المرور غير صحيحة.'
  };

  const STATE_LABELS = {
    open: 'مفتوحة',
    revealed: 'مكشوفة',
    skipped: 'ملغاة'
  };

  let client = null;
  let user = null;
  let authPromise = null;

  let hostAccount = null;
  let accountUser = '';
  let accountBusy = false;
  let accountReadyPromise = null;

  let session = null; /* { roomId, playerId, code } */
  let room = null;
  let players = [];
  let board = [];
  let me = null;

  let activeChannel = null;
  let channelRoomId = null;
  let reloadTimer = null;
  let reloadSeq = 0;
  let rpcBusy = false;

  let inLive = false;
  let enterInFlight = false;
  let enterToken = 0;
  let tickHandle = null;

  let serverOffsetMs = 0;
  let hasServerOffset = false;

  let activeSlotId = null;
  let resultSlotId = null;
  let pendingResultSlotId = null;
  let dismissedResults = new Set();
  let lastSeenOpenId = null;
  let recordedOpenSlotId = null;
  let roomQuestionsRequested = new Set();
  let roomDoorsRequested = new Set();
  const remoteDoors = new Map();

  let overlayViewKey = null;

  let playerName = '';
  let playerCode = '';
  let loginNotice = '';
  let lobbyDoors = [];

  let initialized = false;
  let liveScreen = null;
  let liveContent = null;
  let liveOverlay = null;
  let liveModal = null;
  let liveCloseRoomBtn = null;

  /* ===== أدوات عامة ===== */
  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function makeIcon(name) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', '#i-' + name);
    svg.appendChild(use);
    return svg;
  }

  function formatNumber(value) {
    return Number(value || 0).toLocaleString('en-US');
  }

  function formatCountdown(totalSeconds) {
    const total = Math.max(0, Math.floor(totalSeconds));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
  }

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      if (value == null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    } catch (err) {
      /* التخزين غير متاح */
    }
  }

  function readOffset() {
    const raw = readStorage(CLOCK_KEY);
    if (raw == null || raw === '') return 0;
    const value = Number(raw);
    return Number.isFinite(value) ? value : 0;
  }

  function applyServerNow(serverNow) {
    const ts = Date.parse(serverNow);
    if (!Number.isFinite(ts)) return;
    serverOffsetMs = ts - Date.now();
    hasServerOffset = true;
    writeStorage(CLOCK_KEY, String(Math.round(serverOffsetMs)));
  }

  function serverNow() {
    return Date.now() + serverOffsetMs;
  }

  function readStoredName() {
    const raw = readStorage(NAME_KEY);
    return raw ? String(raw).slice(0, 24) : '';
  }

  function writeStoredName(name) {
    writeStorage(NAME_KEY, name ? String(name).slice(0, 24) : null);
  }

  function readStoredCode() {
    const raw = readStorage(CODE_KEY);
    return raw ? String(raw).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) : '';
  }

  function writeStoredCode(code) {
    writeStorage(CODE_KEY, code ? String(code) : null);
  }

  function readSavedSession() {
    const raw = readStorage(SESSION_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      if (typeof parsed.roomId !== 'string' || typeof parsed.playerId !== 'string') return null;
      return {
        roomId: parsed.roomId,
        playerId: parsed.playerId,
        code: typeof parsed.code === 'string' ? parsed.code : ''
      };
    } catch (err) {
      return null;
    }
  }

  function saveSession(next) {
    if (!next) return;
    writeStorage(SESSION_KEY, JSON.stringify({
      roomId: next.roomId,
      playerId: next.playerId,
      code: next.code || ''
    }));
  }

  function clearSavedSession() {
    writeStorage(SESSION_KEY, null);
  }

  function doorsList() {
    try {
      if (window.JEEM_CORE && typeof window.JEEM_CORE.doors === 'function') {
        return window.JEEM_CORE.doors() || [];
      }
    } catch (err) {
      /* تجاهل */
    }
    return Array.isArray(window.JEEM_DOORS) ? window.JEEM_DOORS.slice() : [];
  }

  function defaultLobbyDoors() {
    return doorsList().slice(0, BOARD_DOORS).map(function (door) { return door.id; });
  }

  function readStoredLobbyDoors() {
    const doors = doorsList();
    const valid = new Set(doors.map(function (door) { return door.id; }));
    const raw = readStorage(DOORS_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const picked = parsed.filter(function (id, index, arr) {
            return typeof id === 'string' && valid.has(id) && arr.indexOf(id) === index;
          }).slice(0, BOARD_DOORS);
          if (picked.length) {
            return doors.map(function (door) { return door.id; })
              .filter(function (id) { return picked.indexOf(id) > -1; });
          }
        }
      } catch (err) {
        /* تجاهل */
      }
    }
    return defaultLobbyDoors();
  }

  function writeStoredLobbyDoors(list) {
    writeStorage(DOORS_KEY, JSON.stringify(list || []));
  }

  function isLiveHash() {
    const path = String(window.location.hash || '').replace(/^#/, '');
    const parts = path.split('/').filter(Boolean);
    const head = String(parts[0] || '').toLowerCase();
    return head === 'live';
  }

  function getClient() {
    if (client) return client;
    if (!window.supabase || typeof window.supabase.createClient !== 'function') return null;
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    return client;
  }

  function ensureAuth() {
    if (!client) return Promise.reject(new Error('NO_CLIENT'));
    if (user) return Promise.resolve(user);
    if (authPromise) return authPromise;
    authPromise = (async function () {
      const current = await client.auth.getSession();
      if (current.error) throw current.error;
      let sess = current.data && current.data.session;
      if (!sess || !sess.user) {
        const anon = await client.auth.signInAnonymously();
        if (anon.error) throw anon.error;
        sess = anon.data && anon.data.session;
      }
      if (!sess || !sess.user) throw new Error('AUTH_REQUIRED');
      user = sess.user;
      return user;
    })().catch(function (err) {
      authPromise = null;
      throw err;
    });
    return authPromise;
  }

  /* ===== حساب المضيف ===== */
  function syncAccount() {
    const api = window.JEEM_ACCOUNT;
    hostAccount = api && typeof api.me === 'function' ? api.me() : null;
    return hostAccount;
  }

  function canHostAccount() {
    return !!(hostAccount && hostAccount.can_host);
  }

  function setupAccount() {
    const api = window.JEEM_ACCOUNT;
    hostAccount = api && typeof api.me === 'function' ? api.me() : null;
    if (!api || !api.ready || typeof api.ready.then !== 'function') {
      return;
    }
    accountReadyPromise = Promise.resolve(api.ready).then(
      function () {
        syncAccount();
        if (inLive && !enterInFlight) renderApp();
        return hostAccount;
      },
      function (err) {
        console.warn('[أبواب] تعذّر تجهيز حساب المضيف:', err);
        syncAccount();
        if (inLive && !enterInFlight) renderApp();
        return hostAccount;
      }
    );
  }

  function waitAccountReady() {
    if (!accountReadyPromise) {
      syncAccount();
      return Promise.resolve(hostAccount);
    }
    return accountReadyPromise.then(function (account) {
      syncAccount();
      return account;
    }, function () {
      syncAccount();
      return hostAccount;
    });
  }

  /* ===== الأخطاء ===== */
  function errorCode(err) {
    const raw = String(err && (err.message || err.error_description || err) || '');
    const codes = Object.keys(ERROR_MESSAGES);
    for (let i = 0; i < codes.length; i += 1) {
      if (raw.indexOf(codes[i]) > -1) return codes[i];
    }
    return '';
  }

  function arabicError(err) {
    const code = errorCode(err);
    if (code) return ERROR_MESSAGES[code];
    const msg = String(err && err.message || '');
    if (/failed to fetch|networkerror|load failed|network request failed/i.test(msg)) {
      return 'تعذّر الاتصال بالخادم. تحقّق من الإنترنت وأعد المحاولة.';
    }
    if (/NO_CLIENT/i.test(msg)) return 'تعذّر تحميل مكتبة الاتصال.';
    const detail = String((err && (err.code || err.message)) || '').trim();
    return detail
      ? 'حدث خطأ غير متوقع (' + detail + '). أعد المحاولة.'
      : 'حدث خطأ غير متوقع. أعد المحاولة.';
  }

  /* ===== تنبيه ===== */
  let toastTimer = null;
  function showToast(message) {
    const toastEl = $('#toast');
    const toastText = $('#toastText');
    if (!toastEl || !toastText) return;
    toastText.textContent = message;
    window.clearTimeout(toastTimer);
    toastEl.hidden = false;
    window.requestAnimationFrame(function () {
      toastEl.classList.add('is-open');
    });
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove('is-open');
      window.setTimeout(function () {
        if (!toastEl.classList.contains('is-open')) toastEl.hidden = true;
      }, 200);
    }, 3800);
  }

  /* ===== حالة الغرفة ===== */
  function isHost() {
    return !!(room && me && room.host_player === me.id);
  }

  function playerBySeat(seat) {
    return players.find(function (p) { return p.seat === Number(seat); }) || null;
  }

  function playerNameBySeat(seat) {
    const p = playerBySeat(seat);
    return p ? p.name : ('لاعب ' + seat);
  }

  function doorMeta(id) {
    const found = doorsList().find(function (door) { return door.id === id; });
    if (found) return found;
    const remote = remoteDoors.get(id);
    if (remote) return remote;
    return { id: id, name: id || 'باب', desc: '', icon: 'general', levels: [100, 200, 300, 400] };
  }

  function getQuestionSafe(id) {
    let q = null;
    try {
      if (window.JEEM_CORE && typeof window.JEEM_CORE.getQuestion === 'function') {
        q = window.JEEM_CORE.getQuestion(id);
      }
    } catch (err) {
      q = null;
    }
    if (q && typeof q === 'object') return q;
    return {
      id: String(id || ''),
      type: 'text',
      question: 'السؤال غير متوفر على هذا الجهاز.',
      answer: '—',
      hint: ''
    };
  }

  function resetRoomState() {
    reloadSeq += 1;
    if (reloadTimer) {
      window.clearTimeout(reloadTimer);
      reloadTimer = null;
    }
    activeSlotId = null;
    resultSlotId = null;
    pendingResultSlotId = null;
    dismissedResults = new Set();
    lastSeenOpenId = null;
    recordedOpenSlotId = null;
    overlayViewKey = null;
    stopMediaPlayback();
    if (liveOverlay) liveOverlay.hidden = true;
    if (liveModal) liveModal.replaceChildren();
  }

  function handleLostRoom(message) {
    clearSavedSession();
    session = null;
    resetRoomState();
    unsubscribeRoom();
    room = null;
    players = [];
    board = [];
    me = null;
    loginNotice = message || 'انتهت الغرفة أو لم تعد عضوًا فيها.';
    if (inLive) renderApp();
    if (message) showToast(message);
  }

  /* ===== Supabase: القراءة والاستماع ===== */
  async function fetchRoomData(roomId) {
    const results = await Promise.all([
      client.from('abwab_rooms').select('*').eq('id', roomId).maybeSingle(),
      client.from('abwab_players').select('*').eq('room_id', roomId).order('seat', { ascending: true }),
      client.from('abwab_board').select('*').eq('room_id', roomId).order('created_at', { ascending: true })
    ]);
    const roomRes = results[0];
    const playersRes = results[1];
    const boardRes = results[2];
    if (roomRes.error) throw roomRes.error;
    if (playersRes.error) throw playersRes.error;
    if (boardRes.error) throw boardRes.error;
    return {
      room: roomRes.data || null,
      players: playersRes.data || [],
      board: boardRes.data || []
    };
  }

  async function ensureRoomQuestions(roomId, slots) {
    if (!client || !roomId || !Array.isArray(slots) || !slots.length) return;
    if (!window.JEEM_CORE ||
        typeof window.JEEM_CORE.getQuestion !== 'function' ||
        typeof window.JEEM_CORE.registerQuestions !== 'function') return;
    const missing = slots.some(function (slot) {
      if (!slot || !slot.question_id) return false;
      try {
        return !window.JEEM_CORE.getQuestion(slot.question_id);
      } catch (err) {
        return false;
      }
    });
    if (!missing || roomQuestionsRequested.has(roomId)) return;
    roomQuestionsRequested.add(roomId);
    try {
      const result = await client.rpc('abwab_room_questions', { p_room: roomId });
      if (result.error) throw result.error;
      if (Array.isArray(result.data)) {
        window.JEEM_CORE.registerQuestions(result.data);
      }
      if (inLive && session && session.roomId === roomId) {
        overlayViewKey = null;
        renderApp();
      }
    } catch (err) {
      console.warn('[أبواب] تعذّر جلب أسئلة الغرفة:', err);
    }
  }

  async function ensureRoomDoors(roomId, doorIds) {
    if (!client || !roomId || !Array.isArray(doorIds)) return;
    const missing = doorIds.some(function (id) {
      return id && !remoteDoors.has(id);
    });
    if (!missing || roomDoorsRequested.has(roomId)) return;
    roomDoorsRequested.add(roomId);
    try {
      const result = await client.rpc('abwab_room_doors', { p_room: roomId });
      if (result.error) throw result.error;
      if (Array.isArray(result.data)) {
        result.data.forEach(function (door) {
          if (door && door.id && !remoteDoors.has(door.id)) {
            remoteDoors.set(door.id, door);
          }
        });
      }
      if (inLive && session && session.roomId === roomId) {
        overlayViewKey = null;
        renderApp();
      }
    } catch (err) {
      console.warn('[أبواب] تعذّر جلب أبواب الغرفة:', err);
    }
  }

  function scheduleReload() {
    if (!session) return;
    if (reloadTimer) window.clearTimeout(reloadTimer);
    reloadTimer = window.setTimeout(function () {
      reloadTimer = null;
      reloadRoom(true);
    }, 400);
  }

  function unsubscribeRoom() {
    if (activeChannel && client) {
      try {
        client.removeChannel(activeChannel);
      } catch (err) {
        /* تجاهل */
      }
    }
    activeChannel = null;
    channelRoomId = null;
  }

  function subscribeRoom(roomId) {
    if (!client) return;
    unsubscribeRoom();
    channelRoomId = roomId;
    const roomFilter = 'room_id=eq.' + roomId;
    const onChange = function () { scheduleReload(); };
    const ch = client.channel('room:' + roomId);
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'abwab_rooms', filter: 'id=eq.' + roomId }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'abwab_players', filter: roomFilter }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'abwab_board', filter: roomFilter }, onChange)
      .subscribe(function (status) {
        if (status !== 'CHANNEL_ERROR' && status !== 'TIMED_OUT') return;
        if (!session || session.roomId !== roomId || !inLive) return;
        window.setTimeout(function () {
          if (!inLive || !session || session.roomId !== roomId) return;
          if (activeChannel === ch || !activeChannel) subscribeRoom(roomId);
        }, 2500);
      });
    activeChannel = ch;
  }

  async function reloadRoom(silent) {
    if (!session || !client) return false;
    const roomId = session.roomId;
    const seq = ++reloadSeq;
    try {
      const data = await fetchRoomData(roomId);
      if (seq !== reloadSeq) return false;
      if (!data.room) {
        handleLostRoom('انتهت الغرفة أو لم تعد عضوًا فيها.');
        return false;
      }
      applyRoomData(data, roomId);
      return true;
    } catch (err) {
      if (seq !== reloadSeq) return false;
      if (errorCode(err) === 'ROOM_NOT_FOUND') {
        handleLostRoom('انتهت الغرفة أو لم تعد عضوًا فيها.');
        return false;
      }
      if (!silent) showToast(arabicError(err));
      else console.warn('[أبواب] تعذّر تحديث الغرفة:', err);
      return false;
    }
  }

  function applyRoomData(data, roomId) {
    if (!session || session.roomId !== roomId) return;

    const nextMe = data.players.find(function (p) {
      return (user && p.user_id === user.id) || p.id === session.playerId;
    }) || null;
    if (!nextMe) {
      handleLostRoom('انتهت الغرفة أو لم تعد عضوًا فيها.');
      return;
    }

    if (nextMe.id !== session.playerId || data.room.code !== session.code) {
      session.playerId = nextMe.id;
      session.code = data.room.code || session.code;
      saveSession(session);
    }

    const status = data.room.status;
    const prevActiveId = activeSlotId;
    const openSlot = status === 'playing'
      ? data.board.find(function (s) { return s.state === 'open'; }) || null
      : null;
    const revealedSlot = status === 'playing'
      ? data.board.find(function (s) { return s.state === 'revealed'; }) || null
      : null;
    const nextActive = openSlot || revealedSlot || null;

    if (nextActive) {
      activeSlotId = nextActive.id;
      resultSlotId = null;
      pendingResultSlotId = null;

      if (nextActive.state === 'open' && nextActive.id !== lastSeenOpenId) {
        lastSeenOpenId = nextActive.id;
        if (!hasServerOffset && nextActive.opened_at) {
          const opened = Date.parse(nextActive.opened_at);
          if (Number.isFinite(opened)) {
            serverOffsetMs = opened - Date.now();
            hasServerOffset = true;
            writeStorage(CLOCK_KEY, String(Math.round(serverOffsetMs)));
          }
        }
      }

      if (nextActive.state === 'open' && nextActive.id !== recordedOpenSlotId) {
        recordedOpenSlotId = nextActive.id;
        try {
          if (window.JEEM_CORE && typeof window.JEEM_CORE.recordShown === 'function') {
            window.JEEM_CORE.recordShown(nextActive.question_id);
          }
        } catch (err) {
          /* تجاهل سجل الظهور */
        }
      }
    } else {
      const candidates = [prevActiveId, pendingResultSlotId].filter(Boolean);
      let scoredId = null;
      candidates.forEach(function (id) {
        if (scoredId) return;
        const slot = data.board.find(function (s) { return s.id === id; });
        if (slot && slot.state === 'scored' && !dismissedResults.has(id)) scoredId = id;
      });

      if (scoredId) {
        resultSlotId = scoredId;
        activeSlotId = null;
      } else {
        activeSlotId = null;
        if (resultSlotId) {
          const still = data.board.find(function (s) { return s.id === resultSlotId; });
          if (!still || still.state !== 'scored' || dismissedResults.has(resultSlotId)) {
            resultSlotId = null;
          }
        }
      }
      pendingResultSlotId = null;
    }

    room = data.room;
    players = data.players.slice().sort(function (a, b) { return a.seat - b.seat; });
    board = data.board;
    me = nextMe;
    loginNotice = '';

    renderApp();
    ensureRoomQuestions(roomId, board);
    ensureRoomDoors(roomId, board.map(function (s) { return s.door_id; }));
  }

  /* ===== الدخول والخروج من شاشة الغرف ===== */
  async function enterLive() {
    if (!liveScreen) return;
    inLive = true;
    ensureTickTimer();
    renderHeader();
    if (!client) {
      renderMissingClient();
      return;
    }
    if (enterInFlight) return;
    if (session && room && me) {
      await waitAccountReady();
      if (!inLive) return;
      await reloadRoom(true);
      return;
    }
    enterInFlight = true;
    const token = ++enterToken;
    renderLoading();
    try {
      await waitAccountReady();
      if (!inLive || token !== enterToken) return;
      await ensureAuth();
      if (!inLive || token !== enterToken) return;

      const saved = readSavedSession();
      if (saved) {
        const data = await fetchRoomData(saved.roomId);
        if (!inLive || token !== enterToken) return;
        const membership = data.players.find(function (p) {
          return (user && p.user_id === user.id) || p.id === saved.playerId;
        });
        if (!data.room || !membership) {
          clearSavedSession();
          session = null;
          resetRoomState();
          loginNotice = 'انتهت الغرفة أو لم تعد عضوًا فيها.';
          renderApp();
          return;
        }
        session = {
          roomId: data.room.id,
          playerId: membership.id,
          code: data.room.code || saved.code
        };
        saveSession(session);
        applyRoomData(data, data.room.id);
        if (session && session.roomId === data.room.id) subscribeRoom(data.room.id);
      } else {
        session = null;
        renderApp();
      }
    } catch (err) {
      if (!inLive || token !== enterToken) return;
      loginNotice = arabicError(err);
      renderApp();
      showToast(loginNotice);
    } finally {
      if (token === enterToken) enterInFlight = false;
    }
  }

  function leaveLive() {
    if (!inLive && !enterInFlight) return;
    inLive = false;
    enterToken += 1;
    enterInFlight = false;
    stopTickTimer();
    unsubscribeRoom();
    session = null;
    resetRoomState();
    room = null;
    players = [];
    board = [];
    me = null;
    loginNotice = '';
  }

  /* ===== عمليات RPC ===== */
  function enterRoomSession(roomRow, playerRow) {
    unsubscribeRoom();
    resetRoomState();
    session = {
      roomId: roomRow.id,
      playerId: playerRow.id,
      code: roomRow.code
    };
    saveSession(session);
    loginNotice = '';
    playerCode = '';
    writeStoredCode('');
    room = roomRow;
    me = playerRow;
    players = [playerRow];
    board = [];
    subscribeRoom(roomRow.id);
    renderApp();
  }

  async function accountLogin() {
    if (rpcBusy || accountBusy) return;
    const userInput = $('#liveAccountUser');
    const passInput = $('#liveAccountPass');
    const username = String(userInput ? userInput.value : accountUser).trim();
    const password = String(passInput ? passInput.value : '');
    accountUser = username;
    const api = window.JEEM_ACCOUNT;
    if (!api || typeof api.login !== 'function') {
      loginNotice = arabicError(new Error('NO_CLIENT'));
      renderApp();
      return;
    }
    accountBusy = true;
    loginNotice = '';
    renderApp();
    try {
      const account = await api.login(username, password);
      hostAccount = account || (typeof api.me === 'function' ? api.me() : null);
      accountUser = '';
      accountBusy = false;
      loginNotice = '';
      renderApp();
      showToast('تم تسجيل الدخول');
    } catch (err) {
      accountBusy = false;
      loginNotice = arabicError(err);
      renderApp();
      const freshPass = $('#liveAccountPass');
      if (freshPass) freshPass.value = '';
    }
  }

  function accountLogout() {
    const api = window.JEEM_ACCOUNT;
    if (api && typeof api.logout === 'function') api.logout();
  }

  async function createRoom() {
    if (rpcBusy || !client) return;
    if (!canHostAccount()) {
      loginNotice = ERROR_MESSAGES.ACCOUNT_REQUIRED;
      renderApp();
      showToast(loginNotice);
      return;
    }
    const input = $('#liveNameInput');
    const rawName = input ? input.value : playerName;
    const name = String(rawName || '').replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!name) {
      loginNotice = ERROR_MESSAGES.NAME_REQUIRED;
      renderApp();
      showToast(loginNotice);
      return;
    }
    playerName = name;
    writeStoredName(name);
    rpcBusy = true;
    try {
      await ensureAuth();
      const result = await client.rpc('abwab_create_room', {
        p_name: name,
        p_door_ids: lobbyDoors.slice()
      });
      if (result.error) throw result.error;
      const data = result.data;
      if (!data || !data.room || !data.player) throw new Error('BAD_BOARD');
      enterRoomSession(data.room, data.player);
      await reloadRoom();
    } catch (err) {
      loginNotice = arabicError(err);
      renderApp();
      showToast(loginNotice);
    } finally {
      rpcBusy = false;
      renderApp();
    }
  }

  async function joinRoom() {
    if (rpcBusy || !client) return;
    const nameInput = $('#liveNameInput');
    const codeInput = $('#liveCodeInput');
    const rawName = nameInput ? nameInput.value : playerName;
    const name = String(rawName || '').replace(/\s+/g, ' ').trim().slice(0, 24);
    const code = String(codeInput ? codeInput.value : playerCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6);
    if (!name) {
      loginNotice = ERROR_MESSAGES.NAME_REQUIRED;
      renderApp();
      showToast(loginNotice);
      return;
    }
    playerName = name;
    writeStoredName(name);
    playerCode = code;
    writeStoredCode(code);
    if (code.length !== 6) {
      loginNotice = ERROR_MESSAGES.ROOM_NOT_FOUND;
      renderApp();
      showToast(loginNotice);
      return;
    }
    rpcBusy = true;
    try {
      await ensureAuth();
      const result = await client.rpc('abwab_join_room', {
        p_code: code,
        p_name: name
      });
      if (result.error) throw result.error;
      const data = result.data;
      if (!data || !data.room || !data.player) throw new Error('ROOM_NOT_FOUND');
      enterRoomSession(data.room, data.player);
      await reloadRoom();
    } catch (err) {
      loginNotice = arabicError(err);
      renderApp();
      showToast(loginNotice);
    } finally {
      rpcBusy = false;
      renderApp();
    }
  }

  function toggleLobbyDoor(id) {
    if (!isHost() || !room || room.status !== 'lobby') return;
    const doors = doorsList();
    if (!doors.some(function (door) { return door.id === id; })) return;
    const index = lobbyDoors.indexOf(id);
    if (index > -1) {
      lobbyDoors.splice(index, 1);
    } else {
      if (lobbyDoors.length >= MAX_BOARD_DOORS) {
        showToast('يمكن اختيار من 2 إلى 8 أبواب فقط.');
        return;
      }
      lobbyDoors.push(id);
    }
    lobbyDoors = doors.map(function (door) { return door.id; })
      .filter(function (doorId) { return lobbyDoors.indexOf(doorId) > -1; });
    writeStoredLobbyDoors(lobbyDoors);
    renderApp();
  }

  async function startRoomGame() {
    if (rpcBusy || !client || !room || !me) return;
    if (!isHost()) {
      showToast(ERROR_MESSAGES.HOST_ONLY);
      return;
    }
    if (room.status !== 'lobby') {
      showToast(ERROR_MESSAGES.ALREADY_STARTED);
      return;
    }
    if (players.length < 2) {
      showToast(ERROR_MESSAGES.NEED_TWO_PLAYERS);
      return;
    }
    if (lobbyDoors.length < MIN_BOARD_DOORS || lobbyDoors.length > MAX_BOARD_DOORS) {
      showToast('اختر من 2 إلى 8 أبواب لبدء اللعبة.');
      return;
    }
    if (!window.JEEM_CORE || typeof window.JEEM_CORE.pickSlots !== 'function') {
      showToast('تعذّر تحميل محرك الأسئلة.');
      return;
    }

    const doors = doorsList();
    const doorIds = doors.map(function (door) { return door.id; })
      .filter(function (id) { return lobbyDoors.indexOf(id) > -1; });
    if (doorIds.length < MIN_BOARD_DOORS || doorIds.length > MAX_BOARD_DOORS) {
      showToast('تعذّر العثور على الأبواب المختارة. أعد الاختيار.');
      return;
    }

    const seats = players.map(function (p) { return p.seat; }).sort(function (a, b) { return a - b; });
    const slots = window.JEEM_CORE.pickSlots(doorIds, seats);
    if (!Array.isArray(slots) || slots.length !== seats.length * doorIds.length * 4) {
      showToast('تعذّر تجهيز اللوحة: بنك الأسئلة غير كافٍ.');
      return;
    }
    const payload = slots.map(function (slot) {
      return {
        door_id: slot.door_id,
        level: slot.level,
        points: slot.points,
        seat: slot.seat,
        question_id: slot.question_id
      };
    });

    rpcBusy = true;
    renderApp();
    try {
      const result = await client.rpc('abwab_start_game', {
        p_room: room.id,
        p_board: payload
      });
      if (result.error) throw result.error;
      await reloadRoom();
    } catch (err) {
      showToast(arabicError(err));
    } finally {
      rpcBusy = false;
      renderApp();
    }
  }

  async function openSlotById(slotId) {
    if (rpcBusy || !client) return;
    const slot = board.find(function (s) { return s.id === slotId; });
    if (!slot || !room || !me) return;
    if (room.status !== 'playing' || slot.state !== 'idle') return;
    if (slot.seat !== me.seat || room.current_seat !== slot.seat) return;

    rpcBusy = true;
    try {
      const result = await client.rpc('abwab_open_slot', { p_slot: slotId });
      if (result.error) throw result.error;
      const data = result.data || {};
      if (data.server_now) applyServerNow(data.server_now);
      const opened = data.slot || slot;
      try {
        if (window.JEEM_CORE && typeof window.JEEM_CORE.recordShown === 'function') {
          window.JEEM_CORE.recordShown(opened.question_id || slot.question_id);
        }
      } catch (err) {
        /* تجاهل سجل الظهور */
      }
      recordedOpenSlotId = slotId;
      await reloadRoom();
    } catch (err) {
      showToast(arabicError(err));
    } finally {
      rpcBusy = false;
      renderApp();
    }
  }

  async function revealActiveSlot() {
    if (rpcBusy || !client || !activeSlotId) return;
    const slot = board.find(function (s) { return s.id === activeSlotId; });
    if (!slot || slot.state !== 'open' || !me || slot.seat !== me.seat) return;

    rpcBusy = true;
    renderApp();
    try {
      const result = await client.rpc('abwab_reveal_slot', { p_slot: slot.id });
      if (result.error) throw result.error;
      if (result.data && result.data.server_now) applyServerNow(result.data.server_now);
      await reloadRoom();
    } catch (err) {
      showToast(arabicError(err));
    } finally {
      rpcBusy = false;
      renderApp();
    }
  }

  async function skipActiveSlot() {
    if (rpcBusy || !client || !activeSlotId) return;
    const slot = board.find(function (s) { return s.id === activeSlotId; });
    if (!slot || slot.state !== 'open' || !me || slot.seat !== me.seat) return;

    rpcBusy = true;
    renderApp();
    try {
      const result = await client.rpc('abwab_skip_timer', { p_slot: slot.id });
      if (result.error) throw result.error;
      if (result.data && result.data.server_now) applyServerNow(result.data.server_now);
      await reloadRoom();
    } catch (err) {
      showToast(arabicError(err));
    } finally {
      rpcBusy = false;
      renderApp();
    }
  }

  async function judgeActiveSlot(correct) {
    if (rpcBusy || !client || !activeSlotId) return;
    const slot = board.find(function (s) { return s.id === activeSlotId; });
    if (!slot || slot.state !== 'revealed' || !me || slot.seat !== me.seat) return;

    rpcBusy = true;
    renderApp();
    try {
      const result = await client.rpc('abwab_judge', {
        p_slot: slot.id,
        p_correct: correct
      });
      if (result.error) throw result.error;
      if (result.data && result.data.decided) {
        pendingResultSlotId = slot.id;
      }
      await reloadRoom();
    } catch (err) {
      showToast(arabicError(err));
    } finally {
      rpcBusy = false;
      renderApp();
    }
  }

  function continueFromResult() {
    if (!resultSlotId) return;
    dismissedResults.add(resultSlotId);
    resultSlotId = null;
    renderApp();
  }

  async function closeRoomHost() {
    if (rpcBusy || !client || !room || !me || !isHost()) return;
    const inLobby = room.status === 'lobby';
    const confirmed = window.confirm(inLobby
      ? 'إلغاء الغرفة؟ سيتم حذف الغرفة لجميع اللاعبين.'
      : 'إنهاء الغرفة الآن؟ ستظهر شاشة النتيجة النهائية لجميع اللاعبين.');
    if (!confirmed) return;
    rpcBusy = true;
    try {
      const result = await client.rpc('abwab_close_room', { p_room: room.id });
      if (result.error) throw result.error;
      if (result.data && result.data.deleted) {
        handleLostRoom('تم إلغاء الغرفة.');
      } else {
        await reloadRoom();
      }
    } catch (err) {
      showToast(arabicError(err));
    } finally {
      rpcBusy = false;
      renderApp();
    }
  }

  async function newRoomHost() {
    if (rpcBusy || !client || !me || !isHost()) return;
    const name = String(me.name || playerName || '').replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!name) {
      showToast(ERROR_MESSAGES.NAME_REQUIRED);
      return;
    }
    rpcBusy = true;
    renderApp();
    try {
      const result = await client.rpc('abwab_create_room', {
        p_name: name,
        p_door_ids: lobbyDoors.slice()
      });
      if (result.error) throw result.error;
      const data = result.data;
      if (!data || !data.room || !data.player) throw new Error('BAD_BOARD');
      enterRoomSession(data.room, data.player);
      await reloadRoom();
    } catch (err) {
      showToast(arabicError(err));
    } finally {
      rpcBusy = false;
      renderApp();
    }
  }

  function exitRoomToHome() {
    clearSavedSession();
    leaveLive();
    if (isLiveHash()) {
      try {
        window.location.hash = '#/';
      } catch (err) {
        /* تجاهل */
      }
    }
  }

  function fallbackCopy(text) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (!ok) throw new Error('copy_failed');
  }

  async function copyRoomCode() {
    if (!session || !session.code) return;
    const code = session.code;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(code);
      } else {
        fallbackCopy(code);
      }
      showToast('تم نسخ رمز الغرفة: ' + code);
    } catch (err) {
      try {
        fallbackCopy(code);
        showToast('تم نسخ رمز الغرفة: ' + code);
      } catch (copyErr) {
        showToast('انسخ الرمز يدويًا: ' + code);
      }
    }
  }

  /* ===== العداد التنازلي ===== */
  function ensureTickTimer() {
    if (tickHandle) return;
    tickHandle = window.setInterval(updateTick, 250);
    updateTick();
  }

  function stopTickTimer() {
    if (!tickHandle) return;
    window.clearInterval(tickHandle);
    tickHandle = null;
  }

  function updateTick() {
    if (!activeSlotId) return;
    const slot = board.find(function (s) { return s.id === activeSlotId; });
    const boardTimer = $('#liveBoardTimer');
    const boardTimerText = $('#liveBoardTimerText');
    const timerEl = $('#liveTimer');
    if (!slot || slot.state !== 'open') {
      if (timerEl) timerEl.textContent = '00:00';
      if (boardTimer) boardTimer.hidden = true;
      return;
    }

    const deadline = Date.parse(slot.deadline);
    const remainingMs = Number.isFinite(deadline) ? Math.max(0, deadline - serverNow()) : 0;
    const seconds = Math.ceil(remainingMs / 1000);
    const text = formatCountdown(seconds);

    if (timerEl) {
      timerEl.textContent = text;
      timerEl.classList.toggle('is-urgent', seconds > 0 && seconds <= 5);
    }
    if (boardTimer) {
      boardTimer.hidden = false;
      const label = boardTimer.querySelector('.live-turn-timer__label');
      if (label) label.textContent = text;
      else if (boardTimerText) boardTimerText.textContent = text;
    }

    const ended = remainingMs <= 0;
    const ownerSeat = Number(slot.seat) || 0;
    const ownerName = playerNameBySeat(ownerSeat);
    const isOwner = !!(me && me.seat === ownerSeat);
    const waitingText = $('#liveWaitingText');
    const revealBtn = $('#liveRevealBtn');
    const skipBtn = $('#liveSkipBtn');

    if (isOwner) {
      if (skipBtn) {
        skipBtn.hidden = ended;
        skipBtn.disabled = rpcBusy;
      }
      if (revealBtn) {
        revealBtn.hidden = !ended;
        revealBtn.disabled = rpcBusy;
      }
      if (waitingText) {
        waitingText.hidden = ended;
        waitingText.textContent = 'يمكنك تخطي الوقت أو انتظار انتهاء العدّاد ثم اضغط «عرض الإجابة».';
      }
    } else if (waitingText) {
      waitingText.textContent = ended
        ? ('بانتظار ' + ownerName + '…')
        : 'بانتظار انتهاء الوقت…';
    }
  }

  /* ===== الوسائط (نفس منطق صفحة السؤال في script.js) ===== */
  function stopMediaPlayback() {
    if (!liveModal) return;
    Array.prototype.forEach.call(liveModal.querySelectorAll('audio'), function (player) {
      try {
        player.pause();
      } catch (err) {
        /* تجاهل */
      }
    });
  }

  function imageMediaItems(q) {
    const items = [];
    if (Array.isArray(q.images) && q.images.length) {
      q.images.forEach(function (raw) {
        if (typeof raw === 'string') {
          items.push({ src: raw, alt: q.imageAlt || '', hint: q.hint || '', emoji: '' });
        } else if (raw && typeof raw === 'object') {
          items.push({
            src: raw.src || raw.image || '',
            alt: raw.alt || q.imageAlt || '',
            hint: raw.hint || q.hint || '',
            emoji: raw.emoji || ''
          });
        }
      });
    } else if (q.image) {
      items.push({ src: q.image, alt: q.imageAlt || '', hint: q.hint || '', emoji: q.emoji || '' });
    } else if (q.type === 'image' || q.type === 'images') {
      items.push({ src: '', alt: q.imageAlt || '', hint: q.hint || '', emoji: q.emoji || '' });
    }
    return items;
  }

  function audioMediaItems(q) {
    const items = [];
    const push = function (raw) {
      if (typeof raw === 'string') {
        items.push({ src: raw, label: q.audioLabel || '', hint: q.hint || '' });
      } else if (raw && typeof raw === 'object') {
        items.push({
          src: raw.src || raw.audio || '',
          label: raw.label || raw.title || q.audioLabel || '',
          hint: raw.hint || q.hint || ''
        });
      }
    };
    if (Array.isArray(q.audios) && q.audios.length) {
      q.audios.forEach(push);
    } else if (q.audio) {
      push(q.audio);
    } else if (q.type === 'audio') {
      items.push({ src: '', label: q.audioLabel || '', hint: q.hint || '' });
    }
    return items;
  }

  function buildImageTile(item) {
    if (item.emoji) {
      const emojiTile = el('div', 'media media--emoji');
      const graphemeCount = (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function')
        ? Array.from(new Intl.Segmenter('ar', { granularity: 'grapheme' }).segment(item.emoji)).length
        : Array.from(item.emoji).length;
      emojiTile.dataset.len = Math.min(graphemeCount, 4);
      const emoji = el('span', 'media__emoji', item.emoji);
      emoji.setAttribute('aria-hidden', 'true');
      emojiTile.appendChild(emoji);
      emojiTile.appendChild(el('span', 'sr-only', item.alt || ''));
      return emojiTile;
    }

    const tile = el('div', 'media');
    const placeholder = el('div', 'media__placeholder');
    placeholder.appendChild(makeIcon('image'));
    if (item.hint) placeholder.appendChild(el('span', 'media__hint', item.hint));
    placeholder.appendChild(el('span', 'media__caption', item.src ? 'الصورة غير متاحة حاليًا' : 'مكان الصورة'));
    tile.appendChild(placeholder);

    if (item.src) {
      const img = document.createElement('img');
      img.className = 'media__img';
      img.alt = item.alt || '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('load', function () {
        tile.classList.add('is-loaded');
      });
      img.addEventListener('error', function () {
        img.remove();
      });
      img.src = item.src;
      tile.insertBefore(img, placeholder);
    }
    return tile;
  }

  function buildAudioTile(item) {
    const tile = el('div', 'media media--audio');
    const card = el('div', 'audio');
    const head = el('div', 'audio__head');
    head.appendChild(makeIcon('sound'));
    head.appendChild(el('span', 'audio__title', item.label || 'مقطع صوتي'));
    const body = el('div', 'audio__body');
    body.appendChild(head);

    if (item.src) {
      const player = document.createElement('audio');
      player.className = 'audio__player';
      player.controls = true;
      player.preload = 'metadata';
      player.src = item.src;
      player.setAttribute('aria-label', item.label || 'مشغل المقطع الصوتي');
      body.appendChild(player);

      const fallback = el('div', 'audio__fallback', 'تعذّر تشغيل الملف الصوتي — تأكد من وجود الملف في مجلد audio/');
      fallback.hidden = true;
      body.appendChild(fallback);

      player.addEventListener('error', function () {
        player.hidden = true;
        fallback.hidden = false;
        tile.classList.add('is-unavailable');
      });
      player.addEventListener('play', function () {
        tile.classList.add('is-playing');
      });
      ['pause', 'ended'].forEach(function (eventName) {
        player.addEventListener(eventName, function () {
          tile.classList.remove('is-playing');
        });
      });
    } else {
      body.appendChild(el('div', 'audio__fallback', 'مكان الملف الصوتي (mp3)'));
      tile.classList.add('is-unavailable');
    }

    if (item.hint) body.appendChild(el('p', 'audio__hint', item.hint));
    card.appendChild(body);
    tile.appendChild(card);
    return tile;
  }

  function buildMediaInto(q, container) {
    stopMediaPlayback();
    if (!container) return;
    container.replaceChildren();

    const images = imageMediaItems(q);
    const audios = audioMediaItems(q);
    const total = images.length + audios.length;
    if (!total) {
      container.hidden = true;
      delete container.dataset.count;
      return;
    }
    container.hidden = false;
    container.dataset.count = String(total);
    images.forEach(function (item) { container.appendChild(buildImageTile(item)); });
    audios.forEach(function (item) { container.appendChild(buildAudioTile(item)); });
  }

  /* ===== الرسم ===== */
  function renderLoading() {
    if (!liveContent) return;
    const wrap = el('div', 'live-card live-card--center');
    wrap.appendChild(el('p', 'live-loading-text', 'جارٍ الاتصال بالغرفة…'));
    liveContent.replaceChildren(wrap);
  }

  function renderMissingClient() {
    if (!liveContent) return;
    hideOverlay(true);
    const wrap = el('div', 'live-card live-card--center');
    wrap.appendChild(el('h2', 'live-card__title', 'تعذّر تحميل مكتبة الاتصال'));
    wrap.appendChild(el('p', 'live-card__text', 'تحقّق من الاتصال بالإنترنت ثم أعد تحميل الصفحة.'));
    liveContent.replaceChildren(wrap);
  }

  function renderHeader() {
    if (!liveCloseRoomBtn) return;
    const visible = !!(room && me && isHost() && (room.status === 'lobby' || room.status === 'playing'));
    liveCloseRoomBtn.hidden = !visible;
    liveCloseRoomBtn.disabled = rpcBusy;
  }

  function renderApp() {
    if (!inLive || !liveContent) return;
    renderHeader();
    if (!client) {
      renderMissingClient();
      return;
    }
    if (!session || !room || !me) {
      hideOverlay(true);
      renderLogin();
      return;
    }
    if (room.status === 'lobby') {
      hideOverlay(true);
      renderLobby();
      return;
    }
    if (room.status === 'playing') {
      renderPlaying();
      renderOverlay();
      return;
    }
    renderEnd();
    renderOverlay();
  }

  /* ===== شاشة الدخول ===== */
  function renderLogin() {
    const wrap = el('div', 'live-login');

    const card = el('div', 'live-card live-card--auth');
    card.appendChild(el('p', 'live-kicker', 'غرفة أونلاين'));
    card.appendChild(el('h2', 'live-card__title', 'العب مع أصدقائك من أجهزتهم'));
    card.appendChild(el('p', 'live-card__text', 'غرفة فردية من 2 إلى 4 لاعبين برمز غرفة. أنشئ غرفة أو انضم برمز صديقك.'));

    if (loginNotice) {
      const alert = el('p', 'live-alert', loginNotice);
      alert.setAttribute('role', 'alert');
      card.appendChild(alert);
    }

    const accountBox = el('div', 'live-account');
    if (hostAccount && hostAccount.can_host) {
      accountBox.classList.add('live-account--on');
      const accountLine = el('p', 'live-account__line');
      accountLine.appendChild(el('span', 'live-account__label', 'الحساب: '));
      const accountName = el('strong', 'live-account__user', String(hostAccount.username || ''));
      accountName.dir = 'auto';
      accountLine.appendChild(accountName);
      accountBox.appendChild(accountLine);
      const logoutBtn = el('button', 'btn btn--ghost live-account__logout');
      logoutBtn.type = 'button';
      logoutBtn.id = 'liveAccountLogoutBtn';
      logoutBtn.textContent = 'تسجيل الخروج';
      accountBox.appendChild(logoutBtn);
    } else {
      accountBox.appendChild(el('h3', 'live-account__title', 'حساب المضيف'));
      const accountFields = el('div', 'live-account__fields');

      const userField = el('div', 'live-field');
      const userLabel = el('label', 'live-label', 'اسم المستخدم');
      userLabel.setAttribute('for', 'liveAccountUser');
      const userInput = document.createElement('input');
      userInput.className = 'live-input';
      userInput.id = 'liveAccountUser';
      userInput.type = 'text';
      userInput.autocomplete = 'username';
      userInput.spellcheck = false;
      userInput.dir = 'ltr';
      userInput.placeholder = 'اسم المستخدم';
      userInput.value = accountUser;
      userField.appendChild(userLabel);
      userField.appendChild(userInput);
      accountFields.appendChild(userField);

      const passField = el('div', 'live-field');
      const passLabel = el('label', 'live-label', 'كلمة المرور');
      passLabel.setAttribute('for', 'liveAccountPass');
      const passInput = document.createElement('input');
      passInput.className = 'live-input';
      passInput.id = 'liveAccountPass';
      passInput.type = 'password';
      passInput.autocomplete = 'current-password';
      passInput.dir = 'ltr';
      passInput.placeholder = 'كلمة المرور';
      passInput.value = '';
      passField.appendChild(passLabel);
      passField.appendChild(passInput);
      accountFields.appendChild(passField);
      accountBox.appendChild(accountFields);

      const loginBtn = el('button', 'btn btn--ghost live-account__login');
      loginBtn.type = 'button';
      loginBtn.id = 'liveAccountLoginBtn';
      loginBtn.disabled = rpcBusy || accountBusy;
      loginBtn.appendChild(el('span', '', accountBusy ? 'جارٍ الدخول…' : 'دخول'));
      accountBox.appendChild(loginBtn);

      accountBox.appendChild(el('p', 'live-note live-account__note', 'إنشاء غرفة ودعوة اللاعبين يتطلب حسابًا مخوَّلًا.'));
    }
    card.appendChild(accountBox);

    const nameField = el('div', 'live-field');
    const nameLabel = el('label', 'live-label', 'اسمك');
    nameLabel.setAttribute('for', 'liveNameInput');
    const nameInput = document.createElement('input');
    nameInput.className = 'live-input';
    nameInput.id = 'liveNameInput';
    nameInput.type = 'text';
    nameInput.maxLength = 24;
    nameInput.autocomplete = 'nickname';
    nameInput.spellcheck = false;
    nameInput.placeholder = 'اكتب اسمك';
    nameInput.value = playerName;
    nameField.appendChild(nameLabel);
    nameField.appendChild(nameInput);
    card.appendChild(nameField);

    const createBtn = el('button', 'btn btn--primary btn--lg live-btn-full');
    createBtn.type = 'button';
    createBtn.id = 'liveCreateBtn';
    createBtn.disabled = rpcBusy || !canHostAccount();
    createBtn.appendChild(makeIcon('users'));
    createBtn.appendChild(el('span', '', rpcBusy ? 'جارٍ الإنشاء…' : 'إنشاء غرفة'));
    card.appendChild(createBtn);

    card.appendChild(el('p', 'live-divider', 'أو انضم إلى غرفة برمز'));

    const joinRow = el('div', 'live-join-row');
    const codeField = el('div', 'live-field live-field--code');
    const codeLabel = el('label', 'live-label', 'رمز الغرفة');
    codeLabel.setAttribute('for', 'liveCodeInput');
    const codeInput = document.createElement('input');
    codeInput.className = 'live-input live-input--code';
    codeInput.id = 'liveCodeInput';
    codeInput.type = 'text';
    codeInput.maxLength = 6;
    codeInput.autocomplete = 'off';
    codeInput.autocapitalize = 'characters';
    codeInput.dir = 'ltr';
    codeInput.placeholder = 'ABC123';
    codeInput.value = playerCode;
    codeField.appendChild(codeLabel);
    codeField.appendChild(codeInput);

    const joinBtn = el('button', 'btn btn--ghost live-join-btn');
    joinBtn.type = 'button';
    joinBtn.id = 'liveJoinBtn';
    joinBtn.disabled = rpcBusy;
    joinBtn.appendChild(el('span', '', 'انضمام'));

    joinRow.appendChild(codeField);
    joinRow.appendChild(joinBtn);
    card.appendChild(joinRow);

    card.appendChild(el('p', 'live-note', 'اختر من 2 إلى 8 أبواب للوحة، وعدّاد 20 ثانية لكل سؤال، وصاحب السؤال يحتسب إجابته بعد الكشف.'));
    wrap.appendChild(card);

    const foot = el('p', 'live-login__foot', 'اللعب فردي — الأدوار والمقاعد ثابتة من الخادم ولا يمكن تبديلها.');
    wrap.appendChild(foot);

    liveContent.replaceChildren(wrap);
  }

  /* ===== اللوبي ===== */
  function buildPlayerRow(player, seatNumber) {
    if (!player) {
      const empty = el('article', 'lplayer-row lplayer-row--empty');
      empty.dataset.seat = String(seatNumber);
      empty.appendChild(el('span', 'lplayer-row__avatar', '—'));
      empty.appendChild(el('span', 'lplayer-row__name', 'مقعد فارغ'));
      empty.appendChild(el('span', 'lplayer-row__seat', 'المقعد ' + seatNumber));
      return empty;
    }
    const row = el('article', 'lplayer-row');
    row.dataset.seat = String(player.seat);
    if (me && player.id === me.id) row.classList.add('is-me');
    if (room && room.host_player === player.id) row.classList.add('is-host');
    if (room && room.current_seat === player.seat) row.classList.add('is-turn');

    row.appendChild(el('span', 'lplayer-row__avatar', String(player.name || '؟').trim().charAt(0) || '؟'));
    const info = el('div', 'lplayer-row__info');
    const nameLine = el('div', 'lplayer-row__name-line');
    nameLine.appendChild(el('strong', 'lplayer-row__name', player.name || 'لاعب'));
    if (me && player.id === me.id) nameLine.appendChild(el('span', 'live-tag live-tag--me', 'أنت'));
    if (room && room.host_player === player.id) {
      const hostTag = el('span', 'live-tag live-tag--host');
      hostTag.appendChild(makeIcon('crown'));
      hostTag.appendChild(el('span', '', 'المضيف'));
      nameLine.appendChild(hostTag);
    }
    info.appendChild(nameLine);
    info.appendChild(el('span', 'lplayer-row__seat', 'المقعد ' + player.seat));
    row.appendChild(info);
    return row;
  }

  function renderLobby() {
    const wrap = el('div', 'live-lobby');

    const codeCard = el('section', 'live-code-card');
    codeCard.appendChild(el('p', 'live-kicker', 'رمز الغرفة'));
    const codeLine = el('div', 'live-code-line');
    codeLine.appendChild(el('strong', 'live-code', session.code || room.code || '------')).dir = 'ltr';
    const copyBtn = el('button', 'btn btn--ghost btn--sm');
    copyBtn.type = 'button';
    copyBtn.id = 'liveCopyCode';
    copyBtn.appendChild(makeIcon('copy'));
    copyBtn.appendChild(el('span', '', 'نسخ الرمز'));
    codeLine.appendChild(copyBtn);
    codeCard.appendChild(codeLine);
    codeCard.appendChild(el('p', 'live-code-hint', 'شارك الرمز مع أصدقائك للانضمام (2 إلى 4 لاعبين).'));
    wrap.appendChild(codeCard);

    const playersCard = el('section', 'live-card');
    const playersHead = el('div', 'live-card__head');
    playersHead.appendChild(el('h2', 'live-card__title', 'اللاعبون (' + players.length + ' / ' + MAX_PLAYERS + ')'));
    playersCard.appendChild(playersHead);
    const list = el('div', 'live-players');
    for (let seat = 1; seat <= MAX_PLAYERS; seat += 1) {
      list.appendChild(buildPlayerRow(playerBySeat(seat), seat));
    }
    playersCard.appendChild(list);
    playersCard.appendChild(el('p', 'live-note', 'الأدوار والمقاعد ثابتة من الخادم — لا يمكن تبديلها.'));
    wrap.appendChild(playersCard);

    if (isHost()) {
      const doorsCard = el('section', 'live-card');
      const doorsHead = el('div', 'live-card__head');
      doorsHead.appendChild(el('h2', 'live-card__title', 'اختر من 2 إلى 8 أبواب للعب'));
      doorsHead.appendChild(el('span', 'live-count', 'المختار ' + lobbyDoors.length + ' · من ' + MIN_BOARD_DOORS + ' إلى ' + MAX_BOARD_DOORS));
      doorsCard.appendChild(doorsHead);

      const allDoors = doorsList();
      const grid = el('div', 'live-doors');
      const atMax = lobbyDoors.length >= MAX_BOARD_DOORS;
      allDoors.forEach(function (door) {
        const selected = lobbyDoors.indexOf(door.id) > -1;
        const locked = !selected && atMax;
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'door-chip';
        chip.dataset.door = door.id;
        chip.setAttribute('aria-pressed', selected ? 'true' : 'false');
        if (selected) chip.classList.add('is-selected');
        if (locked) {
          chip.disabled = true;
          chip.classList.add('is-disabled');
          chip.title = 'الحد الأقصى 8 أبواب — أزل بابًا أولًا';
        } else {
          chip.setAttribute('aria-label', door.name + (selected ? ' — مختار' : ' — غير مختار'));
        }
        chip.appendChild(makeIcon(door.icon || 'general'));
        chip.appendChild(el('span', 'door-chip__name', door.name || door.id));
        grid.appendChild(chip);
      });
      doorsCard.appendChild(grid);
      doorsCard.appendChild(el('p', 'live-note', 'اختر من 2 إلى 8 أبواب (الافتراضي 8). تُوزَّع الأسئلة لكل لاعب على أربعة مستويات متدرجة النقاط.'));
      wrap.appendChild(doorsCard);

      const startBox = el('div', 'live-start');
      const startBtn = el('button', 'btn btn--primary btn--lg live-btn-full');
      startBtn.type = 'button';
      startBtn.id = 'liveStartGameBtn';
      const canStart = players.length >= 2 &&
        lobbyDoors.length >= MIN_BOARD_DOORS &&
        lobbyDoors.length <= MAX_BOARD_DOORS &&
        !rpcBusy;
      startBtn.disabled = !canStart;
      startBtn.appendChild(makeIcon('play'));
      startBtn.appendChild(el('span', '', rpcBusy ? 'جارٍ البدء…' : 'بدء اللعبة'));
      startBox.appendChild(startBtn);
      let hint = 'اللوحة ستتوزع تلقائيًا بنفس عدد اللاعبين الحاليين.';
      if (players.length < 2) hint = 'بانتظار انضمام لاعب آخر — تحتاج اللعبة إلى لاعبين على الأقل.';
      else if (lobbyDoors.length < MIN_BOARD_DOORS || lobbyDoors.length > MAX_BOARD_DOORS) {
        hint = 'اختر من 2 إلى 8 أبواب لتفعيل زر البدء.';
      }
      startBox.appendChild(el('p', 'live-start__hint', hint));
      wrap.appendChild(startBox);
    } else {
      const waitCard = el('section', 'live-card live-card__wait');
      const iconWrap = el('span', 'live-wait-icon');
      iconWrap.appendChild(makeIcon('clock'));
      waitCard.appendChild(iconWrap);
      waitCard.appendChild(el('h2', 'live-card__title', 'بانتظار المضيف'));
      waitCard.appendChild(el('p', 'live-card__text', 'المضيف يختار من 2 إلى 8 أبواب ثم يبدأ اللعبة. ستنتقل تلقائيًا إلى اللوحة عند البدء.'));
      wrap.appendChild(waitCard);
    }

    liveContent.replaceChildren(wrap);
  }

  /* ===== لوحة اللعب ===== */
  function slotStateLabel(slot) {
    if (slot.state === 'scored') return slot.awarded ? '✓' : '✗';
    return STATE_LABELS[slot.state] || '';
  }

  function renderPlaying() {
    const wrap = el('div', 'live-play');
    const head = el('div', 'live-play__head');

    const currentSeat = room.current_seat;
    const currentName = playerNameBySeat(currentSeat);
    const mySeat = me ? me.seat : null;

    const scores = el('section', 'live-scores');
    scores.setAttribute('aria-label', 'شريط النقاط');
    players.forEach(function (player) {
      const card = el('article', 'lplayer');
      card.dataset.seat = String(player.seat);
      if (me && player.id === me.id) card.classList.add('is-me');
      if (currentSeat === player.seat) card.classList.add('is-turn');
      if (room.host_player === player.id) card.classList.add('is-host');
      const avatar = el('span', 'lplayer__avatar', String(player.name || '؟').trim().charAt(0) || '؟');
      card.appendChild(avatar);
      const info = el('div', 'lplayer__info');
      const nameLine = el('div', 'lplayer__name-line');
      nameLine.appendChild(el('strong', 'lplayer__name', player.name || 'لاعب'));
      if (room.host_player === player.id) {
        const hostTag = el('span', 'live-tag live-tag--host');
        hostTag.appendChild(makeIcon('crown'));
        nameLine.appendChild(hostTag);
      }
      if (me && player.id === me.id) nameLine.appendChild(el('span', 'live-tag live-tag--me', 'أنت'));
      info.appendChild(nameLine);
      info.appendChild(el('span', 'lplayer__seat', 'المقعد ' + player.seat));
      card.appendChild(info);
      const score = el('strong', 'lplayer__score', formatNumber(player.score));
      card.appendChild(score);
      scores.appendChild(card);
    });
    head.appendChild(scores);

    const turnBar = el('div', 'live-turnbar');
    const turnBadge = el('span', 'live-turn-badge');
    if (currentSeat) {
      turnBadge.appendChild(makeIcon('play'));
      turnBadge.appendChild(el('span', '', 'دور ' + currentName));
      if (mySeat === currentSeat) turnBadge.classList.add('is-me');
    } else {
      turnBadge.appendChild(el('span', '', 'انتهت اللعبة'));
    }
    turnBar.appendChild(turnBadge);

    const boardTimer = el('span', 'live-turn-timer');
    boardTimer.id = 'liveBoardTimer';
    boardTimer.hidden = true;
    boardTimer.appendChild(makeIcon('clock'));
    const timerLabel = el('span', 'live-turn-timer__label', '00:20');
    timerLabel.id = 'liveBoardTimerText';
    timerLabel.dir = 'ltr';
    boardTimer.appendChild(timerLabel);
    turnBar.appendChild(boardTimer);
    head.appendChild(turnBar);
    wrap.appendChild(head);

    wrap.appendChild(el('p', 'live-note live-note--turn', 'الأدوار والمقاعد ثابتة من الخادم — لا يمكن لأي لاعب تبديل الدور أو المقعد.'));

    const boardWrap = el('div', 'live-board');
    const allDoors = doorsList();
    const boardDoorIds = [];
    board.forEach(function (slot) {
      if (boardDoorIds.indexOf(slot.door_id) === -1) boardDoorIds.push(slot.door_id);
    });

    const orderedDoors = [];
    if (Array.isArray(room.door_ids)) {
      room.door_ids.forEach(function (id) {
        if (boardDoorIds.indexOf(id) > -1 && orderedDoors.indexOf(id) === -1) orderedDoors.push(id);
      });
    }
    allDoors.forEach(function (door) {
      if (boardDoorIds.indexOf(door.id) > -1 && orderedDoors.indexOf(door.id) === -1) {
        orderedDoors.push(door.id);
      }
    });
    boardDoorIds.forEach(function (id) {
      if (orderedDoors.indexOf(id) === -1) orderedDoors.push(id);
    });

    orderedDoors.forEach(function (doorId) {
      const meta = doorMeta(doorId);
      const slots = board.filter(function (slot) { return slot.door_id === doorId; });
      if (!slots.length) return;

      const card = el('article', 'ldoor');
      card.dataset.door = doorId;

      const levels = [];
      slots.forEach(function (slot) {
        const existing = levels.find(function (entry) { return entry.level === Number(slot.level); });
        if (existing) {
          if (!existing.points) existing.points = Number(slot.points);
        } else {
          levels.push({ level: Number(slot.level), points: Number(slot.points) });
        }
      });
      levels.sort(function (a, b) { return a.level - b.level; });

      const total = slots.length;
      const played = slots.filter(function (slot) { return slot.state !== 'idle'; }).length;
      const head = el('header', 'ldoor__head');
      const iconWrap = el('span', 'ldoor__icon');
      iconWrap.appendChild(makeIcon(meta.icon || 'general'));
      head.appendChild(iconWrap);
      head.appendChild(el('h2', 'ldoor__title', meta.name || doorId));
      head.appendChild(el('span', 'ldoor__count', played + ' / ' + total));
      card.appendChild(head);

      const rows = el('div', 'ldoor__rows');
      levels.forEach(function (levelEntry) {
        const row = el('div', 'ldoor__row');
        row.style.setProperty('--seats', String(Math.max(players.length, 1)));
        row.style.setProperty('--seat-count', String(Math.max(players.length, 1)));
        players.forEach(function (player) {
          const slot = slots.find(function (item) {
            return Number(item.level) === levelEntry.level && item.seat === player.seat;
          });
          if (!slot) {
            const missing = document.createElement('button');
            missing.type = 'button';
            missing.className = 'lslot lslot--empty';
            missing.disabled = true;
            missing.textContent = '—';
            row.appendChild(missing);
            return;
          }
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'lslot lslot--' + slot.state;
          btn.dataset.slot = slot.id;
          btn.dataset.seat = String(slot.seat);
          if (slot.state === 'scored') btn.classList.add(slot.awarded ? 'is-awarded' : 'is-missed');
          if (slot.seat === mySeat) btn.classList.add('is-mine');
          if (slot.seat === currentSeat) btn.classList.add('is-turn');

          const actionable = room.status === 'playing' &&
            slot.state === 'idle' &&
            slot.seat === mySeat &&
            slot.seat === currentSeat &&
            !activeSlotId &&
            !resultSlotId &&
            !rpcBusy;
          if (actionable) btn.classList.add('is-actionable');
          btn.disabled = !actionable;

          const ownerName = playerNameBySeat(slot.seat);
          btn.appendChild(el('span', 'lslot__pts', formatNumber(slot.points)));
          btn.appendChild(el('span', 'lslot__owner', ownerName));
          const stateText = slotStateLabel(slot);
          if (stateText) btn.appendChild(el('span', 'lslot__state', stateText));

          let aria = (meta.name || doorId) + ' — ' + formatNumber(slot.points) + ' نقطة — ' + ownerName;
          if (stateText) aria += ' — ' + (slot.state === 'scored' ? (slot.awarded ? 'محسوبة ✓' : 'محسوبة ✗') : stateText);
          else if (actionable) aria += ' — اضغط لفتح السؤال';
          else aria += ' — غير متاح الآن';
          btn.setAttribute('aria-label', aria);
          if (!actionable && slot.state === 'idle') {
            if (slot.seat !== mySeat) btn.title = 'هذه الخانة للاعب آخر.';
            else if (slot.seat !== currentSeat) btn.title = 'ليس دورك الآن.';
            else btn.title = 'انتظر انتهاء الدور الحالي.';
          }
          row.appendChild(btn);
        });
        rows.appendChild(row);
      });
      card.appendChild(rows);
      boardWrap.appendChild(card);
    });

    wrap.appendChild(boardWrap);
    liveContent.replaceChildren(wrap);
    updateTick();
  }

  /* ===== طبقة السؤال / النتيجة ===== */
  function hideOverlay(force) {
    if (liveOverlay) liveOverlay.hidden = true;
    if (force || overlayViewKey !== null) {
      overlayViewKey = null;
      stopMediaPlayback();
      if (liveModal) liveModal.replaceChildren();
    }
  }

  function renderOverlay() {
    if (!liveOverlay || !liveModal) return;

    if (resultSlotId) {
      const slot = board.find(function (s) { return s.id === resultSlotId; });
      if (!slot) {
        hideOverlay(true);
        return;
      }
      const key = 'result:' + slot.id;
      if (overlayViewKey !== key) {
        stopMediaPlayback();
        overlayViewKey = key;
        buildResultOverlay(slot);
      }
      liveOverlay.hidden = false;
      return;
    }

    if (activeSlotId) {
      const slot = board.find(function (s) { return s.id === activeSlotId; });
      if (!slot) {
        hideOverlay(true);
        return;
      }
      const key = 'slot:' + slot.id + ':' + slot.state + ':' + slot.seat + ':' + (slot.deadline || '');
      const q = getQuestionSafe(slot.question_id);
      if (overlayViewKey !== key) {
        overlayViewKey = key;
        buildQuestionOverlay(slot, q);
        syncQuestionOverlay(slot, q);
      } else {
        syncQuestionButtons(liveModal);
      }
      liveOverlay.hidden = false;
      updateTick();
      return;
    }

    hideOverlay(false);
  }

  function buildQuestionOverlay(slot, q) {
    const meta = doorMeta(slot.door_id);
    const ownerSeat = Number(slot.seat) || 0;
    const ownerName = playerNameBySeat(ownerSeat);
    const modal = liveModal;
    modal.className = 'live-modal live-modal--question';

    const head = el('header', 'live-modal__head');
    const metaRow = el('div', 'q-meta');
    metaRow.appendChild(el('span', 'q-door', meta.name || slot.door_id));
    metaRow.appendChild(el('span', 'q-points', formatNumber(slot.points) + ' نقطة'));
    const ownerChip = el('span', 'q-owner', 'سؤال ' + ownerName);
    ownerChip.id = 'liveOwnerChip';
    ownerChip.dataset.owner = String(ownerSeat);
    metaRow.appendChild(ownerChip);
    head.appendChild(metaRow);

    const timerBox = el('div', 'live-timer');
    timerBox.appendChild(makeIcon('clock'));
    const timerBody = el('span', 'live-timer__body');
    const timerLabel = el('span', 'live-timer__label', 'الوقت المتبقي');
    timerLabel.id = 'liveTimerLabel';
    const timerValue = el('strong', 'live-timer__value', '00:20');
    timerValue.id = 'liveTimer';
    timerValue.dir = 'ltr';
    timerBody.appendChild(timerLabel);
    timerBody.appendChild(timerValue);
    timerBox.appendChild(timerBody);
    head.appendChild(timerBox);

    const body = el('div', 'live-modal__body');
    const qText = el('h2', 'q-text', q.question || '—');
    qText.id = 'liveModalTitle';
    body.appendChild(qText);

    const media = el('div', 'q-media');
    media.id = 'liveQMedia';
    body.appendChild(media);
    buildMediaInto(q, media);

    const hasAudio = q.type === 'audio' || !!q.audio || (Array.isArray(q.audios) && q.audios.length > 0);
    const note = el('p', 'q-note', q.hint || '');
    note.id = 'liveQNote';
    note.hidden = !q.hint || q.type === 'image' || hasAudio;
    body.appendChild(note);

    const answer = el('div', 'answer');
    answer.id = 'liveAnswer';
    answer.hidden = true;
    answer.appendChild(el('span', 'answer__label', 'الإجابة الصحيحة'));
    const answerText = el('p', 'answer__text', q.answer || '—');
    answerText.id = 'liveAnswerText';
    answer.appendChild(answerText);
    body.appendChild(answer);

    const foot = el('footer', 'live-modal__foot');
    foot.id = 'liveQFoot';

    modal.replaceChildren(head, body, foot);
  }

  function syncQuestionOverlay(slot, q) {
    const modal = liveModal;
    if (!modal) return;

    const ownerSeat = Number(slot.seat) || 0;
    const ownerName = playerNameBySeat(ownerSeat);

    const ownerChip = $('#liveOwnerChip', modal);
    if (ownerChip) {
      ownerChip.textContent = 'سؤال ' + ownerName;
      ownerChip.dataset.owner = String(ownerSeat);
    }

    const answer = $('#liveAnswer', modal);
    const answerText = $('#liveAnswerText', modal);
    if (answer) answer.hidden = slot.state !== 'revealed';
    if (answerText) answerText.textContent = q.answer || '—';

    const timerLabel = $('#liveTimerLabel', modal);
    const timerValue = $('#liveTimer', modal);
    if (slot.state === 'revealed') {
      if (timerLabel) timerLabel.textContent = 'انتهى الوقت';
      if (timerValue) timerValue.textContent = '00:00';
    } else if (timerLabel) {
      timerLabel.textContent = 'الوقت المتبقي';
    }

    const foot = $('#liveQFoot', modal);
    if (!foot) return;

    const isOwner = !!(me && me.seat === ownerSeat);
    const footKey = [slot.id, slot.state, ownerSeat, isOwner ? 1 : 0].join('|');
    if (foot.dataset.key === footKey) {
      syncQuestionButtons(modal);
      return;
    }
    foot.dataset.key = footKey;
    foot.replaceChildren();

    if (slot.state === 'open') {
      const row = el('div', 'live-qfoot__row');
      if (isOwner) {
        const msg = el('p', 'live-msg', 'يمكنك تخطي الوقت أو انتظار انتهاء العدّاد ثم اضغط «عرض الإجابة».');
        msg.id = 'liveWaitingText';
        row.appendChild(msg);
        const skipBtn = el('button', 'btn btn--ghost');
        skipBtn.type = 'button';
        skipBtn.id = 'liveSkipBtn';
        skipBtn.disabled = rpcBusy;
        skipBtn.textContent = 'تخطي الوقت';
        row.appendChild(skipBtn);
        const revealBtn = el('button', 'btn btn--primary');
        revealBtn.type = 'button';
        revealBtn.id = 'liveRevealBtn';
        revealBtn.hidden = true;
        revealBtn.disabled = rpcBusy;
        revealBtn.textContent = 'عرض الإجابة';
        row.appendChild(revealBtn);
      } else {
        const msg = el('p', 'live-msg', 'بانتظار انتهاء الوقت…');
        msg.id = 'liveWaitingText';
        row.appendChild(msg);
      }
      foot.appendChild(row);
      return;
    }

    if (slot.state === 'revealed') {
      if (isOwner) {
        const box = el('div', 'live-judge');
        box.appendChild(el('p', 'live-msg', 'أجبت على هذا السؤال — حدّد النتيجة بعد كشف الإجابة.'));
        const actions = el('div', 'live-judge-actions');
        const yesBtn = el('button', 'btn btn--primary live-judge-btn');
        yesBtn.type = 'button';
        yesBtn.id = 'liveJudgeYes';
        yesBtn.disabled = rpcBusy;
        yesBtn.textContent = 'أجبت صحيحًا ✓';
        const noBtn = el('button', 'btn btn--ghost live-judge-btn');
        noBtn.type = 'button';
        noBtn.id = 'liveJudgeNo';
        noBtn.disabled = rpcBusy;
        noBtn.textContent = 'أخطأت ✗';
        actions.appendChild(yesBtn);
        actions.appendChild(noBtn);
        box.appendChild(actions);
        foot.appendChild(box);
        return;
      }
      const row = el('div', 'live-qfoot__row');
      row.appendChild(el('p', 'live-msg', 'بانتظار قرار ' + ownerName + '…'));
      foot.appendChild(row);
    }
  }

  function syncQuestionButtons(modal) {
    ['#liveSkipBtn', '#liveRevealBtn', '#liveJudgeYes', '#liveJudgeNo'].forEach(function (selector) {
      const btn = $(selector, modal);
      if (btn) btn.disabled = rpcBusy;
    });
  }

  function buildResultOverlay(slot) {
    const q = getQuestionSafe(slot.question_id);
    const meta = doorMeta(slot.door_id);
    const ownerSeat = Number(slot.seat) || 0;
    const ownerName = playerNameBySeat(ownerSeat);
    const awarded = slot.awarded === true;

    const modal = liveModal;
    modal.className = 'live-modal live-modal--result';

    const head = el('header', 'live-modal__head');
    const metaRow = el('div', 'q-meta');
    metaRow.appendChild(el('span', 'q-door', meta.name || slot.door_id));
    metaRow.appendChild(el('span', 'q-points', formatNumber(slot.points) + ' نقطة'));
    const ownerChip = el('span', 'q-owner', 'سؤال ' + ownerName);
    ownerChip.dataset.owner = String(ownerSeat);
    metaRow.appendChild(ownerChip);
    head.appendChild(metaRow);

    const body = el('div', 'live-modal__body live-result');
    const title = el('h2', 'live-modal__title', 'نتيجة الجولة');
    title.id = 'liveModalTitle';
    body.appendChild(title);

    const resultCard = el('div', 'live-result__card ' + (awarded ? 'is-awarded' : 'is-missed'));
    const iconWrap = el('span', 'live-result__icon');
    iconWrap.appendChild(makeIcon(awarded ? 'check' : 'close'));
    resultCard.appendChild(iconWrap);
    resultCard.appendChild(el(
      'strong',
      'live-result__headline',
      awarded
        ? ('أُضيفت ' + formatNumber(slot.points) + ' نقطة إلى ' + ownerName)
        : 'لم تُمنح النقاط'
    ));
    body.appendChild(resultCard);

    const qa = el('div', 'live-result__qa');
    qa.appendChild(el('p', 'live-result__question', q.question || '—'));
    qa.appendChild(el('div', 'answer'));
    qa.lastChild.appendChild(el('span', 'answer__label', 'الإجابة الصحيحة'));
    qa.lastChild.appendChild(el('p', 'answer__text', q.answer || '—'));
    body.appendChild(qa);

    const foot = el('footer', 'live-modal__foot');
    const actions = el('div', 'live-qfoot__row');
    const continueBtn = el('button', 'btn btn--primary');
    continueBtn.type = 'button';
    continueBtn.id = 'liveContinueBtn';
    continueBtn.textContent = 'متابعة';
    actions.appendChild(continueBtn);
    foot.appendChild(actions);

    modal.replaceChildren(head, body, foot);
  }

  /* ===== شاشة النهاية ===== */
  function renderEnd() {
    const sorted = players.slice().sort(function (a, b) {
      return b.score - a.score || a.seat - b.seat;
    });
    const topScore = sorted.length ? sorted[0].score : 0;
    const winners = sorted.filter(function (p) { return p.score === topScore; });

    const wrap = el('div', 'live-end');
    const card = el('section', 'live-card live-end__card');
    const icon = el('span', 'live-end__icon');
    icon.appendChild(makeIcon('trophy'));
    card.appendChild(icon);
    card.appendChild(el('p', 'live-kicker', 'انتهت الغرفة'));

    let headline = 'انتهت الغرفة';
    if (winners.length === 1) headline = 'الفائز: ' + winners[0].name;
    else if (winners.length > 1) headline = 'تعادل: ' + winners.map(function (p) { return p.name; }).join('، ');
    const title = el('h2', 'live-end__title', headline);
    card.appendChild(title);

    if (winners.length > 1) {
      card.appendChild(el(
        'p',
        'live-card__text',
        'انتهت اللعبة بالتعادل بين ' + winners.map(function (p) { return p.name; }).join(' و') +
        ' برصيد ' + formatNumber(topScore) + ' نقطة لكل منهم.'
      ));
    } else if (winners.length === 1) {
      card.appendChild(el('p', 'live-card__text', 'مجموع نقاطه ' + formatNumber(topScore) + ' نقطة.'));
    }

    const ranking = el('div', 'live-ranking');
    sorted.forEach(function (player, index) {
      const row = el('article', 'lrank');
      row.dataset.seat = String(player.seat);
      if (winners.indexOf(player) > -1) row.classList.add('is-winner');
      if (me && player.id === me.id) row.classList.add('is-me');
      row.appendChild(el('span', 'lrank__pos', String(index + 1)));
      row.appendChild(el('span', 'lrank__avatar', String(player.name || '؟').trim().charAt(0) || '؟'));
      const info = el('div', 'lrank__info');
      const nameLine = el('div', 'lrank__name-line');
      nameLine.appendChild(el('strong', 'lrank__name', player.name || 'لاعب'));
      if (room && room.host_player === player.id) {
        const hostTag = el('span', 'live-tag live-tag--host');
        hostTag.appendChild(makeIcon('crown'));
        nameLine.appendChild(hostTag);
      }
      if (me && player.id === me.id) nameLine.appendChild(el('span', 'live-tag live-tag--me', 'أنت'));
      info.appendChild(nameLine);
      info.appendChild(el('span', 'lrank__seat', 'المقعد ' + player.seat));
      row.appendChild(info);
      const scoreWrap = el('div', 'lrank__score');
      scoreWrap.appendChild(el('strong', '', formatNumber(player.score)));
      scoreWrap.appendChild(el('span', '', 'نقطة'));
      row.appendChild(scoreWrap);
      ranking.appendChild(row);
    });
    card.appendChild(ranking);

    if (!isHost()) {
      card.appendChild(el('p', 'live-note', 'بانتظار المضيف لبدء غرفة جديدة، أو اخرج للواجهة الرئيسية.'));
    }
    wrap.appendChild(card);

    const actions = el('div', 'live-end__actions');
    if (isHost()) {
      const newBtn = el('button', 'btn btn--primary btn--lg');
      newBtn.type = 'button';
      newBtn.id = 'liveNewRoomBtn';
      newBtn.disabled = rpcBusy;
      newBtn.appendChild(makeIcon('play'));
      newBtn.appendChild(el('span', '', 'غرفة جديدة'));
      actions.appendChild(newBtn);
    }
    const exitBtn = el('button', 'btn btn--ghost btn--lg');
    exitBtn.type = 'button';
    exitBtn.id = 'liveExitBtn';
    exitBtn.textContent = 'خروج';
    actions.appendChild(exitBtn);
    wrap.appendChild(actions);

    liveContent.replaceChildren(wrap);
  }

  /* ===== الأحداث ===== */
  function handleLiveClick(event) {
    const target = event.target.closest ? event.target.closest('button, [data-action]') : null;
    if (!target || !liveScreen || !(liveScreen.contains(target) || (liveOverlay && liveOverlay.contains(target)))) return;
    if (target.disabled) return;

    if (target.id === 'liveHomeBtn') {
      if (isLiveHash()) {
        try {
          window.location.hash = '#/';
        } catch (err) {
          /* تجاهل */
        }
      }
      return;
    }
    if (target.id === 'liveCloseRoomBtn') {
      closeRoomHost();
      return;
    }
    if (target.id === 'liveAccountLoginBtn') {
      accountLogin();
      return;
    }
    if (target.id === 'liveAccountLogoutBtn') {
      accountLogout();
      return;
    }
    if (target.id === 'liveCreateBtn') {
      createRoom();
      return;
    }
    if (target.id === 'liveJoinBtn') {
      joinRoom();
      return;
    }
    if (target.id === 'liveCopyCode') {
      copyRoomCode();
      return;
    }
    if (target.classList.contains('door-chip') && target.dataset.door) {
      toggleLobbyDoor(target.dataset.door);
      return;
    }
    if (target.id === 'liveStartGameBtn') {
      startRoomGame();
      return;
    }
    if (target.classList.contains('lslot') && target.dataset.slot) {
      openSlotById(target.dataset.slot);
      return;
    }
    if (target.id === 'liveSkipBtn') {
      skipActiveSlot();
      return;
    }
    if (target.id === 'liveRevealBtn') {
      revealActiveSlot();
      return;
    }
    if (target.id === 'liveJudgeYes') {
      judgeActiveSlot(true);
      return;
    }
    if (target.id === 'liveJudgeNo') {
      judgeActiveSlot(false);
      return;
    }
    if (target.id === 'liveContinueBtn') {
      continueFromResult();
      return;
    }
    if (target.id === 'liveNewRoomBtn') {
      newRoomHost();
      return;
    }
    if (target.id === 'liveExitBtn') {
      exitRoomToHome();
    }
  }

  function handleLiveInput(event) {
    const target = event.target;
    if (!target) return;
    if (target.id === 'liveAccountUser') {
      accountUser = String(target.value || '').slice(0, 64);
      return;
    }
    if (target.id === 'liveNameInput') {
      playerName = String(target.value || '').slice(0, 24);
      writeStoredName(playerName.trim() ? playerName : null);
      return;
    }
    if (target.id === 'liveCodeInput') {
      const clean = String(target.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      target.value = clean;
      playerCode = clean;
      writeStoredCode(clean);
    }
  }

  function handleLiveKeydown(event) {
    if (event.key !== 'Enter') return;
    const target = event.target;
    if (!target) return;
    if (target.id === 'liveAccountPass') {
      event.preventDefault();
      accountLogin();
    } else if (target.id === 'liveNameInput') {
      event.preventDefault();
      if (canHostAccount()) createRoom();
    } else if (target.id === 'liveCodeInput') {
      event.preventDefault();
      joinRoom();
    }
  }

  function initLive() {
    if (initialized) return;
    initialized = true;

    liveScreen = $('#liveScreen');
    liveContent = $('#liveContent');
    liveOverlay = $('#liveOverlay');
    liveModal = $('#liveModal');
    liveCloseRoomBtn = $('#liveCloseRoomBtn');
    if (liveOverlay && liveOverlay.parentNode !== document.body) {
      document.body.appendChild(liveOverlay);
    }

    playerName = readStoredName();
    playerCode = readStoredCode();
    serverOffsetMs = readOffset();
    hasServerOffset = readStorage(CLOCK_KEY) != null;
    lobbyDoors = readStoredLobbyDoors();

    client = getClient();
    setupAccount();

    const btnLive = $('#btnLive');
    if (btnLive) {
      btnLive.addEventListener('click', function () {
        if (isLiveHash()) return;
        try {
          window.location.hash = '#/live';
        } catch (err) {
          /* تجاهل */
        }
      });
    }

    if (liveScreen) {
      liveScreen.addEventListener('click', handleLiveClick);
      liveScreen.addEventListener('input', handleLiveInput);
      liveScreen.addEventListener('keydown', handleLiveKeydown);
    }
    if (liveOverlay) liveOverlay.addEventListener('click', handleLiveClick);

    window.addEventListener('jeem:screen', function (event) {
      const name = event && event.detail && event.detail.name;
      if (name === 'live') enterLive();
      else leaveLive();
    });

    window.addEventListener('hashchange', function () {
      if (isLiveHash()) enterLive();
      else leaveLive();
    });

    window.addEventListener('popstate', function () {
      if (isLiveHash()) enterLive();
      else leaveLive();
    });

    if (isLiveHash()) enterLive();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLive);
  } else {
    initLive();
  }
})();
