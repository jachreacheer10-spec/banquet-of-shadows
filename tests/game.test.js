import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { GameRoom } from '../src/game/engine.js';
import { runBotAction } from '../src/game/bots.js';
import { createAppServer } from '../src/server.js';

test('توزيع الأدوار وحفظ الأسرار بين اللاعبين', () => {
  const room = new GameRoom('TEST1', 'أحمد');
  room.addBot();
  room.addBot();
  room.addBot();
  room.addBot();
  room.addBot();
  room.addBot(); // 7 لاعبين -> لص + شريك + محقق + 4 نبلاء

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
  assert.equal(guestView.sealInfo.room, null);
  assert.equal(guestView.me.thiefId, null);
  assert.equal(guestView.players.find((p) => p.id === thief.id).revealedRole, null);

  const thiefView = room.getStateForPlayer(thief.id);
  assert.ok(thiefView.sealInfo.room);
  assert.equal(thiefView.me.thiefId, thief.id);
});

test('التقاط الختم والهروب من الشرفة بعد الجولة السادسة فقط', () => {
  const room = new GameRoom('TEST2', 'فارس');
  room.addBot();
  room.addBot();
  room.addBot();
  room.startGame(room.hostId);

  const thief = room.players.find((p) => p.role === 'thief');
  const targetSealRoom = room.sealRoom;

  // تحريك اللص لغرفة الختم يلتقطه تلقائياً
  room.movePlayerToRoom(thief, targetSealRoom);
  assert.equal(room.sealCarried, true);
  assert.equal(room.sealRoom, null);

  // دخول الشرفة في الجولة 1 لا ينهي اللعبة
  room.movePlayerToRoom(thief, 'balcony');
  assert.equal(room.phase, 'playing');

  // في الجولة 6 عند دخول الشرفة يفوز اللص
  room.round = 6;
  room.movePlayerToRoom(thief, 'grand_hall');
  room.movePlayerToRoom(thief, 'balcony');
  assert.equal(room.phase, 'ended');
  assert.equal(room.winner.team, 'thief');
});

test('آلية التصويت: إدانة بريء تبرئه وتزيد الفجر، وإدانة اللص تنهي المباراة', () => {
  const room = new GameRoom('TEST3', 'سارة');
  room.addBot();
  room.addBot();
  room.addBot();
  room.startGame(room.hostId);

  const guest = room.players.find((p) => p.role === 'guest');
  const thief = room.players.find((p) => p.role === 'thief');

  // تصويت خاطئ على بريء
  room.startVoting(room.hostId, false, 'اختبار تصويت');
  for (const p of room.players) {
    room.castVote(p.id, guest.id);
  }
  assert.equal(guest.cleared, true);
  assert.equal(room.phase, 'playing');
  assert.ok(room.round >= 2);

  // تصويت صحيح على اللص
  room.startVoting(room.hostId, false, 'اتهام اللص');
  for (const p of room.players) {
    room.castVote(p.id, thief.id);
  }
  assert.equal(room.phase, 'ended');
  assert.equal(room.winner.team, 'guests');
});

test('بطاقة إشاعة كاذبة تلغي ورقة دليل بنجاح', () => {
  const room = new GameRoom('TEST4', 'ليلى');
  room.addBot();
  room.addBot();
  room.addBot();
  room.startGame(room.hostId);

  const p0 = room.getCurrentPlayer();
  const p1 = room.players[1];
  p0.hand = [{ uid: 'test_gold', id: 'detective_instinct' }];
  p1.hand = [{ uid: 'test_rumor', id: 'false_rumor' }];

  room.playCard(p0.id, 'test_gold');
  assert.equal(room.phase, 'reaction');

  room.respondReaction(p1.id, true);
  assert.equal(room.phase, 'playing');
  assert.equal(p0.hand.length, 0);
  assert.equal(p1.hand.length, 0);
});

test('محاكاة مباراة كاملة بالبوتات حتى النهاية بدون أخطاء', () => {
  const room = new GameRoom('BOTSIM', 'بوت_مضيف');
  room.players[0].isBot = true;
  room.addBot();
  room.addBot();
  room.addBot();
  room.addBot();
  room.startGame(room.hostId);

  let steps = 0;
  while (room.phase !== 'ended' && steps < 300) {
    const acted = runBotAction(room);
    assert.ok(acted, `توقف البوت في المرحلة ${room.phase}`);
    steps += 1;
  }

  assert.equal(room.phase, 'ended');
  assert.ok(['guests', 'thief', 'jester'].includes(room.winner.team));
});

