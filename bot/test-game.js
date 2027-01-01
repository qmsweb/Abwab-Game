#!/usr/bin/env node
'use strict';

/*
 * End-to-end verification harness for bot/ai-player.js.
 * Spawns the host player, joins two extra players via REST, plays their
 * turns, and verifies the room reaches status "finished".
 */

const { spawn } = require('child_process');
const path = require('path');

const SUPABASE_URL = 'https://veydmfljebzqwrolvuhe.supabase.co';
const ANON_KEY = 'sb_publishable_oXDBwGE8QOVhj1sNsjK_rQ_hBva9IPm';
const PLAYER_SCRIPT = path.join(__dirname, 'ai-player.js');

const sleep = function (ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
};

class ApiError extends Error {
  constructor(code, status) {
    super(String(code));
    this.code = String(code);
    this.status = status || 0;
  }
}

class TestClient {
  constructor() {
    this.token = null;
    this.userId = null;
  }

  async request(method, urlPath, body) {
    const headers = {
      apikey: ANON_KEY,
      'Content-Type': 'application/json'
    };
    if (this.token) headers.Authorization = 'Bearer ' + this.token;
    const res = await fetch(SUPABASE_URL + urlPath, {
      method: method,
      headers: headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20000)
    });
    let text = '';
    try { text = await res.text(); } catch (err) { text = ''; }
    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch (err) { data = text; }
    }
    if (!res.ok) {
      let code = null;
      if (data && typeof data === 'object') {
        code = data.message || data.msg || data.error_description || data.error || null;
      }
      throw new ApiError(code || ('HTTP_' + res.status), res.status);
    }
    return data;
  }

  async signup() {
    const data = await this.request('POST', '/auth/v1/signup', {});
    const token = data && (data.access_token || (data.session && data.session.access_token));
    const uid = data && ((data.user && data.user.id)
      || (data.session && data.session.user && data.session.user.id));
    if (!token || !uid) throw new Error('AUTH_FAILED');
    this.token = token;
    this.userId = uid;
  }

  rpc(fn, params) {
    return this.request('POST', '/rest/v1/rpc/' + fn, params || {});
  }

  select(table, query) {
    let p = '/rest/v1/' + table + '?select=*';
    if (query) p += '&' + query;
    return this.request('GET', p);
  }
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
  if (!rooms.length) throw new Error('ROOM_NOT_FOUND');
  return { room: rooms[0], players: players, board: board };
}

function spawnHost() {
  const args = [
    PLAYER_SCRIPT,
    '--players', '3',
    '--grace', '2',
    '--doors', 'general,letters',
    '--to', '30'
  ];
  const child = spawn(process.execPath, args, {
    cwd: path.resolve(__dirname, '..'),
    stdio: ['ignore', 'pipe', 'inherit']
  });

  let roomCode = null;
  let finishedLine = null;
  let buffer = '';

  child.stdout.setEncoding('utf8');
  child.stdout.on('data', function (chunk) {
    buffer += chunk;
    let idx;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line) continue;
      console.log('[test] host stdout: ' + line);
      if (line.startsWith('ROOM_CODE=')) {
        roomCode = line.slice('ROOM_CODE='.length).trim();
      } else if (line.startsWith('FINISHED ')) {
        finishedLine = line.slice('FINISHED '.length);
      }
    }
  });

  const exitPromise = new Promise(function (resolve) {
    child.on('close', function (code, signal) {
      resolve({ code: code, signal: signal });
    });
    child.on('error', function (err) {
      resolve({ code: -1, signal: null, error: err.message });
    });
  });

  return {
    child: child,
    exitPromise: exitPromise,
    getRoomCode: function () { return roomCode; },
    getFinishedLine: function () { return finishedLine; }
  };
}

async function waitForCode(host, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const code = host.getRoomCode();
    if (code) return code;
    const exited = await Promise.race([
      host.exitPromise.then(function (r) { return r; }),
      sleep(150).then(function () { return null; })
    ]);
    if (exited) throw new Error('host exited before creating room (code ' + exited.code + ')');
  }
  throw new Error('timed out waiting for ROOM_CODE');
}

