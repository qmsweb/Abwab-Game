#!/usr/bin/env node
'use strict';

/*
 * Server-side room player for أبواب.
 * Node.js 22, CommonJS, no external dependencies (global fetch).
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const os = require('os');

const SUPABASE_URL = 'https://veydmfljebzqwrolvuhe.supabase.co';
const ANON_KEY = 'sb_publishable_oXDBwGE8QOVhj1sNsjK_rQ_hBva9IPm';

const BOT_DIR = __dirname;
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const ROOM_FILE = path.join(BOT_DIR, 'room.json');
const STATE_DIR = path.join(BOT_DIR, '.state');
const START_FILE = path.join(BOT_DIR, '.start');
const SECRET_FILE = path.join(os.homedir(), '.secrets', 'abwab-askdeepmind.txt');

const POINT_WEIGHTS = { 100: 1.2, 200: 1.6, 300: 2.1, 400: 2.6 };
const LEVEL_WEIGHTS = { 1: 1.2, 2: 1.6, 3: 2.1, 4: 2.6 };
const BASE_ACCURACY = { 1: 0.95, 2: 0.86, 3: 0.73, 4: 0.52 };
const DOOR_MODIFIERS = {
  anime: 1.10,
  films: 1.07,
  fseries: 1.04,
  cartoon: 1.05,
  general: 0.95,
  politics: 0.86,
  quran: 0.85,
  arabic: 0.94,
  history: 0.95,
  geography: 0.98,
  science: 0.94,
  mathscience: 0.90,
  oman: 1.00,
  letters: 0.98,
  images: 0.94,
  biographies: 0.90,
  shami: 0.93,
  series: 0.95,
  prophets: 0.88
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

let stopping = false;
let sleepState = null;
const stopController = new AbortController();

function log(...args) {
  console.error('[player]', ...args);
}

function errorCode(err) {
  if (!err) return 'UNKNOWN';
  if (typeof err === 'string') return err;
  return String(err.code || err.message || 'UNKNOWN');
}

function sleep(ms) {
  if (stopping) return Promise.resolve(false);
  return new Promise(function (resolve) {
    const entry = {
      timer: null,
      resolve: function () {
        resolve(true);
      }
    };
    entry.timer = setTimeout(function () {
      if (sleepState === entry) sleepState = null;
      entry.resolve();
    }, Math.max(0, Math.round(ms)));
    sleepState = entry;
  });
}

function onSignal(sig) {
  if (stopping) return;
  stopping = true;
  log('received ' + sig + ', stopping');
  if (sleepState) {
    clearTimeout(sleepState.timer);
    const entry = sleepState;
    sleepState = null;
    entry.resolve();
  }
  try {
    stopController.abort();
  } catch (err) {
    /* ignore */
  }
}

process.on('SIGINT', function () { onSignal('SIGINT'); });
process.on('SIGTERM', function () { onSignal('SIGTERM'); });

class RpcError extends Error {
  constructor(code, status) {
    super(String(code));
    this.name = 'RpcError';
    this.code = String(code);
    this.status = status || 0;
  }
}

function makeRng(seed) {
  if (seed === null || seed === undefined) return Math.random;
  let s = (Number(seed) >>> 0) || 0x9e3779b9;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rng) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

