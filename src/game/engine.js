import {
  DOORS,
  FIGURINES,
  FIGURINE_MAP,
  GHOST_SPEED,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  QUICK_EMOTES,
  ROOM_MAP,
  ROOMS,
  STATIONS,
  TASKS,
  VENTS,
  WALLS,
  WORLD_HEIGHT,
  WORLD_WIDTH
} from './constants.js';

function randomToken() {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function findRoomAt(x, y) {
  for (const r of ROOMS) {
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      return r.id;
    }
  }
  return 'grand_hall';
}

function circleRectPush(cx, cy, r, rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return { x: cx, y: cy };

  if (d2 > 0.0001) {
    const d = Math.sqrt(d2);
    const push = r - d;
    return { x: cx + (dx / d) * push, y: cy + (dy / d) * push };
  }

  // مركز الدائرة داخل المستطيل
  const leftPen = cx - rect.x;
  const rightPen = rect.x + rect.w - cx;
  const topPen = cy - rect.y;
  const botPen = rect.y + rect.h - cy;
  const minPen = Math.min(leftPen, rightPen, topPen, botPen);
  if (minPen === leftPen) return { x: rect.x - r, y: cy };
  if (minPen === rightPen) return { x: rect.x + rect.w + r, y: cy };
  if (minPen === topPen) return { x: cx, y: rect.y - r };
  return { x: cx, y: rect.y + rect.h + r };
}

export function resolveCollisions(x, y, alive, lockedDoorsUntil = {}, now = Date.now()) {
  let nx = Math.max(40 + PLAYER_RADIUS, Math.min(WORLD_WIDTH - 40 - PLAYER_RADIUS, x));
  let ny = Math.max(40 + PLAYER_RADIUS, Math.min(WORLD_HEIGHT - 40 - PLAYER_RADIUS, y));
  if (!alive) return { x: nx, y: ny };

  for (let pass = 0; pass < 2; pass++) {
    for (const wall of WALLS) {
      const pushed = circleRectPush(nx, ny, PLAYER_RADIUS, wall);
      nx = pushed.x;
      ny = pushed.y;
    }
    for (const door of DOORS) {
      if ((lockedDoorsUntil[door.id] || 0) > now) {
        const pushed = circleRectPush(nx, ny, PLAYER_RADIUS, door);
        nx = pushed.x;
        ny = pushed.y;
      }
    }
  }
  return { x: nx, y: ny };
}

export class GameRoom {
  constructor(code, hostName, hostToken = null) {
    this.code = code;
    this.phase = 'lobby'; // 'lobby' | 'playing' | 'meeting' | 'ended'
    this.settings = {
      meetingSeconds: 35,
      killCooldown: 22,
      tasksPerPlayer: 3
    };
    this.players = [];
    this.hostId = null;
    this.bodies = [];
    this.blackoutUntil = 0;
    this.lockedDoorsUntil = {};
    this.forgedUntil = 0;
    this.ledgerLogs = [];
    this.meeting = null;
    this.meetingCooldownUntil = 0;
    this.startedAt = 0;
    this.lastTickAt = 0;
    this.lastReplaySampleAt = 0;
    this.publicLogs = [];
    this.timeline = [];
    this.lastEmotes = {};
    this.winner = null;
    this.seq = 1;
    this.botCounter = 1;

    if (hostName) {
      const host = this.addPlayer(hostName, { isBot: false, token: hostToken });
      this.hostId = host.id;
    }
  }

  nextId(prefix = 'id') {
    return `${prefix}_${this.seq++}`;
  }

  addPublicLog(text, type = 'info') {
    this.publicLogs.push({
      id: this.nextId('log'),
      text,
      type,
      at: Date.now()
    });
    if (this.publicLogs.length > 60) this.publicLogs.shift();
  }

  addPrivateLog(player, text) {
    player.privateLogs.push({
      id: this.nextId('plog'),
      text,
      at: Date.now()
    });
    if (player.privateLogs.length > 30) player.privateLogs.shift();
  }

  recordTimeline(type, { playerId = null, x = null, y = null, isThief = false, text = '' } = {}) {
    if (this.timeline.length >= 220) return;
    this.timeline.push({
      t: Date.now() - (this.startedAt || Date.now()),
      type,
      playerId,
      x: x !== null ? Math.round(x) : null,
      y: y !== null ? Math.round(y) : null,
      isThief,
      text
    });
  }

  getAvailableFigurineId(preferredId = null) {
    const taken = new Set(this.players.map((p) => p.figurineId));
    if (preferredId && FIGURINE_MAP[preferredId] && !taken.has(preferredId)) {
      return preferredId;
    }
    const free = FIGURINES.find((f) => !taken.has(f.id));
    return free ? free.id : FIGURINES[this.players.length % FIGURINES.length].id;
  }

