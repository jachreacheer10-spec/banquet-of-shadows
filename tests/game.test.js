import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { STATIONS, TASKS, VENTS } from '../src/game/constants.js';
import { GameRoom, resolveCollisions } from '../src/game/engine.js';
import { runBotsTick } from '../src/game/bots.js';
import { createAppServer } from '../src/server.js';

test('توزيع الأدوار السرية والمهام والمجسمات في الغرفة', () => {
  const room = new GameRoom('LIVE1', 'أحمد');
  room.addBot();
  room.addBot();
  room.addBot();
  room.addBot();
  room.addBot();
  room.addBot(); // 7 لاعبين

  room.startGame(room.hostId);
  assert.equal(room.phase, 'playing');
  assert.equal(room.players.filter((p) => p.role === 'thief').length, 1);
  assert.equal(room.players.filter((p) => p.role === 'accomplice').length, 1);
  assert.equal(room.players.filter((p) => p.role === 'detective').length, 1);
  assert.equal(room.players.filter((p) => p.role === 'jester').length, 1);
  assert.equal(room.players.filter((p) => p.role === 'guest').length, 3);

  const guest = room.players.find((p) => p.role === 'guest');
  const thief = room.players.find((p) => p.role === 'thief');
  const guestView = room.getStateForPlayer(guest.id);
  assert.equal(guestView.me.thiefId, null);
  assert.equal(guestView.players.find((p) => p.id === thief.id).revealedRole, null);
});

test('تصادم الجدران للأحياء ومرور الأشباح عبر الجدران', () => {
  // جدار المكتبة العلوي عند x=430, y=40..180
  const blocked = resolveCollisions(435, 100, true, {}, Date.now());
  assert.ok(blocked.x < 430 || blocked.x > 450, 'اللاعب الحي لا يخترق الجدار');

  const ghostPass = resolveCollisions(435, 100, false, {}, Date.now());
  assert.equal(ghostPass.x, 435, 'الشبح يعبر الجدران بحرية');
});

test('إنجاز جميع المهام ينهي اللعبة بفوز الضيوف', () => {
  const room = new GameRoom('TASK1', 'فارس');
  room.addBot();
  room.addBot();
  room.addBot();
  room.startGame(room.hostId);

  const taskHolders = room.players.filter((p) => p.role === 'guest' || p.role === 'detective');
  for (const p of taskHolders) {
    for (const slot of p.tasks) {
      const def = TASKS.find((t) => t.id === slot.id);
      p.x = def.x;
      p.y = def.y;
      room.completeTask(p.id, slot.id);
    }
  }
  assert.equal(room.phase, 'ended');
  assert.equal(room.winner.team, 'guests');
});

test('الضربة والإبلاغ والاجتماع وفوز المُضَلِّل واللص', () => {
  const room = new GameRoom('STRIKE1', 'سارة');
  room.addBot();
  room.addBot();
  room.addBot();
  room.addBot(); // 5 لاعبين (مع مُضَلِّل)
  room.startGame(room.hostId);

  const thief = room.players.find((p) => p.role === 'thief');
  const guest = room.players.find((p) => p.role === 'guest');
  const jester = room.players.find((p) => p.role === 'jester');

  thief.strikeCooldownUntil = 0;
  thief.x = guest.x + 20;
  thief.y = guest.y;
  room.strikePlayer(thief.id, guest.id);

  assert.equal(guest.alive, false);
  assert.equal(room.bodies.length, 1);

  // لاعب يبلغ عن الجثة
  const reporter = room.players.find((p) => p.alive && p.id !== thief.id);
  reporter.x = room.bodies[0].x + 20;
  reporter.y = room.bodies[0].y;
  room.reportOrBell(reporter.id);
  assert.equal(room.phase, 'meeting');

  // تصويت خاطئ على المُضَلِّل -> يفوز وحده
  for (const p of room.players.filter((x) => x.alive)) {
    room.castVote(p.id, jester.id);
  }
  assert.equal(room.phase, 'ended');
  assert.equal(room.winner.team, 'jester');
});

test('الفتحات السرية وانطفاء الشموع وإصلاحها', () => {
  const room = new GameRoom('VENT1', 'عمر');
  room.addBot();
  room.addBot();
  room.addBot();
  room.startGame(room.hostId);

  const thief = room.players.find((p) => p.role === 'thief');
  const ventLib = VENTS.find((v) => v.id === 'vent_lib');
  thief.x = ventLib.x;
  thief.y = ventLib.y;
  room.useVent(thief.id);
  assert.equal(thief.currentRoomId, 'cellar');

  thief.sabotageCooldownUntil = 0;
  room.triggerSabotage(thief.id, 'blackout');
  assert.ok(room.blackoutUntil > Date.now());

  const guest = room.players.find((p) => p.role === 'guest');
  const sw = STATIONS.find((s) => s.id === 'power_switch');
  guest.x = sw.x;
  guest.y = sw.y;
  room.fixLights(guest.id);
  assert.equal(room.blackoutUntil, 0);
});

test('محاكاة حركة البوتات الحية دون أخطاء', () => {
  const room = new GameRoom('BOTS1', 'مضيف');
  room.players[0].isBot = true;
  room.addBot();
  room.addBot();
  room.addBot();
  room.addBot();
  room.startGame(room.hostId);

  let fakeNow = Date.now() + 15000;
  for (let i = 0; i < 60; i++) {
    fakeNow += 100;
    runBotsTick(room, fakeNow);
    room.tick(fakeNow);
    if (room.phase === 'ended') break;
  }
  assert.ok(['playing', 'meeting', 'ended'].includes(room.phase));
});

test('اختبار الخادم (HTTP + WebSocket + إنشاء غرفة وحركة)', async () => {
  const { server } = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const cat = await (await fetch(`${baseUrl}/api/catalog`)).json();
    assert.equal(cat.figurines.length, 8);
    assert.equal(cat.tasks.length, 8);

    const { roomCode } = await (await fetch(`${baseUrl}/api/rooms`, { method: 'POST' })).json();
    const ws = new WebSocket(`ws://127.0.0.1:${addr.port}/ws?room=${roomCode}`);

    await new Promise((resolve, reject) => {
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'create_room', code: roomCode, playerName: 'مختبر' }));
      });
      ws.on('message', (data) => {
        const msg = JSON.parse(String(data));
        if (msg.type === 'state' && msg.state.players.length === 1) {
          ws.send(JSON.stringify({ type: 'add_bot' }));
          ws.send(JSON.stringify({ type: 'add_bot' }));
          ws.send(JSON.stringify({ type: 'add_bot' }));
        } else if (msg.type === 'state' && msg.state.phase === 'lobby' && msg.state.players.length === 4) {
          ws.send(JSON.stringify({ type: 'start_game' }));
        } else if (msg.type === 'state' && msg.state.phase === 'playing') {
          ws.send(JSON.stringify({ type: 'move', vx: 1, vy: 0 }));
          resolve();
        }
      });
      ws.on('error', reject);
    });

    ws.close();
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