function parseArgs(argv) {
  const opts = {
    name: 'جاسم',
    players: 2,
    grace: 30,
    doorsRaw: null,
    to: 45,
    seed: null
  };

  const values = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) throw new Error('Unexpected argument: ' + arg);
    let key = arg.slice(2);
    let value;
    const eq = key.indexOf('=');
    if (eq >= 0) {
      value = key.slice(eq + 1);
      key = key.slice(0, eq);
    } else {
      if (i + 1 >= argv.length) throw new Error('Missing value for --' + key);
      value = argv[++i];
    }
    values[key] = value;
  }

  const allowed = new Set(['name', 'players', 'grace', 'doors', 'to', 'seed']);
  Object.keys(values).forEach(function (key) {
    if (!allowed.has(key)) throw new Error('Unknown flag --' + key);
  });

  if (values.name != null) {
    const name = String(values.name).trim();
    if (!name) throw new Error('--name cannot be empty');
    opts.name = name.slice(0, 24);
  }

  if (values.players != null) {
    const n = Number(values.players);
    if (!Number.isFinite(n)) throw new Error('--players must be a number');
    opts.players = Math.min(4, Math.max(2, Math.trunc(n)));
  }

  if (values.grace != null) {
    const g = Number(values.grace);
    if (!Number.isFinite(g) || g < 0) throw new Error('--grace must be a non-negative number');
    opts.grace = g;
  }

  if (values.to != null) {
    const t = Number(values.to);
    if (!Number.isFinite(t) || t <= 0) throw new Error('--to must be a positive number');
    opts.to = t;
  }

  if (values.seed != null) {
    const s = Number(values.seed);
    if (!Number.isFinite(s)) throw new Error('--seed must be a number');
    opts.seed = s;
  }

  if (values.doors != null) {
    const list = String(values.doors)
      .split(',')
      .map(function (id) { return id.trim(); })
      .filter(function (id, idx, arr) { return !!id && arr.indexOf(id) === idx; });
    if (list.length < 2 || list.length > 8) {
      throw new Error('--doors requires 2..8 distinct door ids');
    }
    opts.doorsRaw = list;
  }

  return opts;
}

function loadCredentials() {
  let username = process.env.ABWAB_USER || '';
  let password = process.env.ABWAB_PASS || '';

  if ((!username || !password) && fs.existsSync(SECRET_FILE)) {
    const lines = fs.readFileSync(SECRET_FILE, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const idx = line.indexOf(':');
      if (idx < 0) continue;
      const key = line.slice(0, idx).trim().toLowerCase();
      const val = line.slice(idx + 1).trim();
      if (!username && key === 'username') username = val;
      if (!password && key === 'password') password = val;
    }
  }

  if (!username || !password) {
    throw new Error('Missing credentials (expected ' + SECRET_FILE + ' or ABWAB_USER/ABWAB_PASS)');
  }
  return { username: username, password: password };
}

async function apiRequest(client, method, urlPath, body) {
  const headers = {
    apikey: ANON_KEY,
    'Content-Type': 'application/json'
  };
  if (client && client.token) headers.Authorization = 'Bearer ' + client.token;

  const signals = [stopController.signal];
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    signals.push(AbortSignal.timeout(20000));
  }
  const signal = (typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function')
    ? AbortSignal.any(signals)
    : signals[0];

  let res;
  try {
    res = await fetch(SUPABASE_URL + urlPath, {
      method: method,
      headers: headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal
    });
  } catch (err) {
    if (stopping) throw new RpcError('STOPPED', 0);
    throw new RpcError('NETWORK_' + String((err && err.name) || 'ERROR'), 0);
  }

  let text = '';
  try {
    text = await res.text();
  } catch (err) {
    text = '';
  }
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (err) {
      data = text;
    }
  }

  if (!res.ok) {
    let code = null;
    if (data && typeof data === 'object') {
      code = data.message || data.msg || data.error_description || data.error || data.hint || null;
    }
    if (!code || typeof code !== 'string') code = 'HTTP_' + res.status;
    throw new RpcError(code, res.status);
  }

  return data;
}

class SupabaseClient {
  constructor() {
    this.token = null;
    this.userId = null;
  }

  async signup() {
    const data = await apiRequest(this, 'POST', '/auth/v1/signup', {});
    const token = data && (data.access_token || (data.session && data.session.access_token));
    const uid = data && ((data.user && data.user.id)
      || (data.session && data.session.user && data.session.user.id));
    if (!token || !uid) throw new RpcError('AUTH_FAILED', 0);
    this.token = token;
    this.userId = uid;
    return { token: token, userId: uid };
  }

  rpc(fn, params) {
    return apiRequest(this, 'POST', '/rest/v1/rpc/' + fn, params || {});
  }

  select(table, query) {
    let p = '/rest/v1/' + table + '?select=*';
    if (query) p += '&' + query;
    return apiRequest(this, 'GET', p);
  }
}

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