async function main() {
  const deadline = Date.now() + 25 * 60 * 1000;
  const host = spawnHost();

  let readClient = null;
  let roomId = null;

  try {
    const code = await waitForCode(host, 30000);
    console.log('[test] room code: ' + code);

    const names = ['سالم', 'نورة'];
    const harness = [];
    for (let i = 0; i < names.length; i += 1) {
      const client = new TestClient();
      await client.signup();
      const joined = await client.rpc('abwab_join_room', {
        p_code: code,
        p_name: names[i]
      });
      if (!joined || !joined.room || !joined.player) {
        throw new Error('join failed for ' + names[i]);
      }
      roomId = joined.room.id;
      harness.push({
        name: joined.player.name,
        seat: joined.player.seat,
        client: client
      });
      console.log('[test] joined ' + joined.player.name + ' seat ' + joined.player.seat);
    }

    readClient = harness[0].client;

    let finalState = null;

    while (true) {
      if (Date.now() > deadline) throw new Error('test timeout');

      let state;
      try {
        state = await fetchState(readClient, roomId);
      } catch (err) {
        console.log('[test] read error: ' + (err.code || err.message));
        await sleep(800);
        continue;
      }

      const room = state.room;
      const board = state.board;

      if (room.status === 'finished') {
        finalState = state;
        break;
      }

      if (room.status !== 'playing') {
        await sleep(600);
        continue;
      }

      const active = board.find(function (s) {
        return s.state === 'open' || s.state === 'revealed';
      });

      if (active) {
        const owner = harness.find(function (h) { return h.seat === active.seat; });
        if (!owner) {
          await sleep(800);
          continue;
        }

        if (active.state === 'open') {
          const deadlineMs = Date.parse(active.deadline);
          const now = serverNowMs();
          if (Number.isFinite(deadlineMs) && now >= deadlineMs + 150) {
            try {
              const res = await owner.client.rpc('abwab_reveal_slot', { p_slot: active.id });
              if (res && res.server_now) applyServerNow(res.server_now);
              console.log('[test] seat ' + owner.seat + ' revealed ' + active.door_id + ' ' + active.points);
              try {
                await owner.client.rpc('abwab_judge', { p_slot: active.id, p_correct: true });
                console.log('[test] seat ' + owner.seat + ' judged true');
              } catch (judgeErr) {
                console.log('[test] judge error: ' + (judgeErr.code || judgeErr.message));
              }
            } catch (err) {
              const errCode = err.code || err.message;
              if (errCode === 'TOO_EARLY') {
                await sleep(500);
              } else {
                console.log('[test] reveal error: ' + errCode);
                await sleep(800);
              }
            }
          } else {
            const waitMs = Number.isFinite(deadlineMs)
              ? Math.min(800, Math.max(100, deadlineMs + 150 - now))
              : 800;
            await sleep(waitMs);
          }
        } else {
          try {
            await owner.client.rpc('abwab_judge', { p_slot: active.id, p_correct: true });
            console.log('[test] seat ' + owner.seat + ' judged true');
          } catch (err) {
            const errCode = err.code || err.message;
            if (errCode !== 'ALREADY_SCORED' && errCode !== 'NOT_REVEALED') {
              console.log('[test] judge error: ' + errCode);
            }
            await sleep(600);
          }
        }
        continue;
      }

      const turnOwner = harness.find(function (h) { return h.seat === room.current_seat; });
      if (turnOwner) {
        const idle = board.filter(function (s) {
          return s.seat === turnOwner.seat && s.state === 'idle';
        });
        if (idle.length) {
          const slot = idle[Math.floor(Math.random() * idle.length)];
          try {
            const res = await turnOwner.client.rpc('abwab_open_slot', { p_slot: slot.id });
            if (res && res.server_now) applyServerNow(res.server_now);
            console.log('[test] seat ' + turnOwner.seat + ' opened ' + slot.door_id + ' ' + slot.points);
          } catch (err) {
            console.log('[test] open error: ' + (err.code || err.message));
            await sleep(700);
          }
        } else {
          await sleep(600);
        }
      } else {
        await sleep(800);
      }
    }

    const exitInfo = await Promise.race([
      host.exitPromise,
      sleep(15000).then(function () { return { code: null, signal: null, timedOut: true }; })
    ]);
    if (exitInfo.timedOut) {
      try { host.child.kill('SIGTERM'); } catch (err) { /* ignore */ }
    }

    const final = await fetchState(readClient, roomId);
    const errors = [];

    if (!finalState || final.room.status !== 'finished') {
      errors.push('room did not reach finished status');
    }
    if (!final.board.length) errors.push('empty board');
    const unscored = final.board.filter(function (s) { return s.state !== 'scored'; });
    if (unscored.length) {
      errors.push(unscored.length + ' slots not scored');
    }

    const expectedBySeat = {};
    final.board.forEach(function (s) {
      if (!expectedBySeat[s.seat]) expectedBySeat[s.seat] = 0;
      if (s.state === 'scored' && s.awarded === true) {
        expectedBySeat[s.seat] += s.points;
      }
    });
    final.players.forEach(function (p) {
      const expected = expectedBySeat[p.seat] || 0;
      if (p.score !== expected) {
        errors.push('score mismatch for seat ' + p.seat + ': got ' + p.score + ', expected ' + expected);
      }
    });

    if (exitInfo.timedOut) {
      errors.push('host process did not exit');
    } else if (exitInfo.code !== 0) {
      errors.push('host process exited with code ' + exitInfo.code);
    }
    if (!host.getFinishedLine()) {
      errors.push('missing FINISHED line from host');
    }

    console.log('[test] final scores:');
    final.players.slice().sort(function (a, b) { return a.seat - b.seat; }).forEach(function (p) {
      console.log('  seat ' + p.seat + ' ' + p.name + ': ' + p.score);
    });

    if (errors.length) {
      console.log('FAIL: ' + errors.join('; '));
      process.exitCode = 1;
      return;
    }
    console.log('PASS');
    process.exitCode = 0;
  } catch (err) {
    try { host.child.kill('SIGTERM'); } catch (e) { /* ignore */ }
    await Promise.race([host.exitPromise, sleep(3000)]);
    console.log('FAIL: ' + (err && err.message ? err.message : String(err)));
    process.exitCode = 1;
  }
}

main();