test('اختبار الخادم (HTTP + WebSocket + إنشاء غرفة وبدء لعبة)', async () => {
  const { server } = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const catRes = await fetch(`${baseUrl}/api/catalog`);
    assert.equal(catRes.status, 200);
    const catalog = await catRes.json();
    assert.equal(catalog.rooms.length, 6);
    assert.equal(catalog.characters.length, 8);
    assert.equal(catalog.cards.length, 17);

    const assetsRes = await fetch(`${baseUrl}/api/assets-manifest`);
    assert.equal(assetsRes.status, 200);

    const ws = new WebSocket(`ws://127.0.0.1:${addr.port}/ws`);
    const messages = [];

    await new Promise((resolve, reject) => {
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'create_room', playerName: 'مختبر' }));
      });
      ws.on('message', (data) => {
        const msg = JSON.parse(String(data));
        messages.push(msg);
        if (msg.type === 'state' && msg.state.players.length === 1) {
          ws.send(JSON.stringify({ type: 'add_bot' }));
          ws.send(JSON.stringify({ type: 'add_bot' }));
          ws.send(JSON.stringify({ type: 'add_bot' }));
        } else if (msg.type === 'state' && msg.state.phase === 'lobby' && msg.state.players.length === 4) {
          ws.send(JSON.stringify({ type: 'start_game' }));
        } else if (msg.type === 'state' && msg.state.phase === 'playing') {
          resolve();
        }
      });
      ws.on('error', reject);
    });

    const finalState = messages.filter((m) => m.type === 'state').pop().state;
    assert.equal(finalState.phase, 'playing');
    assert.equal(finalState.players.length, 4);
    ws.close();
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('دور المُضَلِّل (Jester): يظهر من 5 لاعبين ويفوز وحده إذا أُدين بالتصويت', () => {
  const room = new GameRoom('JEST1', 'رامي');
  room.addBot();
  room.addBot();
  room.addBot();
  room.addBot(); // 5 لاعبين
  room.startGame(room.hostId);

  const jester = room.players.find((p) => p.role === 'jester');
  assert.ok(jester, 'يجب وجود دور المُضَلِّل في 5 لاعبين');

  room.startVoting(room.hostId, false, 'تصويت اختبار المُضَلِّل');
  for (const p of room.players) {
    room.castVote(p.id, jester.id);
  }
  assert.equal(room.phase, 'ended');
  assert.equal(room.winner.team, 'jester');
});

test('ورقة تزوير السجل تقلب الدليل التالي ثم تعود الحقيقة بعدها', () => {
  const room = new GameRoom('FORGE1', 'طارق');
  room.addBot();
  room.addBot();
  room.addBot();
  room.startGame(room.hostId);

  const p0 = room.getCurrentPlayer();
  const thief = room.players.find((p) => p.role === 'thief');
  const other = room.players.find((p) => p.id !== p0.id && p.id !== thief.id);
  for (const p of room.players) {
    p.hand = [];
  }
  assert.equal(room.sealCarried, false);

  p0.hand = [
    { uid: 'f1', id: 'forge_record' },
    { uid: 'l1', id: 'lantern_of_truth' },
    { uid: 'l2', id: 'lantern_of_truth' }
  ];

  // تفعيل التزوير
  room.playCard(p0.id, 'f1');
  assert.equal(room.forgedCluesRemaining, 1);

  // التحقق بمصباح الحقيقة على بريء أثناء التزوير -> يقلب الإجابة إلى "نعم يحمل الختم!"
  p0.playedThisTurn = false;
  room.playCard(p0.id, 'l1', { targetPlayerId: other.id });
  assert.equal(room.forgedCluesRemaining, 0);
  const forgedLog = p0.privateLogs[p0.privateLogs.length - 1].text;
  assert.ok(forgedLog.includes('يحمل الختم الملكي الآن'));

  // التحقق التالي بدون تزوير -> يعود للحقيقة ("لا يحمل")
  p0.playedThisTurn = false;
  room.playCard(p0.id, 'l2', { targetPlayerId: other.id });
  const realLog = p0.privateLogs[p0.privateLogs.length - 1].text;
  assert.ok(realLog.includes('لا يحمل الختم الملكي حالياً'));
});

test('فيلم الإعادة (timeline): مخفي أثناء اللعب ويُكشف كاملاً عند النهاية', () => {
  const room = new GameRoom('REP1', 'فهد');
  room.addBot();
  room.addBot();
  room.addBot();
  room.startGame(room.hostId);

  const guest = room.players.find((p) => p.role === 'guest');
  const thief = room.players.find((p) => p.role === 'thief');
  room.movePlayerToRoom(thief, room.sealRoom);

  assert.equal(room.getStateForPlayer(guest.id).timeline.length, 0);

  room.endGame('guests', 'تم القبض على اللص');
  const endedTimeline = room.getStateForPlayer(guest.id).timeline;
  assert.ok(endedTimeline.some((e) => e.type === 'pickup'));
  assert.ok(endedTimeline.some((e) => e.type === 'end'));
});