function loadPublicDoors() {
  const files = fs.readdirSync(DATA_DIR)
    .filter(function (f) { return f.endsWith('.js'); })
    .sort();
  const sandbox = { window: { JEEM_DOORS: [] } };
  vm.createContext(sandbox);
  files.forEach(function (file) {
    const code = fs.readFileSync(path.join(DATA_DIR, file), 'utf8');
    vm.runInContext(code, sandbox, { filename: file });
  });

  const rawDoors = Array.isArray(sandbox.window.JEEM_DOORS) ? sandbox.window.JEEM_DOORS : [];
  const globalIds = new Set();
  const globalKeys = new Set();
  const doors = [];

  rawDoors.forEach(function (rawDoor) {
    if (!rawDoor || typeof rawDoor !== 'object' || !rawDoor.id) return;
    const door = Object.assign({}, rawDoor);
    door.id = String(door.id).trim();
    door.name = String(door.name == null ? '' : door.name).trim() || door.id;

    let levels = (Array.isArray(door.levels) ? door.levels : [100, 200, 300, 400])
      .map(Number)
      .filter(function (v) { return v > 0; });
    levels = Array.from(new Set(levels));
    if (!levels.length) levels = [100, 200, 300, 400];
    door.levels = levels;

    const source = Array.isArray(door.bank) ? door.bank
      : Array.isArray(door.questions) ? door.questions
        : [];
    const accepted = [];

    source.forEach(function (raw, index) {
      if (!raw || typeof raw !== 'object') return;
      const q = Object.assign({}, raw);
      const difficulty = resolveDifficulty(raw, levels);
      q.difficulty = difficulty;
      q.points = levels[difficulty - 1];
      q.question = String(q.question == null ? '' : q.question).trim();
      q.answer = String(q.answer == null ? '' : q.answer).trim();
      q.id = String(q.id == null ? '' : q.id).trim();
      if (!q.id) q.id = door.id + '-auto-' + (index + 1);
      if (!q.question || !q.answer) return;
      if (globalIds.has(q.id)) return;
      const sig = questionKey(q);
      if (globalKeys.has(sig)) return;
      globalIds.add(q.id);
      globalKeys.add(sig);
      accepted.push(q);
    });

    door.bank = accepted;
    doors.push(door);
  });

  return doors;
}

function resolveDoorIds(opts, doors, rng) {
  const byId = new Map();
  doors.forEach(function (d) { byId.set(d.id, d); });

  let list;
  if (opts.doorsRaw) {
    list = opts.doorsRaw;
    for (const id of list) {
      if (!byId.has(id)) throw new Error('Unknown door id: ' + id);
    }
  } else {
    if (doors.length < 2) throw new Error('Not enough public doors');
    list = shuffle(doors.map(function (d) { return d.id; }), rng).slice(0, Math.min(8, doors.length));
  }
  return list;
}

function buildBoard(doors, doorIds, seats, rng) {
  const seatList = Array.from(new Set((Array.isArray(seats) ? seats : [])
    .map(Number)
    .filter(function (s) { return Number.isInteger(s) && s >= 1 && s <= 4; })))
    .sort(function (a, b) { return a - b; });

  const doorList = doorIds.map(function (id) {
    return doors.find(function (d) { return d.id === id; });
  }).filter(Boolean);

  if (!doorList.length || !seatList.length) return [];

  const usedIds = new Set();
  const usedKeys = new Set();
  const slots = [];

  function eligible(q) {
    return !!q && !usedIds.has(q.id) && !usedKeys.has(questionKey(q));
  }

  doorList.forEach(function (door) {
    const levels = (Array.isArray(door.levels) && door.levels.length
      ? door.levels
      : [100, 200, 300, 400]).slice();

    levels.forEach(function (points, levelIndex) {
      const level = levelIndex + 1;
      const needed = seatList.length;
      const own = door.bank.filter(function (q) {
        return q.difficulty === level && eligible(q);
      });
      let picks = shuffle(own, rng).slice(0, needed);

      if (picks.length < needed) {
        const fallback = door.bank.filter(function (q) {
          return q.difficulty !== level && eligible(q);
        });
        const extras = shuffle(fallback, rng)
          .filter(function (q) { return picks.indexOf(q) === -1; });
        picks = picks.concat(extras.slice(0, needed - picks.length));
      }

      if (picks.length < needed) {
        throw new Error('BOARD_INCOMPLETE:' + door.id + ':' + points);
      }

      seatList.forEach(function (seat, index) {
        const chosen = picks[index];
        usedIds.add(chosen.id);
        usedKeys.add(questionKey(chosen));
        slots.push({
          door_id: door.id,
          level: level,
          points: points,
          seat: seat,
          question_id: chosen.id
        });
      });
    });
  });

  return slots;
}