  getPlayer(playerId) {
    return this.players.find((p) => p.id === playerId) || null;
  }

  addPlayer(name, { isBot = false, token = null, figurineId = null } = {}) {
    if (this.phase !== 'lobby') {
      throw new Error('لا يمكن الانضمام بعد بدء المأدبة.');
    }
    if (this.players.length >= 8) {
      throw new Error('الغرفة مكتملة (الحد الأقصى 8 لاعبين).');
    }
    const cleanName = String(name || '').trim().slice(0, 22) || 'ضيف غامض';
    const player = {
      id: this.nextId('p'),
      token: token || randomToken(),
      name: cleanName,
      isBot,
      connected: true,
      figurineId: this.getAvailableFigurineId(figurineId),
      role: 'guest',
      x: 800,
      y: 500,
      vx: 0,
      vy: 0,
      facing: 'right',
      alive: true,
      tasks: [],
      strikeCooldownUntil: 0,
      sabotageCooldownUntil: 0,
      inspectCooldownUntil: 0,
      bellUsed: false,
      currentRoomId: 'grand_hall',
      privateLogs: [],
      ai: null
    };
    this.players.push(player);
    if (!this.hostId && !isBot) {
      this.hostId = player.id;
    }
    this.addPublicLog(`انضم ${player.name} إلى البهو.`, 'info');
    return player;
  }

  addBot() {
    if (this.phase !== 'lobby') {
      throw new Error('يمكن إضافة البوتات في بهو الانتظار فقط.');
    }
    if (this.players.length >= 8) {
      throw new Error('الغرفة مكتملة (الحد الأقصى 8 لاعبين).');
    }
    const botNames = ['جوليان بونديك', 'إيثان هانتر', 'القبطان سبارك', 'أوليفر كوينت', 'برونو واينر', 'لوكاس فينش', 'هاري هودون'];
    const used = new Set(this.players.map((p) => p.name));
    const chosen = botNames.find((n) => !used.has(n)) || `بوت ${this.botCounter++}`;
    return this.addPlayer(chosen, { isBot: true });
  }

  removePlayer(playerId) {
    if (this.phase !== 'lobby') {
      throw new Error('لا يمكن إزالة لاعب أثناء اللعب.');
    }
    const idx = this.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return;
    const [removed] = this.players.splice(idx, 1);
    this.addPublicLog(`غادر ${removed.name} الغرفة.`, 'info');
    if (this.hostId === playerId) {
      const nextHuman = this.players.find((p) => !p.isBot) || this.players[0];
      this.hostId = nextHuman ? nextHuman.id : null;
    }
  }

  selectFigurine(playerId, figurineId) {
    if (this.phase !== 'lobby') {
      throw new Error('تغيير المجسم متاح في البهو فقط.');
    }
    if (!FIGURINE_MAP[figurineId]) {
      throw new Error('مجسم غير صالح.');
    }
    const takenBy = this.players.find((p) => p.figurineId === figurineId && p.id !== playerId);
    if (takenBy) {
      throw new Error(`هذا المجسم اختاره ${takenBy.name} بالفعل.`);
    }
    const player = this.getPlayer(playerId);
    if (!player) throw new Error('لاعب غير موجود.');
    player.figurineId = figurineId;
  }

  updateSettings(requesterId, { meetingSeconds, killCooldown, tasksPerPlayer }) {
    if (requesterId !== this.hostId) {
      throw new Error('فقط صاحب الغرفة يمكنه تعديل الإعدادات.');
    }
    if (this.phase !== 'lobby') {
      throw new Error('الإعدادات تتعدل قبل بدء اللعب فقط.');
    }
    if ([25, 35, 50].includes(Number(meetingSeconds))) {
      this.settings.meetingSeconds = Number(meetingSeconds);
    }
    if ([15, 22, 30].includes(Number(killCooldown))) {
      this.settings.killCooldown = Number(killCooldown);
    }
    if ([2, 3, 4].includes(Number(tasksPerPlayer))) {
      this.settings.tasksPerPlayer = Number(tasksPerPlayer);
    }
  }

  spawnPlayersInCircle() {
    const cx = 800;
    const cy = 500;
    const rad = 115;
    this.players.forEach((p, idx) => {
      const angle = (idx / Math.max(1, this.players.length)) * Math.PI * 2;
      p.x = Math.round(cx + Math.cos(angle) * rad);
      p.y = Math.round(cy + Math.sin(angle) * rad);
      p.vx = 0;
      p.vy = 0;
      p.currentRoomId = 'grand_hall';
    });
  }

