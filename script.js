/* ============================================================
   جيم — لعبة أسئلة تنافسية بين فريقين
   منطق اللعبة (Vanilla JS، بلا أي خادم)
   ============================================================ */
(function () {
  'use strict';

  /* ===== ١) البيانات ===== */
  const STORAGE_KEY = 'jeem.quiz.state.v1';
  const HISTORY_KEY = 'jeem.quiz.history.v1';
  const HISTORY_WINDOW_MS = 86400000;
  const STATE_VERSION = 6;
  const DOORS = Array.isArray(window.JEEM_DOORS) ? window.JEEM_DOORS.slice() : [];
  const MIN_BOARD_DOORS = 2;
  const MAX_BOARD_DOORS = 8;
  const BOARD_DOORS = 8;

  /* اختيار الأبواب الافتراضي: أول ثمانية أبواب من المكتبة */
  function defaultSelection() {
    return DOORS.slice(0, BOARD_DOORS).map(function (door) { return door.id; });
  }

  const TEAM_KEYS = [1, 2];
  const SLOT_OWNERS = [1, 2];
  const DEFAULT_NAMES = { 1: 'الفريق الأول', 2: 'الفريق الثاني' };
  const TEAM_ICONS = ['star', 'crown', 'shield', 'flame', 'rocket', 'moon', 'sun', 'heart', 'diamond'];
  const DEFAULT_ICONS = { 1: 'star', 2: 'shield' };
  const ICON_LABELS = {
    star: 'النجمة',
    crown: 'التاج',
    shield: 'الدرع',
    flame: 'اللهب',
    rocket: 'الصاروخ',
    moon: 'الهلال',
    sun: 'الشمس',
    heart: 'القلب',
    diamond: 'الجوهرة'
  };
  const DIFFICULTY_ALIASES = {
    easy: 1,
    medium: 2,
    hard: 3,
    'very hard': 4,
    'سهل': 1,
    'متوسط': 2,
    'صعب': 3,
    'صعب جدًا': 4
  };

  /* بنك الأسئلة الكامل + مجموعات المستويات لكل باب */
  const bankMap = new Map();
  const bankQuestions = [];
  const pools = new Map();
  const seenQuestionKeys = new Set();

  function normalizeText(value) {
    return String(value == null ? '' : value)
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^\u0621-\u064Aa-zA-Z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function questionKey(q) {
    return normalizeText(q.question) + '|' + normalizeText(q.answer);
  }

  /* أنواع الوسائط المدعومة: نص، صورة/صور، ومقطع صوتي (mp3) */
  function normalizeQuestionType(value) {
    const type = String(value == null ? '' : value).trim().toLowerCase();
    if (type === 'image' || type === 'images') return type;
    if (type === 'audio' || type === 'sound' || type === 'mp3') return 'audio';
    return 'text';
  }

  function resolveDifficulty(raw, levels) {
    const value = raw.difficulty != null ? raw.difficulty : raw.level;
    if (typeof value === 'string') {
      const alias = DIFFICULTY_ALIASES[value.trim().toLowerCase()];
      if (alias) return alias;
    }

    const numeric = Number(value);
    if (Number.isInteger(numeric) && numeric >= 1 && numeric <= levels.length) return numeric;

    const pointCandidate = raw.points != null ? Number(raw.points) : Number(raw.level);
    const pointIndex = levels.indexOf(pointCandidate);
    if (pointIndex > -1) return pointIndex + 1;

    return 1;
  }

  function ingestDoor(door) {
    const levels = (Array.isArray(door.levels) ? door.levels : [100, 200, 300, 400])
      .map(Number)
      .filter(function (value) { return value > 0; });
    door.levels = Array.from(new Set(levels.length ? levels : [100, 200, 300, 400]));

    door.levels.forEach(function (points) {
      pools.set(door.id + '|' + points, []);
    });

    const source = Array.isArray(door.bank) ? door.bank
      : Array.isArray(door.questions) ? door.questions
        : [];
    const accepted = [];

    source.forEach(function (raw, index) {
      if (!raw || typeof raw !== 'object') return;

      const q = Object.assign({}, raw);
      const difficulty = resolveDifficulty(raw, door.levels);

      q.difficulty = difficulty;
      q.points = door.levels[difficulty - 1];
      q.doorId = door.id;
      q.doorName = door.name;
      q.type = normalizeQuestionType(q.type);
      q.question = String(q.question == null ? '' : q.question).trim();
      q.answer = String(q.answer == null ? '' : q.answer).trim();
      q.id = String(q.id == null ? '' : q.id).trim();

      if (!q.id) q.id = door.id + '-auto-' + (index + 1);
      if (!q.question || !q.answer) {
        console.warn('[جيم] سؤال بلا نص أو إجابة في الباب «' + door.name + '»:', q.id);
        return;
      }
      if (bankMap.has(q.id)) {
        console.warn('[جيم] معرّف سؤال مكرر (تم تجاهله):', q.id);
        return;
      }

      const signature = questionKey(q);
      if (seenQuestionKeys.has(signature)) {
        console.warn('[جيم] سؤال مكرر (تم تجاهله):', q.id);
        return;
      }

      seenQuestionKeys.add(signature);
      bankMap.set(q.id, q);
      bankQuestions.push(q);
      accepted.push(q);
      pools.get(door.id + '|' + q.points).push(q);
    });

    door.bank = accepted;
    door.questions = accepted;
  }

  DOORS.forEach(ingestDoor);

  /* تسجيل باب جديد في وقت التشغيل (مثل الأبواب الشخصية من Supabase) */
  function registerDoor(door) {
    if (!door || typeof door !== 'object') return false;
    const id = String(door.id == null ? '' : door.id).trim();
    if (!id) return false;
    if (DOORS.some(function (existing) { return existing && existing.id === id; })) return false;

    door.id = id;
    door.name = String(door.name == null ? '' : door.name).trim() || id;
    door.desc = String(door.desc != null ? door.desc : (door.description != null ? door.description : ''));
    door.icon = String(door.icon == null ? '' : door.icon).trim() || 'general';
    ingestDoor(door);
    DOORS.push(door);

    if (state && Array.isArray(state.selectedDoors)) {
      state.selectedDoors = cleanDoorSelection(state.selectedDoors);
    }
    renderDoorChips();
    return true;
  }

  /* إضافة أسئلة إلى البنك (مثل أسئلة الغرفة الشخصية لغير مالك الباب) */
  function registerQuestions(list) {
    if (!Array.isArray(list)) return 0;
    let added = 0;
    list.forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      const id = String(raw.id == null ? '' : raw.id).trim();
      if (!id || bankMap.has(id)) return;

      const doorId = String(raw.door_id != null ? raw.door_id
        : (raw.doorId != null ? raw.doorId : '')).trim();
      const door = DOORS.find(function (item) { return item.id === doorId; }) || null;
      const levels = door && Array.isArray(door.levels) && door.levels.length
        ? door.levels
        : [100, 200, 300, 400];
      const difficulty = resolveDifficulty(raw, levels);

      const q = Object.assign({}, raw);
      q.id = id;
      q.difficulty = difficulty;
      q.points = levels[difficulty - 1] != null ? levels[difficulty - 1] : levels[0];
      q.doorId = doorId;
      q.doorName = door ? door.name : doorId;
      q.type = normalizeQuestionType(q.type);
      q.question = String(q.question == null ? '' : q.question).trim();
      q.answer = String(q.answer == null ? '' : q.answer).trim();
      if (!q.question || !q.answer) return;

      const signature = questionKey(q);
      if (seenQuestionKeys.has(signature)) return;

      seenQuestionKeys.add(signature);
      bankMap.set(q.id, q);
      bankQuestions.push(q);
      added += 1;
    });
    return added;
  }

  const allQuestions = [];
  const questionMap = new Map();
  const doorQuestions = new Map();
  const slotMap = new Map();
  let TOTAL_PER_TEAM = 0;
  let FULL_BOARD_POINTS = 0;

  function slotKey(doorId, points, owner) {
    return doorId + '|' + points + '|' + owner;
  }

  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const temp = copy[i];
      copy[i] = copy[j];
      copy[j] = temp;
    }
    return copy;
  }

  /* سجل ظهور الأسئلة خلال آخر 24 ساعة (يُسجَّل عند فتح صفحة السؤال فقط) */
  function readHistory() {
    try {
      const raw = window.localStorage.getItem(HISTORY_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      const result = {};
      Object.keys(parsed).forEach(function (id) {
        const ts = Number(parsed[id]);
        if (id && Number.isFinite(ts) && ts > 0) result[id] = ts;
      });
      return result;
    } catch (err) {
      return {};
    }
  }

  function writeHistory(history) {
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch (err) {
      /* التخزين غير متاح: يستمر منع التكرار في الذاكرة فقط */
    }
  }

  let questionHistory = readHistory();

  function isRecentQuestion(id, now) {
    const ts = Number(questionHistory[id]);
    return Number.isFinite(ts) && ts > 0 && (now - ts) < HISTORY_WINDOW_MS;
  }

  function recordQuestionShown(q) {
    if (!q || !q.id) return;
    questionHistory[q.id] = Date.now();
    writeHistory(questionHistory);
  }

  function recordShown(id) {
    if (id && typeof id === 'object') {
      recordQuestionShown(id);
      return;
    }
    const key = String(id == null ? '' : id).trim();
    if (!key) return;
    recordQuestionShown({ id: key });
  }

  function pruneHistory() {
    const now = Date.now();
    const cleaned = {};
    Object.keys(questionHistory).forEach(function (id) {
      const ts = Number(questionHistory[id]);
      if (Number.isFinite(ts) && ts > 0 && (now - ts) < HISTORY_WINDOW_MS) {
        cleaned[id] = ts;
      }
    });
    questionHistory = cleaned;
    writeHistory(questionHistory);
  }

  function orderCandidates(list, avoid, now) {
    const available = [];
    const recent = [];
    list.forEach(function (q) {
      if (isRecentQuestion(q.id, now)) recent.push(q);
      else available.push(q);
    });

    const preferred = shuffle(available.filter(function (q) { return !avoid.has(q.id); }));
    const rest = shuffle(available.filter(function (q) { return avoid.has(q.id); }));
    const oldestRecent = recent.slice().sort(function (a, b) {
      return (Number(questionHistory[a.id]) || 0) - (Number(questionHistory[b.id]) || 0);
    });

    return preferred.concat(rest, oldestRecent);
  }

  /* توزيع جديد: سؤالان لكل مستوى (واحد لكل فريق) بلا أي تكرار */
  function drawAssignments(avoidIds) {
    const avoid = new Set((avoidIds || []).filter(Boolean).map(String));
    const usedIds = new Set();
    const usedKeys = new Set();
    const assignments = {};
    const now = Date.now();
    let shortfall = 0;

    function eligible(q) {
      return !usedIds.has(q.id) && !usedKeys.has(questionKey(q));
    }

    activeDoors().forEach(function (door) {
      door.levels.forEach(function (points) {
        const own = (pools.get(door.id + '|' + points) || []).filter(eligible);
        const ordered = orderCandidates(own, avoid, now);
        let picks = ordered.slice(0, SLOT_OWNERS.length);

        /* احتياط: إن كان بنك المستوى أقل من سؤالين نكمل من بقية مستويات الباب */
        if (picks.length < SLOT_OWNERS.length) {
          const fallback = [];
          door.levels.forEach(function (otherPoints) {
            if (otherPoints === points) return;
            fallback.push.apply(fallback, pools.get(door.id + '|' + otherPoints) || []);
          });
          const extras = orderCandidates(fallback.filter(eligible), avoid, now)
            .filter(function (q) { return picks.indexOf(q) === -1; });
          picks = picks.concat(extras.slice(0, SLOT_OWNERS.length - picks.length));
        }

        if (picks.length < SLOT_OWNERS.length) {
          shortfall += SLOT_OWNERS.length - picks.length;
          console.warn('[جيم] لا توجد أسئلة كافية في الباب «' + door.name + '» للمستوى ' + points + '.');
        }

        SLOT_OWNERS.forEach(function (owner, index) {
          const chosen = picks[index];
          if (!chosen) return;
          assignments[slotKey(door.id, points, owner)] = chosen.id;
          usedIds.add(chosen.id);
          usedKeys.add(questionKey(chosen));
        });
      });
    });

    return { assignments: assignments, shortfall: shortfall };
  }

  /* توزيع لوحة وضع الغرف: لكل باب ومستوى سؤال واحد لكل مقعد، بلا تكرار */
  function pickSlots(doorIds, seats) {
    const seatList = Array.from(new Set((Array.isArray(seats) ? seats : [])
      .map(Number)
      .filter(function (seat) { return Number.isInteger(seat) && seat >= 1 && seat <= 4; })))
      .sort(function (a, b) { return a - b; });

    const requestedDoors = Array.isArray(doorIds)
      ? doorIds.filter(function (id, index, arr) {
        return typeof id === 'string' && arr.indexOf(id) === index;
      })
      : [];
    const doorList = requestedDoors.map(function (id) {
      return DOORS.find(function (door) { return door.id === id; });
    }).filter(Boolean);

    if (!doorList.length || !seatList.length) return [];

    const avoid = new Set();
    const usedIds = new Set();
    const usedKeys = new Set();
    const slots = [];
    const now = Date.now();

    function eligible(q) {
      return !!q && !usedIds.has(q.id) && !usedKeys.has(questionKey(q));
    }

    doorList.forEach(function (door) {
      const levels = (Array.isArray(door.levels) && door.levels.length
        ? door.levels
        : [100, 200, 300, 400]).slice();

      levels.forEach(function (points, levelIndex) {
        const needed = seatList.length;
        const own = (pools.get(door.id + '|' + points) || []).filter(eligible);
        let picks = orderCandidates(own, avoid, now).slice(0, needed);

        /* احتياط: إن كان بنك المستوى أقل من عدد اللاعبين نكمل من بقية مستويات الباب */
        if (picks.length < needed) {
          const fallback = [];
          levels.forEach(function (otherPoints) {
            if (otherPoints === points) return;
            fallback.push.apply(fallback, pools.get(door.id + '|' + otherPoints) || []);
          });
          const extras = orderCandidates(fallback.filter(eligible), avoid, now)
            .filter(function (q) { return picks.indexOf(q) === -1; });
          picks = picks.concat(extras.slice(0, needed - picks.length));
        }

        if (picks.length < needed) {
          console.warn('[جيم] لا توجد أسئلة كافية في الباب «' + door.name + '» للمستوى ' + points + '.');
        }

        seatList.forEach(function (seat, index) {
          const chosen = picks[index];
          if (!chosen) return;
          usedIds.add(chosen.id);
          usedKeys.add(questionKey(chosen));
          slots.push({
            door_id: door.id,
            level: levelIndex + 1,
            points: points,
            seat: seat,
            question_id: chosen.id
          });
        });
      });
    });

    return slots;
  }

  function applyAssignments(assignments) {
    allQuestions.length = 0;
    questionMap.clear();
    slotMap.clear();
    doorQuestions.clear();

    activeDoors().forEach(function (door) {
      const active = [];

      door.levels.forEach(function (points) {
        SLOT_OWNERS.forEach(function (owner) {
          const key = slotKey(door.id, points, owner);
          const source = bankMap.get(assignments[key]);
          if (!source) return;
          if (questionMap.has(source.id)) {
            console.warn('[جيم] السؤال نفسه وُزّع في أكثر من زر (تم تجاهل التكرار):', source.id);
            return;
          }

          const q = Object.assign({}, source, { points: points, owner: owner });
          allQuestions.push(q);
          questionMap.set(q.id, q);
          slotMap.set(key, q);
          active.push(q);
        });
      });

      active.sort(function (a, b) {
        return a.points - b.points || a.owner - b.owner;
      });
      doorQuestions.set(door.id, active);
    });

    TOTAL_PER_TEAM = allQuestions.filter(function (q) { return q.owner === 1; }).length;
    FULL_BOARD_POINTS = allQuestions.reduce(function (sum, q) { return sum + q.points; }, 0);
  }

  /* التحقق من توزيع محفوظ قبل إعادة استخدامه */
  function validateAssignments(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const result = {};
    const used = new Set();
    const doors = activeDoors();

    for (let d = 0; d < doors.length; d += 1) {
      const door = doors[d];
      for (let l = 0; l < door.levels.length; l += 1) {
        const points = door.levels[l];
        for (let o = 0; o < SLOT_OWNERS.length; o += 1) {
          const owner = SLOT_OWNERS[o];
          const key = slotKey(door.id, points, owner);
          const id = typeof raw[key] === 'string' ? raw[key] : '';
          const q = bankMap.get(id);

          if (!q || q.doorId !== door.id || used.has(id)) return null;
          used.add(id);
          result[key] = id;
        }
      }
    }

    /* وجود مفاتيح لأبواب غير مختارة يعني أن التوزيع المحفوظ لم يعد صالحًا */
    for (const key in raw) {
      if (Object.prototype.hasOwnProperty.call(raw, key) &&
          !Object.prototype.hasOwnProperty.call(result, key)) {
        return null;
      }
    }

    return result;
  }

  /* ===== ٢) الحالة ===== */
  function defaultState() {
    /* الصفحة المفتوحة يحدّدها معرّفها في الرابط، لا تُحفظ هنا */
    return {
      v: STATE_VERSION,
      names: Object.assign({}, DEFAULT_NAMES),
      icons: Object.assign({}, DEFAULT_ICONS),
      selectedDoors: defaultSelection(),
      scores: { 1: 0, 2: 0 },
      played: [],
      turn: 1,
      assignments: {}
    };
  }

  function cleanName(value, team) {
    const name = String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, 20);
    return name || DEFAULT_NAMES[team];
  }

  function cleanIcon(value, fallback) {
    return TEAM_ICONS.indexOf(value) > -1 ? value : fallback;
  }

  /* تنظيف اختيار الأبواب المحفوظ: معرّفات صالحة، بلا تكرار، وبترتيب المكتبة */
  function cleanDoorSelection(raw) {
    const known = new Set(DOORS.map(function (door) { return door.id; }));
    const chosen = new Set((Array.isArray(raw) ? raw : []).filter(function (id) {
      return typeof id === 'string' && known.has(id);
    }));
    const ordered = DOORS.filter(function (door) { return chosen.has(door.id); })
      .map(function (door) { return door.id; });
    if (ordered.length < MIN_BOARD_DOORS || ordered.length > MAX_BOARD_DOORS) {
      return defaultSelection();
    }
    return ordered;
  }

  function readSavedState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;

      const next = defaultState();
      next.v = Number(parsed.v) || 0;
      next.names[1] = cleanName(parsed.names && parsed.names[1], 1);
      next.names[2] = cleanName(parsed.names && parsed.names[2], 2);
      next.icons[1] = cleanIcon(parsed.icons && parsed.icons[1], DEFAULT_ICONS[1]);
      next.icons[2] = cleanIcon(parsed.icons && parsed.icons[2], DEFAULT_ICONS[2]);
      if (next.icons[1] === next.icons[2]) {
        next.icons[2] = TEAM_ICONS.filter(function (name) { return name !== next.icons[1]; })[0];
      }
      next.scores[1] = Math.max(0, Math.floor(Number(parsed.scores && parsed.scores[1]) || 0));
      next.scores[2] = Math.max(0, Math.floor(Number(parsed.scores && parsed.scores[2]) || 0));
      next.selectedDoors = cleanDoorSelection(parsed.selectedDoors);
      next.turn = Number(parsed.turn) === 2 ? 2 : 1;
      next.assignments = parsed.assignments && typeof parsed.assignments === 'object'
        ? parsed.assignments
        : {};
      next.played = Array.from(new Set((Array.isArray(parsed.played) ? parsed.played : [])
        .filter(function (id) { return typeof id === 'string'; })));

      return next;
    } catch (err) {
      return null;
    }
  }

  const savedState = readSavedState();
  let state = savedState || defaultState();
  let migrated = false;

  /* أبواب اللوحة الحالية بحسب اختيار المذيع */
  function activeDoors() {
    return DOORS.filter(function (door) {
      return state.selectedDoors.indexOf(door.id) > -1;
    });
  }

  let assignments = savedState ? validateAssignments(savedState.assignments) : null;
  if (!assignments) {
    const previousIds = savedState && savedState.assignments
      ? Object.keys(savedState.assignments).map(function (key) { return savedState.assignments[key]; })
      : [];
    if (savedState) {
      state.scores = { 1: 0, 2: 0 };
      state.played = [];
      state.turn = 1;
      migrated = true;
    }
    assignments = drawAssignments(previousIds).assignments;
  }

  state.v = STATE_VERSION;
  state.assignments = assignments;
  applyAssignments(state.assignments);

  let playedSet = new Set(state.played);
  const hasOrphanPlayed = Array.from(playedSet).some(function (id) { return !questionMap.has(id); });
  if (hasOrphanPlayed) {
    state.scores = { 1: 0, 2: 0 };
    state.played = [];
    playedSet = new Set();
    migrated = true;
  }

  if (state.scores[1] + state.scores[2] > FULL_BOARD_POINTS) {
    state.scores[1] = 0;
    state.scores[2] = 0;
    state.played = [];
    playedSet = new Set();
  }

  let lastSnapshot = null;

  function drawNewBoard() {
    const previous = Object.keys(state.assignments || {}).map(function (key) {
      return state.assignments[key];
    });
    state.assignments = drawAssignments(previous).assignments;
    applyAssignments(state.assignments);
  }

  function hasProgress() {
    return state.scores[1] > 0 || state.scores[2] > 0 || playedSet.size > 0;
  }

  function save() {
    try {
      state.played = Array.from(playedSet);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      /* التخزين غير متاح: تستمر اللعبة في الذاكرة فقط */
    }
  }

  function other(team) {
    return team === 1 ? 2 : 1;
  }

  /* ===== ٣) مشتقات اللعبة ===== */
  function isPlayed(q) {
    return playedSet.has(q.id);
  }

  function remainingQuestions() {
    return allQuestions.filter(function (q) { return !isPlayed(q); });
  }

  function remainingPoints() {
    return remainingQuestions().reduce(function (sum, q) { return sum + q.points; }, 0);
  }

  function ownRemaining(team) {
    return allQuestions.filter(function (q) {
      return q.owner === team && !isPlayed(q);
    }).length;
  }

  function ownPlayed(team) {
    return allQuestions.filter(function (q) {
      return q.owner === team && isPlayed(q);
    }).length;
  }

  /* فريق أنهى كل أسئلته الاثنتين والثلاثين وكان متأخرًا: يحق له اللحاق */
  function isCatchupActive(team) {
    return ownRemaining(team) === 0 &&
      state.scores[team] < state.scores[other(team)] &&
      remainingQuestions().length > 0;
  }

  function canSelect(team, q) {
    if (!q || isPlayed(q)) return false;
    if (q.owner === team) return true;
    return isCatchupActive(team);
  }

  function gameStatus() {
    const remaining = remainingPoints();
    if (remainingQuestions().length === 0) {
      const diff = state.scores[1] - state.scores[2];
      return {
        over: true,
        reason: 'exhausted',
        winner: diff === 0 ? 0 : diff > 0 ? 1 : 2,
        remaining: 0
      };
    }
    const diff = Math.abs(state.scores[1] - state.scores[2]);
    if (diff > remaining) {
      return {
        over: true,
        reason: 'clinch',
        winner: state.scores[1] > state.scores[2] ? 1 : 2,
        remaining: remaining
      };
    }
    return { over: false, reason: '', winner: 0, remaining: remaining };
  }

  function nextTurn() {
    const candidate = other(state.turn);
    if (allQuestions.some(function (q) { return canSelect(candidate, q); })) return candidate;
    if (allQuestions.some(function (q) { return canSelect(state.turn, q); })) return state.turn;
    return candidate;
  }

  function ensureValidTurn() {
    if (gameStatus().over) return;
    if (allQuestions.some(function (q) { return canSelect(state.turn, q); })) return;
    state.turn = other(state.turn);
  }

  /* ===== ٤) عناصر DOM ===== */
  const $ = function (selector, root) {
    return (root || document).querySelector(selector);
  };

  const homeScreen = $('#homeScreen');
  const gameScreen = $('#gameScreen');
  const liveScreen = $('#liveScreen');
  const questionPage = $('#questionPage');
  const qBrandBtn = $('#btnQBrand');
  const qBrandMenu = $('#qBrandMenu');
  const siteFooter = $('#siteFooter');
  const homeStatus = $('#homeStatus');

  const boardEl = $('#board');
  const score1El = $('#score1');
  const score2El = $('#score2');
  const badge1 = $('#badge1');
  const badge2 = $('#badge2');
  const teamCard1 = $('#teamCard1');
  const teamCard2 = $('#teamCard2');
  const teamName1 = $('#teamName1');
  const teamName2 = $('#teamName2');
  const progress1 = $('#progress1');
  const progress2 = $('#progress2');
  const bar1 = $('#bar1');
  const bar2 = $('#bar2');
  const turnNameEl = $('#turnName');
  const turnLabelEl = $('#turnLabel');
  const swapTurnBtn = $('#btnSwapTurn');
  const remainingPointsEl = $('#remainingPoints');
  const catchupBanner = $('#catchupBanner');
  const catchupText = $('#catchupText');
  const catchupIconUse = $('#catchupIconUse');

  const qDoor = $('#qDoor');
  const qPoints = $('#qPoints');
  const qOwner = $('#qOwner');
  const qText = $('#qText');
  const qMedia = $('#qMedia');
  const qNote = $('#qNote');
  const qBody = $('#qBody');
  const qTimer = $('#qTimer');
  const answerBlock = $('#answerBlock');
  const aText = $('#aText');
  const stageQuestion = $('#stageQuestion');
  const stageAnswer = $('#stageAnswer');
  const awardPts1 = $('#awardPts1');
  const awardPts2 = $('#awardPts2');

  const setupOverlay = $('#setupOverlay');
  const setupName1 = $('#setupName1');
  const setupName2 = $('#setupName2');
  const setupIcons1 = $('#setupIcons1');
  const setupIcons2 = $('#setupIcons2');
  const setupBadge1 = $('#setupBadge1');
  const setupBadge2 = $('#setupBadge2');
  const setupDoors = $('#setupDoors');
  const setupDoorsCount = $('#setupDoorsCount');
  const setupRestartWrap = $('#setupRestartWrap');
  const setupRestartChk = $('#setupRestart');

  const helpOverlay = $('#helpOverlay');
  const endOverlay = $('#endOverlay');
  const endReason = $('#endReason');
  const endTitle = $('#endTitle');
  const endScores = $('#endScores');
  const endNote = $('#endNote');
  const endUndoBtn = $('#btnEndUndo');
  const confirmOverlay = $('#confirmOverlay');
  const confirmTitle = $('#confirmTitle');
  const confirmText = $('#confirmText');
  const confirmYes = $('[data-confirm="yes"]', confirmOverlay);
  const confirmNo = $('[data-confirm="no"]', confirmOverlay);

  const toastEl = $('#toast');
  const toastText = $('#toastText');

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  let currentQuestion = null;
  let revealed = false;
  let currentScreen = 'home';
  let toastTimer = null;
  let endTimer = null;
  let confirmResolve = null;
  let setupDraftIcons = Object.assign({}, DEFAULT_ICONS);
  let setupDraftDoors = defaultSelection();
  let counterStart = 0;
  let counterTimer = null;
  const openOverlays = new Set();

  /* ===== ٥) أدوات مساعدة ===== */
  function makeIcon(name) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', '#i-' + name);
    svg.appendChild(use);
    return svg;
  }

  function setIcon(container, name) {
    if (!container) return;
    container.replaceChildren(makeIcon(name));
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function formatNumber(value) {
    return Number(value || 0).toLocaleString('en-US');
  }

  function formatClock(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
  }

  function startCounter(startedAt) {
    stopCounter();
    counterStart = Number(startedAt) > 0 ? Number(startedAt) : Date.now();
    if (qTimer) qTimer.textContent = formatClock(Date.now() - counterStart);
    counterTimer = window.setInterval(function () {
      if (qTimer) qTimer.textContent = formatClock(Date.now() - counterStart);
    }, 250);
  }

  function stopCounter() {
    if (counterTimer) {
      window.clearInterval(counterTimer);
      counterTimer = null;
    }
  }

  function animateScore(node, target) {
    const from = Number(node.dataset.value || 0);
    node.dataset.value = String(target);
    if (reduceMotion || from === target) {
      node.textContent = formatNumber(target);
      return;
    }
    if (node._raf) cancelAnimationFrame(node._raf);
    const started = performance.now();
    const duration = 460;

    function step(now) {
      const progress = Math.min(1, (now - started) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      node.textContent = formatNumber(Math.round(from + (target - from) * eased));
      if (progress < 1) {
        node._raf = requestAnimationFrame(step);
      } else {
        node.textContent = formatNumber(target);
      }
    }
    node._raf = requestAnimationFrame(step);
  }

  function toastOpen(message) {
    toastText.textContent = message;

    window.clearTimeout(toastTimer);
    toastEl.hidden = false;
    requestAnimationFrame(function () {
      toastEl.classList.add('is-open');
    });
    toastTimer = window.setTimeout(toastClose, 3800);
  }

  function toastClose() {
    window.clearTimeout(toastTimer);
    toastEl.classList.remove('is-open');
    window.setTimeout(function () {
      if (!toastEl.classList.contains('is-open')) toastEl.hidden = true;
    }, 200);
  }

  /* ===== ٦) الشاشات والتوجيه ===== */
  /* لكل صفحة معرّف مستقل في الرابط: #/ للرئيسية، #/board للوحة، #/q/<id> للسؤال */
  const ROUTES = { home: '#/', board: '#/board' };
  let lastRoute = null;

  function safeDecode(value) {
    try {
      return decodeURIComponent(value);
    } catch (err) {
      return value;
    }
  }

  function questionRoute(id) {
    return '#/q/' + encodeURIComponent(id);
  }

  function parseRoute(raw) {
    const path = String(raw || '').replace(/^#/, '');
    if (!path || path === '/') return { name: 'home' };

    const parts = path.split('/').filter(Boolean).map(safeDecode);
    const head = String(parts[0] || '').toLowerCase();

    if (head === 'board' || head === 'game') return { name: 'board' };
    if (head === 'live') return { name: 'live' };
    if (head === 'q' || head === 'question') {
      return parts[1] ? { name: 'question', id: parts[1] } : { name: 'home' };
    }
    return { name: 'home' };
  }

  function routeHash(route) {
    if (route.name === 'question' && route.id) return questionRoute(route.id);
    if (route.name === 'board') return ROUTES.board;
    if (route.name === 'live') return '#/live';
    return ROUTES.home;
  }

  /* تغيير عنوان الصفحة فقط؛ الرسم يتم في مكان الاستدعاء */
  function setRoute(hash, mode) {
    lastRoute = hash;
    if ((window.location.hash || '') === hash) return;
    try {
      if (mode === 'replace') window.history.replaceState(null, '', hash);
      else window.history.pushState(null, '', hash);
    } catch (err) {
      /* بعض بيئات file:// تمنع تعديل التاريخ — يبقى التوجيه الداخلي عاملًا */
    }
  }

  /* فتح الصفحة المطابقة للرابط الحالي (عند التحميل أو الرجوع/التقدّم) */
  function applyRoute() {
    const hash = window.location.hash || '';
    const route = parseRoute(hash);
    const canonical = routeHash(route);

    if (hash !== canonical) {
      try {
        window.history.replaceState(null, '', canonical);
      } catch (err) {
        /* تجاهل: يبقى التوجيه الداخلي عاملًا */
      }
    }
    if (canonical === lastRoute) return;
    lastRoute = canonical;
    closeAllOverlays();

    if (route.name === 'question') {
      const q = questionMap.get(route.id);
      if (!q || playedSet.has(q.id) || gameStatus().over) {
        if (currentQuestion) {
          currentQuestion = null;
          revealed = false;
          stopCounter();
        }
        setRoute(ROUTES.board, 'replace');
        showScreen('game');
        return;
      }
      openQuestion(q);
      return;
    }

    if (currentQuestion) {
      currentQuestion = null;
      revealed = false;
      stopCounter();
    }

    if (route.name === 'board') showScreen('game');
    else if (route.name === 'live') showScreen('live');
    else showScreen('home');
  }

  function showScreen(name) {
    currentScreen = name;
    if (name !== 'question') closeBrandMenu(false);
    homeScreen.hidden = name !== 'home';
    gameScreen.hidden = name !== 'game';
    if (liveScreen) liveScreen.hidden = name !== 'live';
    questionPage.hidden = name !== 'question';
    siteFooter.hidden = name === 'question' || name === 'live';
    if (name !== 'question') {
      stopCounter();
      stopMediaPlayback();
    }
    if (name === 'home') updateHomeStatus();
    window.scrollTo(0, 0);
    save();
    if (typeof window.CustomEvent === 'function') {
      window.dispatchEvent(new window.CustomEvent('jeem:screen', { detail: { name: name } }));
    }
  }

  function updateHomeStatus() {
    if (!homeStatus) return;
    if (!hasProgress()) {
      homeStatus.hidden = true;
      homeStatus.textContent = '';
      return;
    }
    const status = gameStatus();
    homeStatus.hidden = false;
    homeStatus.textContent = 'لعبة محفوظة — ' + state.names[1] + ': ' + formatNumber(state.scores[1]) +
      ' · ' + state.names[2] + ': ' + formatNumber(state.scores[2]) +
      (status.over ? ' · انتهت' : '');
  }

  function focusables(root) {
    return Array.prototype.slice.call(
      root.querySelectorAll(
        'button:not([disabled]):not([hidden]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter(function (node) {
      return node.offsetParent !== null;
    });
  }

  function openOverlay(overlay, preferredFocus) {
    if (!overlay) return;
    if (overlay.hidden) overlay._returnFocus = document.activeElement;
    overlay.hidden = false;
    openOverlays.add(overlay);
    document.documentElement.classList.add('is-locked');
    void overlay.offsetWidth;
    overlay.classList.add('is-open');

    const dialog = $('.dialog', overlay);
    window.setTimeout(function () {
      const target = preferredFocus || (dialog && focusables(dialog)[0]) || dialog;
      if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
    }, 40);
  }

  function closeOverlay(overlay) {
    if (!overlay || overlay.hidden) return;
    overlay.classList.remove('is-open');
    openOverlays.delete(overlay);

    const preferred = overlay._returnFocus;
    overlay._returnFocus = null;

    window.setTimeout(function () {
      if (!overlay.classList.contains('is-open')) overlay.hidden = true;
      if (openOverlays.size === 0) document.documentElement.classList.remove('is-locked');
    }, 190);

    if (openOverlays.size === 0) {
      window.setTimeout(function () {
        let target = preferred;
        const visible = target && target.isConnected && target.getClientRects().length > 0;
        if (!visible) target = document.querySelector('.qbtn.is-open') || swapTurnBtn;
        if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
      }, 200);
    }
  }

  function topOverlay() {
    let top = null;
    openOverlays.forEach(function (overlay) {
      if (!overlay.hidden) top = overlay;
    });
    return top;
  }

  /* عند الانتقال إلى صفحة أخرى تُغلق أي نافذة مفتوحة فوق الصفحة السابقة */
  function closeAllOverlays() {
    if (confirmResolve) resolveConfirm(false);
    Array.from(openOverlays).forEach(function (overlay) {
      if (overlay !== confirmOverlay) closeOverlay(overlay);
    });
  }

  function askConfirm(options) {
    confirmTitle.textContent = options.title || 'تأكيد';
    confirmText.textContent = options.text || '';
    confirmYes.textContent = options.confirmLabel || 'تأكيد';
    openOverlay(confirmOverlay, confirmYes);

    return new Promise(function (resolve) {
      confirmResolve = resolve;
    });
  }

  function resolveConfirm(answer) {
    if (!confirmResolve) return;
    const resolve = confirmResolve;
    confirmResolve = null;
    closeOverlay(confirmOverlay);
    resolve(answer);
  }

  /* ===== ٧) رسم لوحة النتائج ===== */
  function renderTeamBadges() {
    setIcon(badge1, state.icons[1]);
    setIcon(badge2, state.icons[2]);
  }

  function renderScoreboard() {
    const status = gameStatus();

    animateScore(score1El, state.scores[1]);
    animateScore(score2El, state.scores[2]);
    renderTeamBadges();

    teamCard1.classList.toggle('is-active', !status.over && state.turn === 1);
    teamCard2.classList.toggle('is-active', !status.over && state.turn === 2);
    teamCard1.classList.toggle('is-leader', state.scores[1] > state.scores[2]);
    teamCard2.classList.toggle('is-leader', state.scores[2] > state.scores[1]);

    turnLabelEl.textContent = status.over ? 'انتهت المسابقة' : 'الدور الآن';
    turnNameEl.textContent = status.over
      ? (status.winner ? 'الفائز: ' + state.names[status.winner] : 'تعادل الفريقان')
      : state.names[state.turn];

    progress1.textContent = ownPlayed(1) + ' / ' + TOTAL_PER_TEAM + ' سؤال';
    progress2.textContent = ownPlayed(2) + ' / ' + TOTAL_PER_TEAM + ' سؤال';
    bar1.style.width = (TOTAL_PER_TEAM ? (ownPlayed(1) / TOTAL_PER_TEAM) * 100 : 0) + '%';
    bar2.style.width = (TOTAL_PER_TEAM ? (ownPlayed(2) / TOTAL_PER_TEAM) * 100 : 0) + '%';

    remainingPointsEl.textContent = formatNumber(status.remaining);

    const swapLabel = swapTurnBtn.querySelector('span');
    const swapIconUse = swapTurnBtn.querySelector('use');
    if (status.over) {
      swapLabel.textContent = 'النتيجة النهائية';
      swapIconUse.setAttribute('href', '#i-trophy');
      swapTurnBtn.title = 'عرض نتيجة اللعبة';
    } else {
      swapLabel.textContent = 'تبديل الدور';
      swapIconUse.setAttribute('href', '#i-swap');
      swapTurnBtn.title = 'تبديل الدور يدويًا';
    }
  }

  /* ===== ٨) رسم اللوحة ===== */
  function syncTeamNameLabels() {
    TEAM_KEYS.forEach(function (team) {
      Array.prototype.forEach.call(document.querySelectorAll('[data-team-name="' + team + '"]'), function (node) {
        node.textContent = state.names[team];
      });
    });
  }

  function renderBoard() {
    const status = gameStatus();
    const fragment = document.createDocumentFragment();

    activeDoors().forEach(function (door) {
      const questions = doorQuestions.get(door.id) || [];
      const playedCount = questions.filter(isPlayed).length;

      const card = el('section', 'door');
      card.dataset.door = door.id;
      if (questions.length && playedCount === questions.length) card.classList.add('is-complete');

      const head = el('header', 'door__head');
      const iconBox = el('span', 'door__icon');
      iconBox.appendChild(makeIcon(door.icon || 'general'));
      head.appendChild(iconBox);
      head.appendChild(el('h2', 'door__title', door.name));
      head.appendChild(el('span', 'door__count', playedCount + ' / ' + questions.length));
      card.appendChild(head);

      const levels = el('div', 'door__levels');

      door.levels.forEach(function (level) {
        TEAM_KEYS.forEach(function (owner) {
          const q = slotMap.get(door.id + '|' + level + '|' + owner);
          const btn = el('button', 'qbtn');
          btn.type = 'button';
          btn.dataset.owner = String(owner);

          if (!q) {
            btn.disabled = true;
            btn.classList.add('is-played');
            btn.textContent = '—';
            btn.setAttribute('aria-label', door.name + ' — سؤال غير متوفر');
            levels.appendChild(btn);
            return;
          }

          btn.dataset.id = q.id;

          const teamDot = el('span', 'qbtn__team');
          teamDot.appendChild(makeIcon(state.icons[owner]));
          const pts = el('span', 'qbtn__pts', formatNumber(q.points));
          btn.appendChild(teamDot);
          btn.appendChild(pts);

          const baseLabel = door.name + ' — ' + formatNumber(q.points) + ' نقطة — سؤال ' + state.names[owner];

          if (isPlayed(q)) {
            btn.classList.add('is-played');
            btn.disabled = true;
            btn.setAttribute('aria-label', baseLabel + ' — لُعب');
          } else if (status.over) {
            btn.classList.add('is-locked');
            btn.disabled = true;
            btn.setAttribute('aria-label', baseLabel + ' — انتهت اللعبة');
          } else if (canSelect(state.turn, q)) {
            btn.classList.add('is-open');
            if (owner === state.turn) btn.classList.add('is-active-team');
            if (owner !== state.turn) {
              btn.classList.add('is-catchup');
              btn.appendChild(el('span', 'qbtn__flag', 'لحاق'));
              btn.setAttribute('aria-label', baseLabel + ' — فرصة لحاق');
            } else {
              btn.setAttribute('aria-label', baseLabel + ' — متاح');
            }
          } else {
            btn.classList.add('is-locked');
            btn.disabled = true;
            btn.setAttribute('aria-label', baseLabel + ' — مقفل الآن');
            btn.title = 'هذا السؤال للفريق الآخر. بدّل الدور أو انتظر فرصة اللحاق.';
          }

          levels.appendChild(btn);
        });
      });

      card.appendChild(levels);
      fragment.appendChild(card);
    });

    boardEl.replaceChildren(fragment);
  }

  /* ===== ٩) شريط اللحاق / النهاية ===== */
  function renderBanner() {
    const status = gameStatus();

    if (status.over) {
      catchupBanner.hidden = false;
      catchupBanner.classList.add('catchup--end');
      if (catchupIconUse) catchupIconUse.setAttribute('href', '#i-trophy');
      catchupText.textContent = 'انتهت المسابقة. اضغط «النتيجة النهائية» في لوحة النتائج لعرض الفائز.';
      return;
    }

    catchupBanner.classList.remove('catchup--end');
    if (catchupIconUse) catchupIconUse.setAttribute('href', '#i-bolt');

    const catchupTeam = TEAM_KEYS.filter(isCatchupActive)[0] || 0;
    if (!catchupTeam) {
      catchupBanner.hidden = true;
      catchupText.textContent = '';
      return;
    }

    catchupBanner.hidden = false;
    catchupText.textContent =
      state.names[catchupTeam] + ' أنهى أسئلته كلها وهو متأخر في النقاط — يُسمح له باختيار أسئلة الفريق الآخر (المعلّمة بـ «لحاق»).';
  }

  function renderAll() {
    renderScoreboard();
    renderBoard();
    renderBanner();
  }

  /* ===== ١٠) بيانات الفريقين ===== */
  function renderSetupIcons() {
    [[setupIcons1, 1], [setupIcons2, 2]].forEach(function (pair) {
      const wrap = pair[0];
      const team = pair[1];
      if (!wrap) return;

      const fragment = document.createDocumentFragment();
      TEAM_ICONS.forEach(function (name) {
        const btn = el('button', 'icon-pick');
        btn.type = 'button';
        btn.dataset.icon = name;
        btn.setAttribute('aria-label', ICON_LABELS[name] || name);
        btn.setAttribute('aria-pressed', setupDraftIcons[team] === name ? 'true' : 'false');
        if (setupDraftIcons[team] === name) btn.classList.add('is-selected');
        btn.appendChild(makeIcon(name));
        fragment.appendChild(btn);
      });
      wrap.replaceChildren(fragment);

      setIcon(team === 1 ? setupBadge1 : setupBadge2, setupDraftIcons[team]);
    });
  }

  function selectSetupIcon(team, icon) {
    if (TEAM_ICONS.indexOf(icon) === -1) return;
    const opponent = other(team);
    if (setupDraftIcons[opponent] === icon) setupDraftIcons[opponent] = setupDraftIcons[team];
    setupDraftIcons[team] = icon;
    renderSetupIcons();
  }

  /* أزرار اختيار الأبواب داخل نافذة الإعداد */
  function renderDoorChips() {
    if (!setupDoors) return;
    const atMax = setupDraftDoors.length >= MAX_BOARD_DOORS;
    const fragment = document.createDocumentFragment();

    DOORS.forEach(function (door) {
      const selected = setupDraftDoors.indexOf(door.id) > -1;
      const locked = !selected && atMax;
      const btn = el('button', 'door-chip');
      btn.type = 'button';
      btn.dataset.door = door.id;
      btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
      if (selected) btn.classList.add('is-selected');
      if (locked) {
        btn.disabled = true;
        btn.classList.add('is-disabled');
        btn.title = 'الحد الأقصى ' + MAX_BOARD_DOORS + ' أبواب — أزل بابًا أولًا';
        btn.setAttribute('aria-label', door.name + ' — ' + btn.title);
      } else {
        btn.setAttribute('aria-label', door.name + (selected ? ' — مختار' : ' — غير مختار'));
      }
      btn.appendChild(makeIcon(door.icon || 'general'));
      btn.appendChild(el('span', 'door-chip__name', door.name));
      fragment.appendChild(btn);
    });

    setupDoors.replaceChildren(fragment);
    if (setupDoorsCount) {
      setupDoorsCount.textContent = setupDraftDoors.length + ' من ' + DOORS.length;
    }
  }

  function toggleSetupDoor(id) {
    const index = setupDraftDoors.indexOf(id);
    if (index > -1) {
      if (setupDraftDoors.length <= MIN_BOARD_DOORS) {
        toastOpen('يجب اختيار ' + MIN_BOARD_DOORS + ' أبواب على الأقل.');
        return;
      }
      setupDraftDoors.splice(index, 1);
    } else {
      if (setupDraftDoors.length >= MAX_BOARD_DOORS) {
        toastOpen('يمكن اختيار ' + MAX_BOARD_DOORS + ' أبواب كحد أقصى.');
        return;
      }
      setupDraftDoors.push(id);
    }
    setupDraftDoors = DOORS.filter(function (door) {
      return setupDraftDoors.indexOf(door.id) > -1;
    }).map(function (door) { return door.id; });
    renderDoorChips();
  }

  function openSetup() {
    setupDraftIcons = { 1: state.icons[1], 2: state.icons[2] };
    setupDraftDoors = state.selectedDoors.slice();
    setupName1.value = state.names[1];
    setupName2.value = state.names[2];
    setupRestartWrap.hidden = !hasProgress();
    setupRestartChk.checked = false;
    renderSetupIcons();
    renderDoorChips();
    openOverlay(setupOverlay, setupName1);
  }

  async function startGameFromSetup() {
    const restart = !setupRestartWrap.hidden && setupRestartChk.checked;
    const nextDoors = cleanDoorSelection(setupDraftDoors);
    const doorsChanged = nextDoors.join('|') !== state.selectedDoors.join('|');

    if (doorsChanged && hasProgress()) {
      const confirmed = await askConfirm({
        title: 'تغيير الأبواب',
        text: 'سيتم اعتماد الأبواب الجديدة وصفّر النقاط وفتح كل الأبواب من جديد. أسماء الفريقين وأيقوناتهما ستبقى كما هي.',
        confirmLabel: 'ابدأ من جديد'
      });
      if (!confirmed) return;
    }

    state.names = {
      1: cleanName(setupName1.value, 1),
      2: cleanName(setupName2.value, 2)
    };
    state.icons = { 1: setupDraftIcons[1], 2: setupDraftIcons[2] };

    if (doorsChanged) {
      state.selectedDoors = nextDoors;
      resetProgress({ save: false });
      drawNewBoard();
    } else if (restart) {
      resetProgress({ save: false });
      drawNewBoard();
    }
    save();

    teamName1.value = state.names[1];
    teamName2.value = state.names[2];
    syncTeamNameLabels();
    if (doorsChanged || restart) ensureValidTurn();
    renderAll();

    closeOverlay(setupOverlay);
    setRoute(ROUTES.board);
    showScreen('game');

    let message = 'بدأت اللعبة — بالتوفيق للفريقين!';
    if (doorsChanged) message = 'تم اعتماد الأبواب الجديدة وبدأت لعبة جديدة — بالتوفيق للفريقين!';
    else if (restart) message = 'لعبة جديدة بتوزيع جديد — بالتوفيق للفريقين!';
    toastOpen(message);
  }

  /* ===== ١١) صفحة السؤال ===== */
  function stopMediaPlayback() {
    if (!qMedia) return;
    Array.prototype.forEach.call(qMedia.querySelectorAll('audio'), function (player) {
      try {
        player.pause();
      } catch (err) {
        /* تجاهل: بعض المتصفحات تمنع الإيقاف قبل بدء التحميل */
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

  function buildMedia(q) {
    stopMediaPlayback();
    qMedia.replaceChildren();

    const images = imageMediaItems(q);
    const audios = audioMediaItems(q);
    const total = images.length + audios.length;

    if (!total) {
      qMedia.hidden = true;
      delete qMedia.dataset.count;
      return;
    }

    qMedia.hidden = false;
    qMedia.dataset.count = String(total);

    images.forEach(function (item) {
      qMedia.appendChild(buildImageTile(item));
    });
    audios.forEach(function (item) {
      qMedia.appendChild(buildAudioTile(item));
    });
  }

  function openQuestion(q) {
    if (!q) return;
    currentQuestion = q;
    revealed = false;
    recordQuestionShown(q);

    qDoor.textContent = q.doorName;
    qPoints.textContent = formatNumber(q.points) + ' نقطة';
    qOwner.textContent = 'سؤال ' + state.names[q.owner];
    qOwner.dataset.owner = String(q.owner);
    qText.textContent = q.question;

    const hasAudio = q.type === 'audio' || !!q.audio ||
      (Array.isArray(q.audios) && q.audios.length > 0);
    qNote.hidden = !q.hint || q.type === 'image' || hasAudio;
    qNote.textContent = q.hint || '';

    buildMedia(q);

    answerBlock.hidden = true;
    aText.textContent = '';
    stageQuestion.hidden = false;
    stageAnswer.hidden = true;
    awardPts1.textContent = '+' + formatNumber(q.points);
    awardPts2.textContent = '+' + formatNumber(q.points);

    setRoute(questionRoute(q.id));
    if (qBody) qBody.scrollTop = 0;

    showScreen('question');
    startCounter(Date.now());

    window.setTimeout(function () {
      const revealBtn = $('#btnReveal');
      if (revealBtn) revealBtn.focus({ preventScroll: true });
    }, 60);
  }

  function revealAnswer() {
    if (!currentQuestion || revealed) return;
    revealed = true;
    aText.textContent = currentQuestion.answer;
    answerBlock.hidden = false;
    stageQuestion.hidden = true;
    stageAnswer.hidden = false;

    requestAnimationFrame(function () {
      answerBlock.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
    });
    window.setTimeout(function () {
      if (questionPage) questionPage.focus({ preventScroll: true });
    }, 30);
  }

  function finishQuestionView() {
    currentQuestion = null;
    revealed = false;
    stopCounter();
    stopMediaPlayback();
    showScreen('game');
  }

  function closeQuestion() {
    if (!currentQuestion) return;
    const id = currentQuestion.id;
    finishQuestionView();
    setRoute(ROUTES.board, 'replace');
    const btn = boardEl.querySelector('.qbtn[data-id="' + id + '"]');
    window.setTimeout(function () {
      if (btn && !btn.disabled) btn.focus({ preventScroll: true });
      else if (swapTurnBtn) swapTurnBtn.focus({ preventScroll: true });
    }, 60);
  }

  /* ===== ١١-ب) قائمة الشعار في صفحة السؤال ===== */
  function openBrandMenu() {
    if (!qBrandBtn || !qBrandMenu) return;
    qBrandMenu.hidden = false;
    qBrandBtn.setAttribute('aria-expanded', 'true');
    const first = focusables(qBrandMenu)[0];
    if (first) first.focus({ preventScroll: true });
  }

  function closeBrandMenu(restoreFocus) {
    if (!qBrandMenu || qBrandMenu.hidden) return;
    qBrandMenu.hidden = true;
    if (qBrandBtn) qBrandBtn.setAttribute('aria-expanded', 'false');
    if (restoreFocus && qBrandBtn && qBrandBtn.isConnected &&
        typeof qBrandBtn.focus === 'function' && qBrandBtn.getClientRects().length > 0) {
      qBrandBtn.focus({ preventScroll: true });
    }
  }

  function toggleBrandMenu() {
    if (!qBrandBtn || !qBrandMenu) return;
    if (qBrandMenu.hidden) openBrandMenu();
    else closeBrandMenu(true);
  }

  function handleBrandMenuAction(action) {
    closeBrandMenu(false);
    if (action === 'board') {
      if (currentQuestion) closeQuestion();
      else {
        setRoute(ROUTES.board, 'replace');
        showScreen('game');
      }
    } else if (action === 'help') {
      openOverlay(helpOverlay, $('.dialog--help .btn--primary'));
    } else if (action === 'home') {
      goHome();
    }
  }

  /* ===== ١٢) الإسناد والتراجع ===== */
  function snapshot() {
    return {
      scores: { 1: state.scores[1], 2: state.scores[2] },
      played: Array.from(playedSet),
      turn: state.turn
    };
  }

  function restore(snap) {
    state.scores = { 1: snap.scores[1], 2: snap.scores[2] };
    playedSet = new Set(snap.played.filter(function (id) { return questionMap.has(id); }));
    state.played = Array.from(playedSet);
    state.turn = snap.turn === 2 ? 2 : 1;
  }

  function undoLast() {
    if (!lastSnapshot) return;
    window.clearTimeout(endTimer);
    endTimer = null;
    restore(lastSnapshot);
    lastSnapshot = null;
    ensureValidTurn();
    save();
    closeOverlay(endOverlay);
    renderAll();
    toastOpen('تم التراجع عن آخر إسناد.');
  }

  function award(answer) {
    if (!currentQuestion || !revealed) return;
    const q = currentQuestion;
    if (isPlayed(q)) return;

    const winner = answer === '1' ? 1 : answer === '2' ? 2 : 0;
    lastSnapshot = snapshot();

    if (winner) state.scores[winner] += q.points;
    playedSet.add(q.id);
    state.played = Array.from(playedSet);

    state.turn = nextTurn();
    save();

    finishQuestionView();
    setRoute(ROUTES.board, 'replace');
    renderAll();

    const message = winner
      ? 'أُضيفت ' + formatNumber(q.points) + ' نقطة إلى ' + state.names[winner] + ' — ' + q.doorName
      : 'لم تُمنح نقاط في سؤال ' + q.doorName;

    toastOpen(message);

    const status = gameStatus();
    if (status.over) {
      window.clearTimeout(endTimer);
      endTimer = window.setTimeout(showEnd, 520);
    }
  }

  /* ===== ١٣) نهاية اللعبة ===== */
  function showEnd() {
    const result = gameStatus();
    if (!result.over) {
      window.clearTimeout(endTimer);
      endTimer = null;
      return;
    }
    const names = state.names;

    toastClose();
    renderScoreboard();
    if (endUndoBtn) endUndoBtn.hidden = !lastSnapshot;

    endReason.textContent = result.reason === 'clinch'
      ? 'حسم مبكر — الفارق أكبر من النقاط المتبقية'
      : 'لُعبت كل أسئلة اللوحة';

    if (result.winner) {
      endTitle.textContent = 'الفائز: ' + names[result.winner];
    } else {
      endTitle.textContent = 'تعادل الفريقان';
    }

    endScores.replaceChildren();
    TEAM_KEYS.forEach(function (team) {
      const card = el('div', 'end__team');
      card.dataset.team = String(team);
      if (result.winner === team) card.classList.add('is-winner');

      const head = el('span', 'end__team-head');
      const iconBox = el('span', 'end__team-icon');
      iconBox.appendChild(makeIcon(state.icons[team]));
      head.appendChild(iconBox);
      head.appendChild(el('span', 'end__team-name', names[team]));
      card.appendChild(head);
      card.appendChild(el('span', 'end__team-score', formatNumber(state.scores[team])));
      endScores.appendChild(card);
    });

    const diff = Math.abs(state.scores[1] - state.scores[2]);
    if (result.reason === 'clinch') {
      endNote.textContent = 'الفارق ' + formatNumber(diff) + ' نقطة، والمتبقي على اللوحة ' +
        formatNumber(result.remaining) + ' نقطة فقط، لذا لا يمكن تعويض الفارق.';
    } else if (result.winner) {
      endNote.textContent = 'اكتملت كل أسئلة اللوحة بفارق ' + formatNumber(diff) + ' نقطة.';
    } else {
      endNote.textContent = 'اكتملت كل أسئلة اللوحة بالتعادل.';
    }

    openOverlay(endOverlay);
  }

  /* ===== ١٤) لعبة جديدة ===== */
  function resetProgress(options) {
    pruneHistory();
    state.scores = { 1: 0, 2: 0 };
    playedSet = new Set();
    state.played = [];
    state.turn = 1;
    lastSnapshot = null;
    window.clearTimeout(endTimer);
    endTimer = null;
    closeOverlay(endOverlay);
    if (!options || options.save !== false) save();
  }

  async function newGame() {
    const confirmed = await askConfirm({
      title: 'لعبة جديدة',
      text: 'سيتم صفر النقاط وإعادة فتح كل الأبواب. أسماء الفريقين وأيقوناتهما ستبقى كما هي.',
      confirmLabel: 'ابدأ من جديد'
    });
    if (!confirmed) return;

    resetProgress({ save: false });
    drawNewBoard();
    save();
    ensureValidTurn();
    teamName1.value = state.names[1];
    teamName2.value = state.names[2];
    syncTeamNameLabels();
    renderAll();
    toastOpen('لعبة جديدة بتوزيع جديد — بالتوفيق للفريقين!');
  }

  /* ===== ١٥) تبديل الدور والانتقال ===== */
  function handleSwapTurn() {
    const status = gameStatus();
    if (status.over) {
      showEnd();
      return;
    }

    const target = other(state.turn);
    if (!allQuestions.some(function (q) { return canSelect(target, q); })) {
      toastOpen('لا توجد أسئلة متاحة لهذا الفريق الآن — أكمل السؤال الحالي.');
      return;
    }

    state.turn = target;
    save();
    renderAll();
    toastOpen('الدور الآن: ' + state.names[state.turn]);
  }

  function goHome() {
    if (currentQuestion) finishQuestionView();
    setRoute(ROUTES.home);
    updateHomeStatus();
    showScreen('home');
  }

  /* ===== ١٦) الأحداث ===== */
  function bindEvents() {
    $('#btnStart').addEventListener('click', openSetup);
    $('#btnHowTo').addEventListener('click', function () {
      openOverlay(helpOverlay, $('.dialog--help .btn--primary'));
    });

    boardEl.addEventListener('click', function (event) {
      const btn = event.target.closest('.qbtn');
      if (!btn || btn.disabled) return;
      const q = questionMap.get(btn.dataset.id);
      if (q) openQuestion(q);
    });

    $('#btnReveal').addEventListener('click', revealAnswer);

    stageAnswer.addEventListener('click', function (event) {
      const btn = event.target.closest('[data-award]');
      if (!btn) return;
      award(btn.dataset.award);
    });

    swapTurnBtn.addEventListener('click', handleSwapTurn);
    $('#btnHome').addEventListener('click', goHome);

    if (qBrandBtn && qBrandMenu) {
      qBrandBtn.addEventListener('click', function (event) {
        event.stopPropagation();
        toggleBrandMenu();
      });

      qBrandMenu.addEventListener('click', function (event) {
        const item = event.target.closest('[data-qmenu]');
        if (!item) return;
        handleBrandMenuAction(item.dataset.qmenu);
      });

      qBrandMenu.addEventListener('keydown', function (event) {
        const items = focusables(qBrandMenu);
        if (!items.length) return;
        const index = items.indexOf(document.activeElement);

        if (event.key === 'ArrowDown') {
          event.preventDefault();
          items[(index + 1) % items.length].focus();
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          items[(index - 1 + items.length) % items.length].focus();
        } else if (event.key === 'Home') {
          event.preventDefault();
          items[0].focus();
        } else if (event.key === 'End') {
          event.preventDefault();
          items[items.length - 1].focus();
        } else if (event.key === 'Tab') {
          closeBrandMenu(false);
        }
      });

      document.addEventListener('click', function (event) {
        if (qBrandMenu.hidden) return;
        if (qBrandMenu.contains(event.target) || qBrandBtn.contains(event.target)) return;
        closeBrandMenu(false);
      });
    }

    $('#btnHelp').addEventListener('click', function () {
      openOverlay(helpOverlay, $('.dialog--help .btn--primary'));
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-close-help]'), function (btn) {
      btn.addEventListener('click', function () { closeOverlay(helpOverlay); });
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-close-end]'), function (btn) {
      btn.addEventListener('click', function () { closeOverlay(endOverlay); });
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-close-setup]'), function (btn) {
      btn.addEventListener('click', function () { closeOverlay(setupOverlay); });
    });

    [setupIcons1, setupIcons2].forEach(function (grid, index) {
      const team = index === 0 ? 1 : 2;
      grid.addEventListener('click', function (event) {
        const btn = event.target.closest('[data-icon]');
        if (btn) selectSetupIcon(team, btn.dataset.icon);
      });
    });

    if (setupDoors) {
      setupDoors.addEventListener('click', function (event) {
        const btn = event.target.closest('.door-chip');
        if (!btn || btn.disabled) return;
        toggleSetupDoor(btn.dataset.door);
      });
    }

    $('#btnSetupStart').addEventListener('click', startGameFromSetup);
    [setupName1, setupName2].forEach(function (input) {
      input.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          startGameFromSetup();
        }
      });
    });

    $('#btnNewGame').addEventListener('click', newGame);
    $('#btnEndNewGame').addEventListener('click', newGame);
    if (endUndoBtn) endUndoBtn.addEventListener('click', undoLast);

    confirmYes.addEventListener('click', function () { resolveConfirm(true); });
    confirmNo.addEventListener('click', function () { resolveConfirm(false); });
    confirmOverlay.addEventListener('click', function (event) {
      if (event.target === confirmOverlay) resolveConfirm(false);
    });

    helpOverlay.addEventListener('click', function (event) {
      if (event.target === helpOverlay) closeOverlay(helpOverlay);
    });
    endOverlay.addEventListener('click', function (event) {
      if (event.target === endOverlay) closeOverlay(endOverlay);
    });
    setupOverlay.addEventListener('click', function (event) {
      if (event.target === setupOverlay) closeOverlay(setupOverlay);
    });

    /* أسماء الفريقين من لوحة النتائج */
    [[teamName1, 1], [teamName2, 2]].forEach(function (pair) {
      const input = pair[0];
      const team = pair[1];

      input.addEventListener('input', function () {
        state.names[team] = cleanName(input.value, team);
        save();
        syncTeamNameLabels();
        if (!gameStatus().over) {
          turnNameEl.textContent = state.names[state.turn];
        }
      });

      input.addEventListener('blur', function () {
        input.value = state.names[team];
        renderScoreboard();
        renderBoard();
      });

      input.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          input.blur();
        }
      });
    });

    /* ملء الشاشة */
    const fullscreenBtn = $('#btnFullscreen');
    if (!document.documentElement.requestFullscreen) {
      fullscreenBtn.hidden = true;
    } else {
      fullscreenBtn.addEventListener('click', function () {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(function () {});
        } else {
          document.documentElement.requestFullscreen().catch(function () {});
        }
      });
      document.addEventListener('fullscreenchange', function () {
        fullscreenBtn.setAttribute('aria-pressed', document.fullscreenElement ? 'true' : 'false');
        fullscreenBtn.setAttribute('aria-label', document.fullscreenElement ? 'إنهاء ملء الشاشة' : 'ملء الشاشة');
      });
    }

    /* شعار المطور الاختياري */
    const devLogo = $('#devLogo');
    if (devLogo) {
      const wrap = devLogo.closest('.footer__avatar');
      devLogo.addEventListener('error', function () {
        if (wrap) wrap.classList.add('is-fallback');
        devLogo.remove();
      });
      if (devLogo.complete && devLogo.naturalWidth === 0) {
        if (wrap) wrap.classList.add('is-fallback');
        devLogo.remove();
      }
    }

    /* لوحة المفاتيح */
    document.addEventListener('keydown', function (event) {
      const top = topOverlay();

      if (event.key === 'Escape' && qBrandMenu && !qBrandMenu.hidden) {
        event.preventDefault();
        closeBrandMenu(true);
        return;
      }

      if (event.key === 'Escape') {
        if (top) {
          event.preventDefault();
          if (top === endOverlay) {
            closeOverlay(endOverlay);
          } else if (top === helpOverlay) {
            closeOverlay(helpOverlay);
          } else if (top === confirmOverlay) {
            resolveConfirm(false);
          } else if (top === setupOverlay) {
            closeOverlay(setupOverlay);
          }
          return;
        }
        if (currentScreen === 'question') {
          event.preventDefault();
          closeQuestion();
        }
        return;
      }

      if (event.key === 'Tab' && top) {
        const dialog = $('.dialog', top);
        if (!dialog) return;
        const list = focusables(dialog);
        if (!list.length) {
          event.preventDefault();
          dialog.focus();
          return;
        }
        const first = list[0];
        const last = list[list.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
        return;
      }

      if ((event.key === 'Enter' || event.key === ' ') && currentScreen === 'question' && currentQuestion && !revealed) {
        const active = document.activeElement;
        if (active === document.body || active === questionPage) {
          event.preventDefault();
          revealAnswer();
        }
      }
    });
  }

  /* ===== ١٧) تهيئة ===== */
  function validateData() {
    const seen = new Set();

    allQuestions.forEach(function (q) {
      if (!q.id || seen.has(q.id)) {
        console.warn('[جيم] معرّف سؤال مكرر أو ناقص في اللوحة الحالية:', q);
      }
      seen.add(q.id);
      if (!q.question || !q.answer) {
        console.warn('[جيم] سؤال بلا نص أو إجابة:', q.id);
      }
    });

    activeDoors().forEach(function (door) {
      const expected = door.levels.length * SLOT_OWNERS.length;
      const list = doorQuestions.get(door.id) || [];
      if (list.length !== expected) {
        console.warn('[جيم] الباب «' + door.name + '» يحتوي ' + list.length +
          ' سؤالًا على اللوحة بدلًا من ' + expected + '.');
      }
    });

    DOORS.forEach(function (door) {
      door.levels.forEach(function (points) {
        const pool = pools.get(door.id + '|' + points) || [];
        if (pool.length < SLOT_OWNERS.length) {
          console.warn('[جيم] الباب «' + door.name + '» يحتاج سؤالين على الأقل في مستوى ' +
            points + ' نقطة، والمتوفر ' + pool.length + '.');
        }
      });
    });

    console.info('[جيم] بنك الأسئلة: ' + bankQuestions.length + ' سؤالًا في ' +
      DOORS.length + ' أبواب، واللوحة تعرض ' + allQuestions.length + ' سؤالًا من ' +
      activeDoors().length + ' أبواب.');
  }

  function init() {
    if (!DOORS.length) {
      boardEl.innerHTML = '<p class="empty">لم يتم العثور على بيانات الأبواب. تأكد من تحميل ملفات مجلد data/.</p>';
      setRoute(ROUTES.home, 'replace');
      showScreen('home');
      return;
    }

    validateData();

    teamName1.value = state.names[1];
    teamName2.value = state.names[2];
    setupName1.value = state.names[1];
    setupName2.value = state.names[2];
    setupDraftIcons = { 1: state.icons[1], 2: state.icons[2] };
    setupDraftDoors = state.selectedDoors.slice();
    syncTeamNameLabels();
    renderSetupIcons();
    renderDoorChips();

    score1El.dataset.value = String(state.scores[1]);
    score2El.dataset.value = String(state.scores[2]);
    score1El.textContent = formatNumber(state.scores[1]);
    score2El.textContent = formatNumber(state.scores[2]);

    ensureValidTurn();
    bindEvents();
    window.addEventListener('popstate', applyRoute);
    window.addEventListener('hashchange', applyRoute);
    renderAll();
    applyRoute();

    /* بعد تحديث بنك الأسئلة: نُبلغ المذيع بأن اللوحة أُعيد توزيعها */
    if (migrated) {
      window.setTimeout(function () {
        toastOpen('تم تحديث بنك الأسئلة وتوزيع لوحة جديدة تلقائيًا.');
      }, 500);
    }
  }

  /* ===== ١٨) نواة المحرك لوضع الغرف ===== */
  window.JEEM_CORE = {
    doors: function () {
      return DOORS.map(function (door) {
        return {
          id: door.id,
          name: door.name,
          desc: door.desc,
          icon: door.icon,
          levels: door.levels.slice()
        };
      });
    },
    getQuestion: function (id) {
      const q = bankMap.get(String(id == null ? '' : id));
      return q ? Object.assign({}, q) : null;
    },
    pickSlots: pickSlots,
    recordShown: recordShown,
    registerDoor: registerDoor,
    registerQuestions: registerQuestions
  };

  window.addEventListener('jeem:doors-updated', function () {
    const list = Array.isArray(window.JEEM_DOORS) ? window.JEEM_DOORS : [];
    list.forEach(function (door) {
      if (!door || !door.id) return;
      const id = String(door.id);
      const exists = DOORS.some(function (item) { return item && item.id === id; });
      if (!exists) registerDoor(door);
    });
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