let lastSnapshot = null;

function roomSnapshot(room, players, board, mySeat) {
  const pList = (players || []).slice()
    .sort(function (a, b) { return a.seat - b.seat; })
    .map(function (p) {
      return { id: p.id, name: p.name, seat: p.seat, score: p.score };
    });
  const mySlots = (board || [])
    .filter(function (s) { return s.seat === mySeat; })
    .map(function (s) {
      return { id: s.id, state: s.state, awarded: s.awarded, deadline: s.deadline };
    })
    .sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); });
  return JSON.stringify({
    status: room.status,
    current_seat: room.current_seat,
    players: pList,
    mySlots: mySlots
  });
}

function writeRoomFile(room, players, mySeat) {
  fs.mkdirSync(BOT_DIR, { recursive: true });
  if (!fs.existsSync(STATE_DIR)) {
    try { fs.mkdirSync(STATE_DIR, { recursive: true }); } catch (err) { /* ignore */ }
  }
  const data = {
    room_id: room.id,
    code: room.code,
    seat: mySeat,
    name: (players.find(function (p) { return p.seat === mySeat; }) || {}).name || room.hostName || '',
    status: room.status,
    players: (players || []).slice()
      .sort(function (a, b) { return a.seat - b.seat; })
      .map(function (p) { return { name: p.name, seat: p.seat, score: p.score }; }),
    updated_at: new Date().toISOString()
  };
  const tmp = ROOM_FILE + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, ROOM_FILE);
}

function maybeWriteRoom(room, players, board, ctx, force) {
  const snap = roomSnapshot(room, players, board, ctx.me.seat);
  if (force || snap !== lastSnapshot) {
    lastSnapshot = snap;
    try {
      writeRoomFile(room, players, ctx.me.seat);
    } catch (err) {
      log('room file write error:', errorCode(err));
    }
  }
}

async function fetchState(client, roomId) {
  const rid = encodeURIComponent(roomId);
  const results = await Promise.all([
    client.select('abwab_rooms', 'id=eq.' + rid + '&limit=1'),
    client.select('abwab_players', 'room_id=eq.' + rid + '&order=seat.asc'),
    client.select('abwab_board', 'room_id=eq.' + rid + '&order=seat.asc,door_id.asc,points.asc')
  ]);
  const rooms = Array.isArray(results[0]) ? results[0] : [];
  const players = Array.isArray(results[1]) ? results[1] : [];
  const board = Array.isArray(results[2]) ? results[2] : [];
  if (!rooms.length) throw new RpcError('ROOM_NOT_FOUND', 0);
  return { room: rooms[0], players: players, board: board };
}

let clockOffsetMs = 0;

function applyServerNow(serverNow) {
  if (!serverNow) return;
  const ts = Date.parse(serverNow);
  if (Number.isFinite(ts)) clockOffsetMs = ts - Date.now();
}

function serverNowMs() {
  return Date.now() + clockOffsetMs;
}

function parseTime(value) {
  if (!value) return NaN;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : NaN;
}

function pickWeightedSlot(idleSlots, rng) {
  const weights = idleSlots.map(function (s) {
    if (POINT_WEIGHTS[s.points] != null) return POINT_WEIGHTS[s.points];
    return LEVEL_WEIGHTS[s.level] || 1;
  });
  const total = weights.reduce(function (a, b) { return a + b; }, 0);
  let r = rng() * total;
  for (let i = 0; i < idleSlots.length; i += 1) {
    r -= weights[i];
    if (r < 0) return idleSlots[i];
  }
  return idleSlots[idleSlots.length - 1];
}