  startGame(requesterId) {
    if (requesterId !== this.hostId) {
      throw new Error('فقط صاحب الغرفة يبدأ المأدبة.');
    }
    if (this.players.length < 4) {
      throw new Error('تحتاج اللعبة إلى 4 لاعبين على الأقل (أضف بوتات أو أصدقاء).');
    }

    const now = Date.now();
    this.phase = 'playing';
    this.startedAt = now;
    this.lastTickAt = now;
    this.lastReplaySampleAt = now;
    this.bodies = [];
    this.blackoutUntil = 0;
    this.lockedDoorsUntil = {};
    this.forgedUntil = 0;
    this.ledgerLogs = [];
    this.meeting = null;
    this.meetingCooldownUntil = now + 12000;
    this.winner = null;
    this.publicLogs = [];
    this.timeline = [{ t: 0, type: 'start', text: 'بدأت المأدبة في القاعة الكبرى!' }];

    const rolePool = ['thief', 'detective'];
    if (this.players.length >= 5) rolePool.push('jester');
    if (this.players.length >= 7) rolePool.push('accomplice');
    while (rolePool.length < this.players.length) {
      rolePool.push('guest');
    }
    const shuffledRoles = shuffle(rolePool);

    this.players.forEach((p, idx) => {
      p.role = shuffledRoles[idx];
      p.alive = true;
      p.bellUsed = false;
      p.strikeCooldownUntil = now + 12000;
      p.sabotageCooldownUntil = now + 10000;
      p.inspectCooldownUntil = now + 8000;
      p.privateLogs = [];
      p.ai = null;

      const assigned = shuffle(TASKS).slice(0, this.settings.tasksPerPlayer);
      p.tasks = assigned.map((t) => ({ id: t.id, done: false }));
    });

    this.spawnPlayersInCircle();

    const thief = this.players.find((p) => p.role === 'thief');
    const accomplice = this.players.find((p) => p.role === 'accomplice');

    this.addPrivateLog(thief, 'أنت اللص الرئيسي! تسلل عبر الفتحات السرية وأسقط الضيوف دون أن يراك أحد.');
    if (accomplice) {
      this.addPrivateLog(accomplice, `أنت شريك الظل! اللص الرئيسي هو "${thief.name}". ساعده بالتخريب والتضليل.`);
    }

    for (const p of this.players) {
      if (p.role === 'detective') {
        this.addPrivateLog(p, 'أنت المحقق السري! استخدم "مصباح الحقيقة" عن قرب لفحص المشتبه بهم وأكمل مهامك.');
      } else if (p.role === 'jester') {
        this.addPrivateLog(p, 'أنت المُضَلِّل (Jester)! أقنعهم بطردك في الاجتماع لتفوز وحدك!');
      } else if (p.role === 'guest') {
        this.addPrivateLog(p, 'أنت ضيف نبيل! أنجز مهامك في القصر وراقب من يخرج من الفتحات السرية.');
      }
    }

    this.addPublicLog('🕯️ انطفأت موسيقى المأدبة! تحركوا في القصر وأنجزوا المهام أو اكشفوا اللص.', 'event');
  }

  setVelocity(playerId, vx, vy) {
    if (this.phase !== 'playing') return;
    const p = this.getPlayer(playerId);
    if (!p) return;
    const mag = Math.hypot(vx, vy);
    if (mag > 0.01) {
      const clamped = Math.min(1, mag);
      p.vx = (vx / mag) * clamped;
      p.vy = (vy / mag) * clamped;
      if (Math.abs(p.vx) > 0.1) {
        p.facing = p.vx >= 0 ? 'right' : 'left';
      }
    } else {
      p.vx = 0;
      p.vy = 0;
    }
  }