function getOpenPlan(slot, plans, rng) {
  let p = plans.get(slot.id);
  if (!p) {
    const openedAt = parseTime(slot.opened_at);
    const deadline = parseTime(slot.deadline);
    const baseOpened = Number.isFinite(openedAt) ? openedAt : serverNowMs();
    const baseDeadline = Number.isFinite(deadline) ? deadline : (baseOpened + 20000);
    const skipProb = slot.level === 1 ? 0.30 : 0.12;
    const shouldSkip = rng() < skipProb;
    const skipAt = baseOpened + 5000 + rng() * 4000;
    const jitterMs = 600 + rng() * 1600;
    p = {
      skip: shouldSkip,
      skipAt: skipAt,
      skipDone: false,
      jitterMs: jitterMs,
      deadlineMs: baseDeadline,
      revealAt: baseDeadline + jitterMs,
      pauseMs: null,
      verdict: null
    };
    plans.set(slot.id, p);
  }
  const d = parseTime(slot.deadline);
  if (Number.isFinite(d) && d !== p.deadlineMs) {
    p.deadlineMs = d;
    p.revealAt = d + p.jitterMs;
  }
  return p;
}

function getRevealPlan(slot, plans, rng) {
  let p = plans.get(slot.id);
  if (!p) {
    p = { pauseMs: null, verdict: null };
    plans.set(slot.id, p);
  }
  if (p.pauseMs == null) {
    p.pauseMs = (rng() < 0.08)
      ? (4000 + rng() * 4000)
      : (1200 + rng() * 2000);
  }
  let rev = parseTime(slot.revealed_at);
  if (!Number.isFinite(rev)) {
    if (p.fallbackRevealedAt == null) p.fallbackRevealedAt = serverNowMs();
    rev = p.fallbackRevealedAt;
  }
  p.judgeAt = rev + p.pauseMs;
  return p;
}

function decideVerdict(slot, form, streak, rng) {
  const base = BASE_ACCURACY[slot.level] != null ? BASE_ACCURACY[slot.level] : 0.5;
  const mod = DOOR_MODIFIERS[slot.door_id] != null ? DOOR_MODIFIERS[slot.door_id] : 1.0;
  const prob = Math.min(0.98, Math.max(0.15, base * mod * form));
  let correct = rng() < prob;

  if (correct && streak.correct >= 4) {
    if (rng() < 0.60) correct = false;
  }
  if (!correct && streak.miss >= 2) {
    if (rng() < 0.75) correct = true;
  }
  return correct;
}

async function runLobbyAndStart(client, opts, doors, rng, ctx, timeoutAt) {
  let reachedAt = null;
  let fourAt = null;
  let fourWait = null;

  while (!stopping) {
    if (Date.now() > timeoutAt) {
      log('overall timeout reached while waiting in lobby');
      return { timeout: true };
    }

    let state;
    try {
      state = await fetchState(client, ctx.room.id);
    } catch (err) {
      if (stopping) return { stopped: true };
      log('lobby read error:', errorCode(err));
      await sleep(1000 + rng() * 1000);
      continue;
    }

    const room = state.room;
    const players = state.players;
    const board = state.board;
    maybeWriteRoom(room, players, board, ctx, false);

    if (room.status !== 'lobby') {
      return { room: room, players: players, board: board };
    }

    const count = players.length;
    const controlStart = fs.existsSync(START_FILE);
    let launch = false;

    if (controlStart && count >= 2) {
      launch = true;
      log('start signal found');
    } else if (count >= opts.players) {
      if (reachedAt == null) {
        reachedAt = Date.now();
        log('enough players (' + count + '), waiting ' + opts.grace + 's');
      }
      if (count >= 4) {
        if (fourAt == null) {
          fourAt = Date.now();
          fourWait = 4000 + rng() * 3000;
          log('room is full, starting soon');
        }
        if (Date.now() - fourAt >= fourWait) launch = true;
      } else {
        if (Date.now() - reachedAt >= opts.grace * 1000) launch = true;
      }
    } else if (fourAt != null) {
      fourAt = null;
      fourWait = null;
    }

    if (launch) {
      const seats = players.map(function (p) { return p.seat; })
        .sort(function (a, b) { return a - b; });
      if (seats.length < 2) {
        log('need at least two players to start');
        await sleep(1000);
        continue;
      }

      let boardPayload;
      try {
        boardPayload = buildBoard(doors, opts.doorIds, seats, rng);
      } catch (err) {
        log('board build error:', errorCode(err));
        await sleep(1500);
        continue;
      }

      try {
        const res = await client.rpc('abwab_start_game', {
          p_room: ctx.room.id,
          p_board: boardPayload
        });
        if (controlStart) {
          try { fs.unlinkSync(START_FILE); } catch (err) { /* ignore */ }
        }
        log('game started with ' + seats.length + ' players, ' + boardPayload.length + ' slots');
        return {
          room: (res && res.room) || room,
          players: players,
          board: boardPayload
        };
      } catch (err) {
        if (stopping) return { stopped: true };
        const code = errorCode(err);
        log('start error:', code);
        if (code === 'NEED_TWO_PLAYERS') {
          reachedAt = null;
          await sleep(1000 + rng() * 1000);
          continue;
        }
        await sleep(1000 + rng() * 1000);
        continue;
      }
    }

    await sleep(2000);
  }

  return { stopped: true };
}

async function playLoop(client, opts, rng, ctx, timeoutAt) {
  let form = null;
  const streak = { correct: 0, miss: 0 };
  const plans = new Map();

  while (!stopping) {
    if (Date.now() > timeoutAt) {
      log('overall timeout reached');
      return 1;
    }

    let state;
    try {
      state = await fetchState(client, ctx.room.id);
    } catch (err) {
      if (stopping) return 0;
      log('read error:', errorCode(err));
      await sleep(1000 + rng() * 1000);
      continue;
    }

    const room = state.room;
    const players = state.players;
    const board = state.board;
    maybeWriteRoom(room, players, board, ctx, false);

    if (room.status === 'finished') {
      maybeWriteRoom(room, players, board, ctx, true);
      const scores = players.slice()
        .sort(function (a, b) { return a.seat - b.seat; })
        .map(function (p) {
          return { name: p.name, seat: p.seat, score: p.score };
        });
      const scoreMap = {};
      scores.forEach(function (p) { scoreMap[p.name] = p.score; });
      fs.writeSync(1, 'FINISHED ' + JSON.stringify({ players: scores, scores: scoreMap }) + '\n');
      log('game finished');
      return 0;
    }

    if (room.status !== 'playing') {
      await sleep(1500 + rng() * 1000);
      continue;
    }

    if (form === null) {
      form = 0.92 + rng() * 0.16;
      log('game started');
    }

    const mySeat = ctx.me.seat;
    const mySlots = board.filter(function (s) { return s.seat === mySeat; });
    const myIds = new Set(mySlots.map(function (s) { return s.id; }));
    for (const id of Array.from(plans.keys())) {
      if (!myIds.has(id)) plans.delete(id);
    }
    mySlots.forEach(function (s) {
      if (s.state === 'scored') plans.delete(s.id);
    });

    const active = mySlots.find(function (s) {
      return s.state === 'open' || s.state === 'revealed';
    });
    const pollMs = 1500 + rng() * 1000;

    if (active) {
      if (active.state === 'open') {
        const plan = getOpenPlan(active, plans, rng);
        const now = serverNowMs();

        if (now >= plan.revealAt) {
          try {
            const res = await client.rpc('abwab_reveal_slot', { p_slot: active.id });
            if (res && res.server_now) applyServerNow(res.server_now);
            const d = res && res.slot ? parseTime(res.slot.deadline) : NaN;
            if (Number.isFinite(d)) {
              plan.deadlineMs = d;
              plan.revealAt = d + plan.jitterMs;
            }
            log('revealed ' + active.door_id + ' ' + active.points);
          } catch (err) {
            if (stopping) return 0;
            const code = errorCode(err);
            if (code === 'TOO_EARLY') {
              log('reveal too early, retrying');
              await sleep(500);
              continue;
            }
            log('reveal error:', code);
            await sleep(1000 + rng() * 1000);
            continue;
          }
          await sleep(250 + rng() * 350);
          continue;
        }

        if (plan.skip && !plan.skipDone && now >= plan.skipAt) {
          try {
            const res = await client.rpc('abwab_skip_timer', { p_slot: active.id });
            if (res && res.server_now) applyServerNow(res.server_now);
            plan.skipDone = true;
            const d = res && res.slot ? parseTime(res.slot.deadline) : NaN;
            if (Number.isFinite(d)) {
              plan.deadlineMs = d;
              plan.revealAt = d + plan.jitterMs;
            }
            log('skipped timer ' + active.door_id + ' ' + active.points);
          } catch (err) {
            if (stopping) return 0;
            const code = errorCode(err);
            log('skip error:', code);
            if (code === 'NOT_OPEN') plan.skipDone = true;
            await sleep(500);
            continue;
          }
          await sleep(250 + rng() * 350);
          continue;
        }

        let nextDue = plan.revealAt;
        if (plan.skip && !plan.skipDone && plan.skipAt < nextDue) nextDue = plan.skipAt;
        const wait = Math.min(pollMs, Math.max(200, nextDue - now));
        await sleep(wait);
        continue;
      }

      const plan = getRevealPlan(active, plans, rng);
      const now = serverNowMs();
      if (now >= plan.judgeAt) {
        if (plan.verdict == null) {
          plan.verdict = decideVerdict(active, form, streak, rng);
        }
        const correct = !!plan.verdict;
        try {
          await client.rpc('abwab_judge', { p_slot: active.id, p_correct: correct });
          if (correct) {
            streak.correct += 1;
            streak.miss = 0;
          } else {
            streak.miss += 1;
            streak.correct = 0;
          }
          plans.delete(active.id);
          log('judged ' + active.door_id + ' ' + active.points + ' ' + (correct ? 'correct' : 'miss'));
        } catch (err) {
          if (stopping) return 0;
          const code = errorCode(err);
          log('judge error:', code);
          await sleep(1000 + rng() * 1000);
          continue;
        }
        await sleep(250 + rng() * 350);
        continue;
      }

      const wait = Math.min(pollMs, Math.max(200, plan.judgeAt - now));
      await sleep(wait);
      continue;
    }

    if (room.current_seat === mySeat) {
      const idle = mySlots.filter(function (s) { return s.state === 'idle'; });
      const boardBusy = board.some(function (s) {
        return s.state === 'open' || s.state === 'revealed';
      });
      if (idle.length && !boardBusy) {
        const slot = pickWeightedSlot(idle, rng);
        const thinkMs = 1500 + rng() * 3000;
        log('thinking ' + slot.door_id + ' ' + slot.points);
        const ok = await sleep(thinkMs);
        if (!ok || stopping) return 0;

        try {
          const res = await client.rpc('abwab_open_slot', { p_slot: slot.id });
          if (res && res.server_now) applyServerNow(res.server_now);
          log('opened ' + slot.door_id + ' ' + slot.points);
        } catch (err) {
          if (stopping) return 0;
          const code = errorCode(err);
          log('open error:', code);
          await sleep(1000 + rng() * 1000);
          continue;
        }
        await sleep(300 + rng() * 300);
        continue;
      }
    }

    await sleep(pollMs);
  }

  return 0;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const rng = makeRng(opts.seed);

  const doors = loadPublicDoors();
  if (!doors.length) throw new Error('No doors loaded from data/*.js');
  opts.doorIds = resolveDoorIds(opts, doors, rng);

  const creds = loadCredentials();
  const client = new SupabaseClient();
  await client.signup();

  const account = await client.rpc('abwab_account_login', {
    p_username: creds.username,
    p_password: creds.password
  });
  if (!account || account.username !== 'askdeepmind' || account.can_host !== true) {
    throw new Error('Account verification failed: expected username askdeepmind with can_host=true');
  }
  log('account verified: ' + account.username);

  const created = await client.rpc('abwab_create_room', {
    p_name: opts.name,
    p_door_ids: opts.doorIds
  });
  if (!created || !created.room || !created.player) {
    throw new Error('Failed to create room');
  }

  const ctx = {
    room: created.room,
    me: created.player,
    name: created.player.name
  };

  maybeWriteRoom(created.room, [created.player], [], ctx, true);
  fs.writeSync(1, 'ROOM_CODE=' + created.room.code + '\n');
  log('room created ', created.room.code, 'seat', created.player.seat);

  const timeoutAt = Date.now() + opts.to * 60 * 1000;
  const lobbyResult = await runLobbyAndStart(client, opts, doors, rng, ctx, timeoutAt);
  if (lobbyResult.stopped) return 0;
  if (lobbyResult.timeout) return 1;

  return await playLoop(client, opts, rng, ctx, timeoutAt);
}

main().then(function (code) {
  process.exitCode = code || 0;
}).catch(function (err) {
  if (stopping) {
    process.exitCode = 0;
    return;
  }
  log('fatal:', errorCode(err));
  process.exitCode = 1;
});