  moveStep(dtSec, now = Date.now()) {
    let anyMoved = false;
    for (const p of this.players) {
      if (Math.abs(p.vx) < 0.01 && Math.abs(p.vy) < 0.01) continue;
      const speed = p.alive ? PLAYER_SPEED : GHOST_SPEED;
      const nextX = p.x + p.vx * speed * dtSec;
      const nextY = p.y + p.vy * speed * dtSec;
      const resolved = resolveCollisions(nextX, nextY, p.alive, this.lockedDoorsUntil, now);
      if (Math.abs(resolved.x - p.x) > 0.1 || Math.abs(resolved.y - p.y) > 0.1) {
        p.x = resolved.x;
        p.y = resolved.y;
        anyMoved = true;
      }
      const newRoom = findRoomAt(p.x, p.y);
      if (newRoom !== p.currentRoomId) {
        p.currentRoomId = newRoom;
        if (p.alive) {
          this.ledgerLogs.push({
            roomId: newRoom,
            roomName: ROOM_MAP[newRoom]?.name || newRoom,
            playerId: p.id,
            playerName: p.name,
            at: now
          });
          if (this.ledgerLogs.length > 16) this.ledgerLogs.shift();
        }
      }
    }

    if (anyMoved && now - this.lastReplaySampleAt >= 1200) {
      this.lastReplaySampleAt = now;
      const thief = this.players.find((p) => p.role === 'thief');
      if (thief && thief.alive) {
        this.recordTimeline('sample', {
          playerId: thief.id,
          x: thief.x,
          y: thief.y,
          isThief: true,
          text: `تحرك في ${ROOM_MAP[thief.currentRoomId]?.name || 'القصر'}`
        });
      }
    }
    return anyMoved;
  }

  getTaskProgress() {
    const taskHolders = this.players.filter((p) => p.role === 'guest' || p.role === 'detective');
    let total = 0;
    let done = 0;
    for (const p of taskHolders) {
      for (const t of p.tasks) {
        total += 1;
        if (t.done) done += 1;
      }
    }
    return { done, total, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
  }

  completeTask(playerId, taskId) {
    if (this.phase !== 'playing') throw new Error('المهام متاحة أثناء اللعب فقط.');
    const p = this.getPlayer(playerId);
    if (!p) throw new Error('لاعب غير موجود.');
    if (p.role === 'thief' || p.role === 'accomplice') {
      throw new Error('فريق الظلال يتظاهر بالمهام فقط!');
    }
    const taskDef = TASKS.find((t) => t.id === taskId);
    if (!taskDef) throw new Error('مهمة غير صالحة.');
    if (dist(p.x, p.y, taskDef.x, taskDef.y) > 125) {
      throw new Error('اقترب أكثر من محطة المهمة.');
    }
    const slot = p.tasks.find((t) => t.id === taskId);
    if (!slot || slot.done) throw new Error('هذه المهمة منجزة أو ليست ضمن قائمتك.');

    slot.done = true;
    this.addPrivateLog(p, `✅ أنجزت مهمة "${taskDef.name}".`);

    const progress = this.getTaskProgress();
    if (progress.total > 0 && progress.done >= progress.total) {
      this.endGame('guests', '🧩 أكمل الضيوف جميع المهام والألغاز في القصر قبل سيطرة الظلال!');
    }
  }

  strikePlayer(playerId, targetId = null) {
    if (this.phase !== 'playing') throw new Error('لا يمكن تنفيذ الضربة الآن.');
    const striker = this.getPlayer(playerId);
    if (!striker || !striker.alive) throw new Error('لا يمكنك الهجوم الآن.');
    if (striker.role !== 'thief' && striker.role !== 'accomplice') {
      throw new Error('هذه القدرة لفريق الظلال فقط.');
    }
    const now = Date.now();
    if (now < striker.strikeCooldownUntil) {
      throw new Error('القدرة قيد التهدئة!');
    }

    const candidates = this.players.filter(
      (t) =>
        t.id !== striker.id &&
        t.alive &&
        t.role !== 'thief' &&
        t.role !== 'accomplice' &&
        dist(striker.x, striker.y, t.x, t.y) <= 130
    );
    const target = targetId
      ? candidates.find((c) => c.id === targetId)
      : candidates.sort((a, b) => dist(striker.x, striker.y, a.x, a.y) - dist(striker.x, striker.y, b.x, b.y))[0];

    if (!target) {
      throw new Error('لا يوجد ضيف قريب ضمن المدى.');
    }

    target.alive = false;
    target.vx = 0;
    target.vy = 0;
    striker.x = target.x;
    striker.y = target.y;
    striker.currentRoomId = target.currentRoomId;
    striker.strikeCooldownUntil = now + this.settings.killCooldown * 1000;

    this.bodies.push({
      id: this.nextId('body'),
      playerId: target.id,
      name: target.name,
      figurineId: target.figurineId,
      x: target.x,
      y: target.y,
      roomId: target.currentRoomId,
      reported: false
    });

    this.addPrivateLog(target, '👻 أُغمي عليك! أصبحت شبحاً: يمكنك العبور عبر الجدران وإكمال مهامك لمساعدة الضيوف.');
    this.recordTimeline('strike', {
      playerId: striker.id,
      x: target.x,
      y: target.y,
      isThief: striker.role === 'thief',
      text: `🗡️ أسقط ${striker.name} اللاعب ${target.name} في ${ROOM_MAP[target.currentRoomId]?.name || 'القصر'}!`
    });

    this.checkParityWin();
  }

  useVent(playerId) {
    if (this.phase !== 'playing') throw new Error('الفتحات متاحة أثناء الحركة فقط.');
    const p = this.getPlayer(playerId);
    if (!p || !p.alive) throw new Error('غير متاح.');
    if (p.role !== 'thief' && p.role !== 'accomplice') {
      throw new Error('الفتحات السرية لفريق الظلال فقط.');
    }
    const nearVent = VENTS.find((v) => dist(p.x, p.y, v.x, v.y) <= 105);
    if (!nearVent) throw new Error('اقترب من فتحة سرية أولاً.');

    const dest = VENTS.find((v) => v.id === nearVent.targetId);
    p.x = dest.x;
    p.y = dest.y;
    p.currentRoomId = dest.roomId;
    this.recordTimeline('vent', {
      playerId: p.id,
      x: dest.x,
      y: dest.y,
      isThief: p.role === 'thief',
      text: `🕳️ تسلل ${p.name} عبر الفتحة إلى ${ROOM_MAP[dest.roomId]?.name}`
    });
  }

  triggerSabotage(playerId, kind) {
    if (this.phase !== 'playing') throw new Error('التخريب متاح أثناء اللعب فقط.');
    const p = this.getPlayer(playerId);
    if (!p || (p.role !== 'thief' && p.role !== 'accomplice')) {
      throw new Error('التخريب لفريق الظلال فقط.');
    }
    const now = Date.now();
    if (now < p.sabotageCooldownUntil) {
      throw new Error('التخريب قيد التهدئة!');
    }

    p.sabotageCooldownUntil = now + 26000;

    if (kind === 'blackout') {
      this.blackoutUntil = now + 28000;
      this.addPublicLog('🌑 انطفأت شموع القصر! اذهب لبرج الساعة لإصلاح القاطع.', 'blackout');
      this.recordTimeline('blackout', {
        playerId: p.id,
        x: p.x,
        y: p.y,
        isThief: p.role === 'thief',
        text: `🌑 أطفأ ${p.name} شموع القصر!`
      });
    } else if (kind === 'doors') {
      for (const door of DOORS) {
        this.lockedDoorsUntil[door.id] = now + 10000;
      }
      this.addPublicLog('🔒 أُغلقت أبواب الغرف فجأة لمدة 10 ثوانٍ!', 'alert');
    } else if (kind === 'forge') {
      this.forgedUntil = now + 25000;
      this.addPrivateLog(p, '🖋️ زوّرت سجل المراقبة ومصباح الحقيقة لمدة 25 ثانية!');
    } else {
      throw new Error('نوع تخريب غير معروف.');
    }
  }

  fixLights(playerId) {
    if (this.phase !== 'playing') return;
    const p = this.getPlayer(playerId);
    const sw = STATIONS.find((s) => s.id === 'power_switch');
    if (!p || !p.alive || dist(p.x, p.y, sw.x, sw.y) > 120) {
      throw new Error('اقترب من قاطع الشموع في برج الساعة.');
    }
    if (this.blackoutUntil <= Date.now()) {
      throw new Error('الشموع مضيئة بالفعل.');
    }
    this.blackoutUntil = 0;
    this.addPublicLog(`💡 أعاد ${p.name} إضاءة شموع القصر!`, 'event');
  }

  readLedger(playerId) {
    if (this.phase !== 'playing') return;
    const p = this.getPlayer(playerId);
    const ledger = STATIONS.find((s) => s.id === 'ledger');
    if (!p || dist(p.x, p.y, ledger.x, ledger.y) > 120) {
      throw new Error('اقترب من مكتب السجلات في القبو.');
    }
    const now = Date.now();
    const isForged = this.forgedUntil > now;
    const recent = this.ledgerLogs.slice(-4);
    if (recent.length === 0) {
      this.addPrivateLog(p, '📜 سجل المراقبة فارغ حتى الآن.');
      return;
    }
    const lines = recent.map((entry) => {
      const displayName = isForged
        ? this.players[Math.floor(Math.random() * this.players.length)].name
        : entry.playerName;
      return `${displayName} ← ${entry.roomName}`;
    });
    this.addPrivateLog(p, `📜 آخر تحركات السجل: ${lines.join(' | ')}`);
  }

  detectiveScan(playerId, targetId = null) {
    if (this.phase !== 'playing') throw new Error('الفحص متاح أثناء اللعب فقط.');
    const det = this.getPlayer(playerId);
    if (!det || !det.alive || det.role !== 'detective') {
      throw new Error('هذه القدرة للمحقق الحي فقط.');
    }
    const now = Date.now();
    if (now < det.inspectCooldownUntil) {
      throw new Error('مصباح الحقيقة قيد التهدئة!');
    }
    const candidates = this.players.filter(
      (t) => t.id !== det.id && t.alive && dist(det.x, det.y, t.x, t.y) <= 135
    );
    const target = targetId
      ? candidates.find((c) => c.id === targetId)
      : candidates.sort((a, b) => dist(det.x, det.y, a.x, a.y) - dist(det.x, det.y, b.x, b.y))[0];

    if (!target) {
      throw new Error('اقترب من لاعب لفحصه بمصباح الحقيقة.');
    }

    det.inspectCooldownUntil = now + 28000;
    let isEvil = target.role === 'thief' || target.role === 'accomplice';
    if (this.forgedUntil > now) {
      isEvil = !isEvil;
    }
    this.addPrivateLog(
      det,
      `🏮 مصباح الحقيقة على ${target.name}: ${isEvil ? '⚠️ يحمل آثار تسلل مريبة!' : 'يبدو نظيفاً حتى الآن.'}`
    );
  }

  reportOrBell(playerId) {
    if (this.phase !== 'playing') throw new Error('غير متاح الآن.');
    const p = this.getPlayer(playerId);
    if (!p || !p.alive) throw new Error('الأشباح لا يمكنهم استدعاء الاجتماع.');

    const nearBody = this.bodies.find((b) => !b.reported && dist(p.x, p.y, b.x, b.y) <= 130);
    if (nearBody) {
      nearBody.reported = true;
      this.startMeeting(p.id, `📢 أبلغ ${p.name} عن العثور على ${nearBody.name} مُغمى عليه في ${ROOM_MAP[nearBody.roomId]?.name || 'القصر'}!`, nearBody.playerId);
      return;
    }

    const bell = STATIONS.find((s) => s.id === 'bell');
    if (dist(p.x, p.y, bell.x, bell.y) <= 125) {
      if (p.bellUsed) throw new Error('استخدمت جرس الطوارئ مرة بالفعل.');
      if (Date.now() < this.meetingCooldownUntil) throw new Error('الجرس قيد التهدئة!');
      p.bellUsed = true;
      this.startMeeting(p.id, `🔔 دقّ ${p.name} جرس الطوارئ في القاعة الكبرى!`);
      return;
    }

    throw new Error('اقترب من جرس القاعة الكبرى أو من ضيف مُغمى عليه للإبلاغ.');
  }

  startMeeting(initiatorId, reason, bodyPlayerId = null) {
    this.phase = 'meeting';
    this.blackoutUntil = 0;
    this.lockedDoorsUntil = {};
    for (const b of this.bodies) b.reported = true;
    this.spawnPlayersInCircle();

    this.meeting = {
      initiatorId,
      reason,
      bodyPlayerId,
      chat: [],
      votes: {},
      expiresAt: Date.now() + this.settings.meetingSeconds * 1000
    };
    this.addPublicLog(reason, 'event');
    this.recordTimeline('meeting', { playerId: initiatorId, x: 800, y: 500, text: reason });
  }

  sendMeetingChat(playerId, text) {
    if (this.phase !== 'meeting' || !this.meeting) return;
    const p = this.getPlayer(playerId);
    if (!p || !p.alive) return;
    const clean = String(text || '').trim().slice(0, 120);
    if (!clean) return;
    this.meeting.chat.push({
      id: this.nextId('chat'),
      playerId: p.id,
      name: p.name,
      text: clean
    });
    if (this.meeting.chat.length > 40) this.meeting.chat.shift();
  }

  castVote(playerId, suspectId) {
    if (this.phase !== 'meeting' || !this.meeting) return;
    const voter = this.getPlayer(playerId);
    if (!voter || !voter.alive) return;
    if (suspectId !== 'skip') {
      const target = this.getPlayer(suspectId);
      if (!target || !target.alive) return;
    }
    this.meeting.votes[playerId] = suspectId;

    const aliveCount = this.players.filter((p) => p.alive).length;
    if (Object.keys(this.meeting.votes).length >= aliveCount) {
      this.resolveMeeting();
    }
  }

  resolveMeeting() {
    if (this.phase !== 'meeting' || !this.meeting) return;
    const tally = {};
    for (const suspectId of Object.values(this.meeting.votes)) {
      tally[suspectId] = (tally[suspectId] || 0) + 1;
    }

    let topTarget = 'skip';
    let topCount = 0;
    let tied = false;

    for (const [targetId, count] of Object.entries(tally)) {
      if (count > topCount) {
        topCount = count;
        topTarget = targetId;
        tied = false;
      } else if (count === topCount) {
        tied = true;
      }
    }

    this.meeting = null;

    if (tied || topTarget === 'skip' || topCount === 0) {
      this.addPublicLog('⚖️ لم يُطرد أحد في هذا الاجتماع (تخطٍ أو تعادل).', 'info');
      this.resumePlayingAfterMeeting();
      return;
    }

    const ejected = this.getPlayer(topTarget);
    ejected.alive = false;

    if (ejected.role === 'thief') {
      this.endGame('guests', `⚖️ تم طرد اللص الرئيسي "${ejected.name}"! انتصر الضيوف والمحقق.`);
      return;
    }

    if (ejected.role === 'jester') {
      this.endGame('jester', `🎭 وقعتم في الفخ! طُرد المُضَلِّل "${ejected.name}" وفاز بالمأدبة وحده!`);
      return;
    }

    if (ejected.role === 'accomplice') {
      this.addPublicLog(`🎭 طُرد "${ejected.name}" وتبيّن أنه شريك الظل! اللص الرئيسي لا يزال طليقاً!`, 'alert');
    } else {
      this.addPublicLog(`❌ طُرد "${ejected.name}" ولم يكن اللص! (سيكمل مهامه كشبح).`, 'alert');
    }

    this.recordTimeline('eject', {
      playerId: ejected.id,
      x: 800,
      y: 500,
      text: `⚖️ تم طرد ${ejected.name} بعد الاجتماع.`
    });

    if (this.checkParityWin()) return;
    this.resumePlayingAfterMeeting();
  }

  resumePlayingAfterMeeting() {
    const now = Date.now();
    this.phase = 'playing';
    this.meetingCooldownUntil = now + 12000;
    for (const p of this.players) {
      p.strikeCooldownUntil = now + Math.min(12000, this.settings.killCooldown * 1000);
    }
    this.lastTickAt = now;
  }

  checkParityWin() {
    const aliveEvil = this.players.filter(
      (p) => p.alive && (p.role === 'thief' || p.role === 'accomplice')
    ).length;
    const aliveGood = this.players.filter(
      (p) => p.alive && p.role !== 'thief' && p.role !== 'accomplice'
    ).length;
    const aliveThief = this.players.some((p) => p.alive && p.role === 'thief');

    if (!aliveThief) {
      this.endGame('guests', '⚖️ تم إيقاف اللص الرئيسي! انتصر الضيوف.');
      return true;
    }
    if (aliveEvil >= aliveGood) {
      this.endGame('thief', '🗡️ لم يعد هناك عدد كافٍ لإيقاف فريق الظلال! فاز اللص.');
      return true;
    }
    return false;
  }

  sendEmote(playerId, emoteId) {
    const player = this.getPlayer(playerId);
    const emote = QUICK_EMOTES.find((e) => e.id === emoteId);
    if (!player || !emote) return;
    this.lastEmotes[playerId] = { text: emote.text, at: Date.now() };
    if (this.phase === 'meeting' && this.meeting && player.alive) {
      this.sendMeetingChat(playerId, emote.text);
    } else {
      this.addPublicLog(`${player.name}: "${emote.text}"`, 'emote');
    }
  }

  endGame(team, reason) {
    this.phase = 'ended';
    this.meeting = null;
    this.blackoutUntil = 0;
    this.winner = { team, reason };
    this.recordTimeline('end', { text: reason });
    this.addPublicLog(`🏁 نهاية المأدبة: ${reason}`, 'event');
  }

  resetToLobby(requesterId) {
    if (requesterId !== this.hostId) {
      throw new Error('فقط صاحب الغرفة يمكنه إعادة فتح البهو.');
    }
    this.phase = 'lobby';
    this.winner = null;
    this.meeting = null;
    this.bodies = [];
    this.blackoutUntil = 0;
    this.lockedDoorsUntil = {};
    this.forgedUntil = 0;
    this.ledgerLogs = [];
    for (const p of this.players) {
      p.role = 'guest';
      p.alive = true;
      p.tasks = [];
      p.privateLogs = [];
      p.vx = 0;
      p.vy = 0;
      p.x = 800;
      p.y = 500;
      p.ai = null;
    }
    this.addPublicLog('عادت الغرفة إلى البهو لجولة جديدة.', 'info');
  }

  tick(now = Date.now()) {
    const dtSec = Math.min(0.25, Math.max(0.01, (now - (this.lastTickAt || now)) / 1000));
    this.lastTickAt = now;

    if (this.phase === 'meeting' && this.meeting && now >= this.meeting.expiresAt) {
      this.resolveMeeting();
      return true;
    }

    if (this.phase === 'playing') {
      if (this.blackoutUntil > 0 && now >= this.blackoutUntil) {
        this.blackoutUntil = 0;
        this.addPublicLog('💡 استُعيدت شموع القصر تلقائياً.', 'info');
      }
      const moved = this.moveStep(dtSec, now);
      return moved;
    }
    return false;
  }

  toJSON() {
    return {
      code: this.code,
      phase: this.phase,
      settings: this.settings,
      players: this.players,
      hostId: this.hostId,
      bodies: this.bodies,
      blackoutUntil: this.blackoutUntil,
      lockedDoorsUntil: this.lockedDoorsUntil,
      forgedUntil: this.forgedUntil,
      ledgerLogs: this.ledgerLogs,
      meeting: this.meeting,
      meetingCooldownUntil: this.meetingCooldownUntil,
      startedAt: this.startedAt,
      lastTickAt: this.lastTickAt,
      lastReplaySampleAt: this.lastReplaySampleAt,
      publicLogs: this.publicLogs,
      timeline: this.timeline,
      lastEmotes: this.lastEmotes,
      winner: this.winner,
      seq: this.seq,
      botCounter: this.botCounter
    };
  }

  static fromJSON(data) {
    const room = new GameRoom(data.code, null);
    Object.assign(room, data);
    return room;
  }

  getStateForPlayer(viewerId) {
    const viewer = this.getPlayer(viewerId);
    const now = Date.now();
    const isEnded = this.phase === 'ended';
    const viewerIsEvil = Boolean(viewer && (viewer.role === 'thief' || viewer.role === 'accomplice'));
    const canSeeEvilRoles = isEnded || viewerIsEvil;
    const viewerIsGhost = Boolean(viewer && !viewer.alive);
    const thief = this.players.find((p) => p.role === 'thief');

    const lockedDoors = Object.entries(this.lockedDoorsUntil)
      .filter(([, until]) => until > now)
      .map(([id]) => id);

    return {
      code: this.code,
      phase: this.phase,
      hostId: this.hostId,
      settings: this.settings,
      now,
      blackoutActive: this.blackoutUntil > now,
      blackoutRemainingMs: Math.max(0, this.blackoutUntil - now),
      lockedDoors,
      meetingCooldownMs: Math.max(0, this.meetingCooldownUntil - now),
      taskProgress: this.getTaskProgress(),
      bodies: this.bodies.filter((b) => !b.reported || isEnded),
      meeting: this.meeting
        ? {
            initiatorId: this.meeting.initiatorId,
            reason: this.meeting.reason,
            expiresAt: this.meeting.expiresAt,
            chat: this.meeting.chat,
            votedIds: Object.keys(this.meeting.votes),
            myVote: viewer ? this.meeting.votes[viewer.id] || null : null
          }
        : null,
      winner: this.winner,
      publicLogs: this.publicLogs,
      timeline: isEnded ? this.timeline : [],
      lastEmotes: this.lastEmotes,
      players: this.players
        .filter((p) => {
          // الأشباح لا يراها الأحياء أثناء اللعب (يراها الأشباح الآخرون وفي النهاية والاجتماع)
          if (this.phase === 'playing' && !p.alive && viewer && viewer.alive && p.id !== viewer.id) {
            return false;
          }
          return true;
        })
        .map((p) => ({
          id: p.id,
          name: p.name,
          isBot: p.isBot,
          connected: p.connected,
          figurineId: p.figurineId,
          x: Math.round(p.x),
          y: Math.round(p.y),
          vx: p.vx,
          vy: p.vy,
          facing: p.facing,
          alive: p.alive,
          currentRoomId: p.currentRoomId,
          revealedRole: isEnded || (canSeeEvilRoles && (p.role === 'thief' || p.role === 'accomplice'))
            ? p.role
            : null
        })),
      me: viewer
        ? {
            id: viewer.id,
            role: viewer.role,
            alive: viewer.alive,
            x: Math.round(viewer.x),
            y: Math.round(viewer.y),
            tasks: viewer.tasks,
            bellUsed: viewer.bellUsed,
            strikeCooldownMs: Math.max(0, viewer.strikeCooldownUntil - now),
            sabotageCooldownMs: Math.max(0, viewer.sabotageCooldownUntil - now),
            inspectCooldownMs: Math.max(0, viewer.inspectCooldownUntil - now),
            privateLogs: viewer.privateLogs,
            thiefId: canSeeEvilRoles && thief ? thief.id : null,
            canSeeGhosts: viewerIsGhost || isEnded
          }
        : null
    };
  }
}
