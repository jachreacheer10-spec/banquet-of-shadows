import {
  CARD_DEFINITIONS,
  CARD_MAP,
  CHARACTERS,
  CHARACTER_MAP,
  GUEST_ALIBIS,
  QUICK_EMOTES,
  ROOM_MAP,
  ROOMS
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

function createDeck() {
  const deck = [];
  let seq = 1;
  for (const def of CARD_DEFINITIONS) {
    for (let i = 0; i < def.count; i++) {
      deck.push({ uid: `c_${seq++}_${def.id}`, id: def.id });
    }
  }
  return shuffle(deck);
}

export class GameRoom {
  constructor(code, hostName, hostToken = null) {
    this.code = code;
    this.phase = 'lobby'; // 'lobby' | 'playing' | 'reaction' | 'voting' | 'ended'
    this.settings = {
      maxRounds: 8,
      turnSeconds: 30
    };
    this.players = [];
    this.hostId = null;
    this.deck = [];
    this.discardPile = [];
    this.round = 1;
    this.turnsTakenInRound = 0;
    this.turnIndex = 0;
    this.turnDirection = 1;
    this.turnDeadline = null;
    this.sealRoom = null;
    this.sealOriginalRoom = null;
    this.sealCarried = false;
    this.sealExposed = false;
    this.thiefVisited = {};
    this.sealVisitedRooms = new Set();
    this.lockedRooms = {};
    this.pendingReaction = null;
    this.voting = null;
    this.publicLogs = [];
    this.timeline = [];
    this.forgedCluesRemaining = 0;
    this.lastBlackoutAt = 0;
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

  getGuardSweepRound() {
    return this.settings.maxRounds === 6 ? 3 : 4;
  }

  getEscapeUnlockRound() {
    return this.settings.maxRounds === 6 ? 4 : 6;
  }

  addPublicLog(text, type = 'info') {
    this.publicLogs.push({
      id: this.nextId('log'),
      round: this.round,
      text,
      type,
      at: Date.now()
    });
    if (this.publicLogs.length > 80) {
      this.publicLogs.shift();
    }
  }

  addPrivateLog(player, text) {
    player.privateLogs.push({
      id: this.nextId('plog'),
      round: this.round,
      text,
      at: Date.now()
    });
    if (player.privateLogs.length > 40) {
      player.privateLogs.shift();
    }
  }

  getAvailableCharacterId(preferredId = null) {
    const taken = new Set(this.players.map((p) => p.characterId));
    if (preferredId && CHARACTER_MAP[preferredId] && !taken.has(preferredId)) {
      return preferredId;
    }
    const free = CHARACTERS.find((c) => !taken.has(c.id));
    return free ? free.id : CHARACTERS[this.players.length % CHARACTERS.length].id;
  }

  addPlayer(name, { isBot = false, token = null, characterId = null } = {}) {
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
      characterId: this.getAvailableCharacterId(characterId),
      role: 'guest',
      alibi: '',
      objectiveRoom: null,
      objectiveDone: false,
      room: 'grand_hall',
      roomHistory: [],
      hand: [],
      movedThisTurn: false,
      playedThisTurn: false,
      confused: false,
      cleared: false,
      silencedAccomplice: false,
      detectiveCharges: 0,
      lucasUsed: false,
      nathanLastJumpRound: -10,
      brunoCheckedRooms: [],
      privateLogs: []
    };
    this.players.push(player);
    if (!this.hostId && !isBot) {
      this.hostId = player.id;
    }
    this.addPublicLog(`انضم ${player.name} إلى المأدبة.`, 'info');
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
      throw new Error('لا يمكن طرد لاعب أثناء اللعب.');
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

  selectCharacter(playerId, characterId) {
    if (this.phase !== 'lobby') {
      throw new Error('تغيير الشخصية متاح في البهو فقط.');
    }
    if (!CHARACTER_MAP[characterId]) {
      throw new Error('شخصية غير صالحة.');
    }
    const takenBy = this.players.find((p) => p.characterId === characterId && p.id !== playerId);
    if (takenBy) {
      throw new Error(`هذه الشخصية اختارها ${takenBy.name} بالفعل.`);
    }
    const player = this.getPlayer(playerId);
    if (!player) throw new Error('لاعب غير موجود.');
    player.characterId = characterId;
  }

  updateSettings(requesterId, { maxRounds, turnSeconds }) {
    if (requesterId !== this.hostId) {
      throw new Error('فقط صاحب الغرفة يمكنه تعديل الإعدادات.');
    }
    if (this.phase !== 'lobby') {
      throw new Error('الإعدادات تتعدل قبل بدء اللعب فقط.');
    }
    if (maxRounds === 6 || maxRounds === 8) {
      this.settings.maxRounds = maxRounds;
    }
    if ([20, 30, 45].includes(Number(turnSeconds))) {
      this.settings.turnSeconds = Number(turnSeconds);
    }
  }

  getPlayer(playerId) {
    return this.players.find((p) => p.id === playerId) || null;
  }

  getCurrentPlayer() {
    return this.players[this.turnIndex] || null;
  }

  drawCard(player) {
    if (this.deck.length === 0) {
      if (this.discardPile.length === 0) return null;
      this.deck = shuffle(this.discardPile);
      this.discardPile = [];
      this.addPublicLog('تمت إعادة خلط أوراق اللعب المرمية.', 'info');
    }
    const card = this.deck.pop();
    if (card) {
      player.hand.push(card);
    }
    return card;
  }

  enforceHandLimit(player) {
    while (player.hand.length > 6) {
      const removed = player.hand.shift();
      this.discardPile.push(removed);
      this.addPrivateLog(player, `تجاوزت الحد الأقصى (6 أوراق)، فتم التخلص من "${CARD_MAP[removed.id].name}".`);
    }
  }

  startGame(requesterId) {
    if (requesterId !== this.hostId) {
      throw new Error('فقط صاحب الغرفة يبدأ المأدبة.');
    }
    if (this.players.length < 4) {
      throw new Error('تحتاج اللعبة إلى 4 لاعبين على الأقل (أضف بوتات أو أصدقاء).');
    }

    this.phase = 'playing';
    this.deck = createDeck();
    this.discardPile = [];
    this.round = 1;
    this.turnsTakenInRound = 0;
    this.turnIndex = 0;
    this.turnDirection = 1;
    this.sealCarried = false;
    this.sealExposed = false;
    this.thiefVisited = {};
    this.sealVisitedRooms = new Set();
    this.lockedRooms = {};
    this.pendingReaction = null;
    this.voting = null;
    this.winner = null;
    this.publicLogs = [];
    this.timeline = [{ type: 'start', round: 1, text: 'انطفأت الشموع وبدأت المأدبة في القاعة الكبرى.' }];
    this.forgedCluesRemaining = 0;

    // تحديد مكان الختم السري
    const spawnRooms = ROOMS.filter((r) => r.sealSpawnable).map((r) => r.id);
    this.sealRoom = spawnRooms[Math.floor(Math.random() * spawnRooms.length)];
    this.sealOriginalRoom = this.sealRoom;

    // توزيع الأدوار السرية
    const rolePool = ['thief', 'detective'];
    if (this.players.length >= 5) {
      rolePool.push('jester');
    }
    if (this.players.length >= 7) {
      rolePool.push('accomplice');
    }
    while (rolePool.length < this.players.length) {
      rolePool.push('guest');
    }
    const shuffledRoles = shuffle(rolePool);
    const alibis = shuffle(GUEST_ALIBIS);
    const guestRooms = ['library', 'clocktower', 'balcony', 'kitchen', 'cellar'];

    this.players.forEach((p, idx) => {
      p.role = shuffledRoles[idx];
      p.room = 'grand_hall';
      p.roomHistory = [{ round: 1, roomId: 'grand_hall' }];
      p.hand = [];
      p.movedThisTurn = false;
      p.playedThisTurn = false;
      p.confused = false;
      p.cleared = false;
      p.silencedAccomplice = false;
      p.detectiveCharges = p.role === 'detective' ? 2 : 0;
      p.lucasUsed = false;
      p.nathanLastJumpRound = -10;
      p.brunoCheckedRooms = [];
      p.privateLogs = [];
      p.alibi = alibis[idx % alibis.length];
      p.objectiveDone = false;
      p.objectiveRoom = p.role === 'guest'
        ? guestRooms[Math.floor(Math.random() * guestRooms.length)]
        : null;

      const startCards = p.characterId === 'sebastian' ? 5 : 4;
      for (let c = 0; c < startCards; c++) {
        this.drawCard(p);
      }
    });

    const thief = this.players.find((p) => p.role === 'thief');
    const accomplice = this.players.find((p) => p.role === 'accomplice');

    this.addPrivateLog(
      thief,
      `أنت اللص الرئيسي! الختم الملكي مخبأ في "${ROOM_MAP[this.sealRoom].name}". اذهب لالتقاطه قبل الجولة ${this.getGuardSweepRound()}.`
    );
    if (accomplice) {
      this.addPrivateLog(
        accomplice,
        `أنت شريك الظل! اللص الرئيسي هو "${thief.name}". ساعده على التمويه وتشتيت الشكوك.`
      );
    }

    for (const p of this.players) {
      if (p.role === 'detective') {
        this.addPrivateLog(p, 'أنت المحقق السري! لديك شحنتان من "التحقيق الصامت" لكشف الغرف.');
      } else if (p.role === 'jester') {
        this.addPrivateLog(
          p,
          'أنت المُضَلِّل (Jester)! هدفك السري أن تجعلهم يتهمونك خطأً — إذا أُدنت في التصويت تفوز وحدك فوراً!'
        );
      } else if (p.role === 'guest') {
        this.addPrivateLog(
          p,
          `أنت ضيف بريء. سرك الخاص: ${p.alibi} (هدفك الجانبي: زر "${ROOM_MAP[p.objectiveRoom].name}" لسحب ورقة إضافية).`
        );
      }
      // قدرة حافظ أسرار الظلال
      if (p.characterId === 'damon') {
        const safeRoom = spawnRooms.find((rId) => rId !== this.sealRoom);
        if (safeRoom) {
          this.addPrivateLog(p, `بصفتك ${CHARACTER_MAP[p.characterId].name}: "${ROOM_MAP[safeRoom].name}" خالية تماماً من الختم!`);
        }
      }
    }

    this.addPublicLog('انطفأت الشموع في قصر المرايا وسُرق الختم الملكي! بدأت المأدبة.', 'event');
    this.beginPlayerTurn();
  }

  beginPlayerTurn() {
    if (this.phase === 'ended') return;
    const current = this.getCurrentPlayer();
    if (!current) return;

    current.movedThisTurn = false;
    current.playedThisTurn = false;

    // تحقق إن كان اللص قد وصل للشرفة مسبقاً وأُتيحت بوابة الهروب
    if (
      current.role === 'thief' &&
      this.sealCarried &&
      current.room === 'balcony' &&
      this.round >= this.getEscapeUnlockRound()
    ) {
      this.endGame('thief', `تسلل ${current.name} (اللص) عبر الشرفة السرية ومعه الختم الملكي!`);
      return;
    }

    const drawn = this.drawCard(current);
    if (drawn) {
      this.addPrivateLog(current, `سحبت ورقة "${CARD_MAP[drawn.id].name}".`);
    }
    this.enforceHandLimit(current);
    this.turnDeadline = Date.now() + this.settings.turnSeconds * 1000;
  }

  isRoomLocked(roomId) {
    const exp = this.lockedRooms[roomId];
    return typeof exp === 'number' && exp >= this.round;
  }

  getReachableRooms(player) {
    if (player.confused) return [];
    const currentRoom = ROOM_MAP[player.room];
    const isArthur = player.characterId === 'arthur';
    if (!isArthur && this.isRoomLocked(player.room)) {
      return [];
    }
    // ناثان دريكر يستطيع القفز لأي غرفة غير مقفلة مرة كل جولتين
    if (player.characterId === 'nathan' && this.round - player.nathanLastJumpRound >= 2) {
      return ROOMS
        .filter((r) => r.id !== player.room && (isArthur || !this.isRoomLocked(r.id)))
        .map((r) => r.id);
    }
    return currentRoom.neighbors.filter((nId) => isArthur || !this.isRoomLocked(nId));
  }

  movePlayerToRoom(player, targetRoomId, { viaCard = false, logText = null } = {}) {
    const prevRoom = player.room;
    player.room = targetRoomId;
    player.roomHistory.push({ round: this.round, roomId: targetRoomId });

    if (player.role === 'thief') {
      if (!this.thiefVisited[targetRoomId]) {
        this.thiefVisited[targetRoomId] = [];
      }
      this.thiefVisited[targetRoomId].push(this.round);
      if (this.sealCarried) {
        this.sealVisitedRooms.add(targetRoomId);
      }
    }

    if (logText) {
      this.addPublicLog(logText, 'info');
    }
    if (this.timeline.length < 120) {
      this.timeline.push({
        type: 'move',
        round: this.round,
        playerId: player.id,
        roomId: targetRoomId,
        isThief: player.role === 'thief',
        text: `${player.name} ← ${ROOM_MAP[targetRoomId].name}`
      });
    }

    // التقاط الختم تلقائياً عند دخول اللص لغرفة الختم
    if (player.role === 'thief' && !this.sealCarried && this.sealRoom === targetRoomId) {
      this.sealCarried = true;
      this.sealRoom = null;
      this.sealVisitedRooms.add(targetRoomId);
      if (this.timeline.length < 120) {
        this.timeline.push({
          type: 'pickup',
          round: this.round,
          playerId: player.id,
          roomId: targetRoomId,
          isThief: true,
          text: `👑 التقط ${player.name} الختم الملكي سراً من ${ROOM_MAP[targetRoomId].name}!`
        });
      }
      this.addPrivateLog(
        player,
        `التقطت الختم الملكي سراً من "${ROOM_MAP[targetRoomId].name}"! توجه إلى الشرفة السرية في الجولة ${this.getEscapeUnlockRound()} أو انجُ حتى الفجر.`
      );
      const accomplice = this.players.find((p) => p.role === 'accomplice');
      if (accomplice) {
        this.addPrivateLog(accomplice, 'همسة سرية: التقط اللص الختم الملكي بنجاح!');
      }
    }

    // فوز اللص بالهروب عبر الشرفة
    if (
      player.role === 'thief' &&
      this.sealCarried &&
      targetRoomId === 'balcony' &&
      this.round >= this.getEscapeUnlockRound()
    ) {
      this.endGame('thief', `هرب ${player.name} (اللص) عبر الشرفة السرية حاملاً الختم الملكي!`);
      return;
    }

    // هدف الضيف الجانبي
    if (player.role === 'guest' && !player.objectiveDone && player.objectiveRoom === targetRoomId) {
      player.objectiveDone = true;
      const bonus = this.drawCard(player);
      this.enforceHandLimit(player);
      this.addPrivateLog(
        player,
        `أتممت هدفك الجانبي بزيارة "${ROOM_MAP[targetRoomId].name}" وسحبت ورقة إضافية (${bonus ? CARD_MAP[bonus.id].name : ''})!`
      );
    }

    // قدرة ذوّاق المآدب الغامضة
    if (
      player.characterId === 'bruno' &&
      (targetRoomId === 'kitchen' || targetRoomId === 'cellar') &&
      !player.brunoCheckedRooms.includes(targetRoomId)
    ) {
      player.brunoCheckedRooms.push(targetRoomId);
      const thiefWasHere = (this.thiefVisited[targetRoomId] || []).length > 0;
      this.addPrivateLog(
        player,
        `حاسة ${CHARACTER_MAP[player.characterId].name}: ${thiefWasHere ? 'نعم، مرّ اللص بهذه الغرفة سابقاً!' : 'لم يطأ اللص هذه الغرفة حتى الآن.'}`
      );
    }

    // تسجيل قفزة ناثان إذا لم تكن غرفة مجاورة ولم تكن عبر ورقة
    if (!viaCard && player.characterId === 'nathan' && !ROOM_MAP[prevRoom].neighbors.includes(targetRoomId)) {
      player.nathanLastJumpRound = this.round;
    }
  }

  freeMove(playerId, targetRoomId) {
    if (this.phase !== 'playing') throw new Error('لا يمكن التحرك الآن.');
    const current = this.getCurrentPlayer();
    if (!current || current.id !== playerId) throw new Error('ليس دورك.');
    if (current.movedThisTurn) throw new Error('تحركت بالفعل في هذا الدور.');
    if (current.confused) throw new Error('أنت مرتبك في الظلام ولا تستطيع التحرك هذا الدور.');

    const reachable = this.getReachableRooms(current);
    if (!reachable.includes(targetRoomId)) {
      throw new Error('هذه الغرفة غير متاحة للتحرك المجاني.');
    }

    current.movedThisTurn = true;
    this.movePlayerToRoom(current, targetRoomId, {
      viaCard: false,
      logText: `انتقل ${current.name} إلى ${ROOM_MAP[targetRoomId].name}.`
    });
  }

  consumeForge() {
    if (this.forgedCluesRemaining > 0) {
      this.forgedCluesRemaining -= 1;
      return true;
    }
    return false;
  }

  detectiveInspect(playerId, roomId) {
    if (this.phase !== 'playing') throw new Error('التحقيق متاح أثناء دورك فقط.');
    const current = this.getCurrentPlayer();
    if (!current || current.id !== playerId) throw new Error('ليس دورك.');
    if (current.role !== 'detective') throw new Error('هذه القدرة للمحقق السري فقط.');
    if (current.detectiveCharges <= 0) throw new Error('نفدت شحنات التحقيق الصامت.');
    if (!ROOM_MAP[roomId]) throw new Error('غرفة غير صالحة.');

    current.detectiveCharges -= 1;
    const visits = this.thiefVisited[roomId] || [];
    let recent = visits.some((r) => r >= this.round - 1);
    if (this.consumeForge()) {
      recent = !recent;
    }
    this.addPrivateLog(
      current,
      `تحقيق صامت في "${ROOM_MAP[roomId].name}": ${recent ? '⚠️ نعم! اللص دخلها في هذه الجولة أو السابقة!' : 'لم يدخلها اللص في آخر جولتين.'} (المتبقي: ${current.detectiveCharges})`
    );
  }

  playCard(playerId, cardUid, { targetPlayerId = null, targetRoomId = null } = {}) {
    if (this.phase !== 'playing') throw new Error('لا يمكن لعب ورقة الآن.');
    const current = this.getCurrentPlayer();
    if (!current || current.id !== playerId) throw new Error('ليس دورك.');
    if (current.playedThisTurn) throw new Error('لعبت ورقة بالفعل في هذا الدور.');

    const cardIdx = current.hand.findIndex((c) => c.uid === cardUid);
    if (cardIdx === -1) throw new Error('الورقة غير موجودة في يدك.');

    const cardInstance = current.hand[cardIdx];
    const def = CARD_MAP[cardInstance.id];

    if (def.targetType === 'reaction') {
      throw new Error('ورقة "إشاعة كاذبة" تُلعب فقط كرد فعل على ورقة خصم!');
    }
    if (current.silencedAccomplice && def.category === 'purple') {
      throw new Error('تم كشفك كشريك ظل ولا يمكنك لعب أوراق الخداع!');
    }

    // التحقق من الهدف
    if (def.targetType === 'room' && !ROOM_MAP[targetRoomId]) {
      throw new Error('يجب اختيار غرفة صالحة.');
    }
    if (def.targetType === 'other_player') {
      const target = this.getPlayer(targetPlayerId);
      if (!target || target.id === current.id) {
        throw new Error('يجب اختيار لاعب آخر.');
      }
    }
    if (def.targetType === 'nearby_player') {
      const target = this.getPlayer(targetPlayerId);
      const nearby = target && target.id !== current.id &&
        (target.room === current.room || ROOM_MAP[current.room].neighbors.includes(target.room));
      if (!nearby) {
        throw new Error('يجب اختيار لاعب في نفس غرفتك أو غرفة مجاورة.');
      }
    }

    // إزالة الورقة من اليد
    current.hand.splice(cardIdx, 1);
    current.playedThisTurn = true;
    this.discardPile.push(cardInstance);

    // تحقق من وجود لاعب آخر يملك "إشاعة كاذبة" لإلغاء الأوراق الزرقاء والذهبية
    if (def.category === 'blue' || def.category === 'gold') {
      const reactablePlayers = this.players.filter(
        (p) => p.id !== current.id && p.hand.some((c) => c.id === 'false_rumor')
      );
      if (reactablePlayers.length > 0) {
        this.phase = 'reaction';
        this.pendingReaction = {
          cardInstance,
          playerId: current.id,
          targetPlayerId,
          targetRoomId,
          eligibleIds: reactablePlayers.map((p) => p.id),
          passedIds: [],
          expiresAt: Date.now() + 5000
        };
        this.addPublicLog(`لعب ${current.name} ورقة "${def.name}"... (فرصة اعتراض سريعة!)`, 'alert');
        return;
      }
    }

    this.resolveCardEffect(current, cardInstance, { targetPlayerId, targetRoomId });
  }

  respondReaction(playerId, counter = false) {
    if (this.phase !== 'reaction' || !this.pendingReaction) return;
    const pr = this.pendingReaction;
    if (!pr.eligibleIds.includes(playerId)) return;

    if (counter) {
      const responder = this.getPlayer(playerId);
      const idx = responder.hand.findIndex((c) => c.id === 'false_rumor');
      if (idx !== -1) {
        const [rumorCard] = responder.hand.splice(idx, 1);
        this.discardPile.push(rumorCard);
        const origDef = CARD_MAP[pr.cardInstance.id];
        this.addPublicLog(`💨 أطلق ${responder.name} "إشاعة كاذبة" وألغى مفعول "${origDef.name}"!`, 'alert');

        if (responder.characterId === 'salim') {
          const extra = this.drawCard(responder);
          this.enforceHandLimit(responder);
          if (extra) this.addPrivateLog(responder, `قدرة ${CHARACTER_MAP[responder.characterId].name}: سحبت "${CARD_MAP[extra.id].name}".`);
        }

        this.pendingReaction = null;
        this.phase = 'playing';
        return;
      }
    }

    if (!pr.passedIds.includes(playerId)) {
      pr.passedIds.push(playerId);
    }

    if (pr.passedIds.length >= pr.eligibleIds.length) {
      this.finalizePendingReaction();
    }
  }

  finalizePendingReaction() {
    if (this.phase !== 'reaction' || !this.pendingReaction) return;
    const pr = this.pendingReaction;
    this.pendingReaction = null;
    this.phase = 'playing';
    const player = this.getPlayer(pr.playerId);
    if (player) {
      this.resolveCardEffect(player, pr.cardInstance, {
        targetPlayerId: pr.targetPlayerId,
        targetRoomId: pr.targetRoomId
      });
    }
  }

  resolveCardEffect(player, cardInstance, { targetPlayerId, targetRoomId }) {
    const def = CARD_MAP[cardInstance.id];

    // قدرة سيد الفوضى عند لعب ورقة بنفسجية
    if (def.category === 'purple' && player.characterId === 'salim') {
      const extra = this.drawCard(player);
      this.enforceHandLimit(player);
      if (extra) {
        this.addPrivateLog(player, `قدرة ${CHARACTER_MAP[player.characterId].name}: سحبت "${CARD_MAP[extra.id].name}".`);
      }
    }

    switch (cardInstance.id) {
      case 'secret_passage': {
        this.movePlayerToRoom(player, targetRoomId, {
          viaCard: true,
          logText: `🚪 استخدم ${player.name} ممراً سرياً وانتقل إلى ${ROOM_MAP[targetRoomId].name}!`
        });
        break;
      }
      case 'lock_door': {
        this.lockedRooms[targetRoomId] = this.round + 1;
        this.addPublicLog(`🔒 أغلق ${player.name} أبواب "${ROOM_MAP[targetRoomId].name}" حتى نهاية الجولة القادمة!`, 'alert');
        break;
      }
      case 'summon_hall': {
        const target = this.getPlayer(targetPlayerId);
        this.addPublicLog(`📯 استدعى ${player.name} اللاعب ${target.name} إلى "${ROOM_MAP[player.room].name}"!`, 'info');
        this.movePlayerToRoom(target, player.room, { viaCard: true });
        break;
      }
      case 'room_sweep': {
        const rId = player.room;
        let hasSeal = !this.sealCarried && this.sealRoom === rId;
        let thiefRecent = (this.thiefVisited[rId] || []).some((r) => r >= this.round - 1);
        if (this.consumeForge()) {
          hasSeal = !hasSeal;
          thiefRecent = !thiefRecent;
        }
        this.addPublicLog(`🔎 قام ${player.name} بتمشيط "${ROOM_MAP[rId].name}" سراً.`, 'info');
        this.addPrivateLog(
          player,
          `نتيجة تمشيط "${ROOM_MAP[rId].name}": ${hasSeal ? '👑 الختم هنا الآن!' : 'الختم ليس هنا.'} | ${thiefRecent ? '⚠️ مرّ اللص من هنا آخر جولتين!' : 'لا أثر حديثاً للّص.'}`
        );
        break;
      }
      case 'wing_scan': {
        const r = ROOM_MAP[targetRoomId];
        let visitors = this.players.filter((p) =>
          p.roomHistory.some((h) => h.roomId === targetRoomId)
        ).length;
        let carrierVisited = this.sealVisitedRooms.has(targetRoomId);
        if (this.consumeForge()) {
          carrierVisited = !carrierVisited;
          visitors = Math.max(0, visitors + (visitors > 0 ? -1 : 1));
        }
        this.addPublicLog(`📜 فحص ${player.name} سجلات "${r.name}" سراً.`, 'info');
        this.addPrivateLog(
          player,
          `سجل "${r.name}": عدد من زاروها = ${visitors} | حامل الختم زارها بعد السرقة؟ ${carrierVisited ? 'نعم!' : 'لا.'}`
        );
        break;
      }
      case 'servant_testimony': {
        const target = this.getPlayer(targetPlayerId);
        const lastVisit = target.roomHistory[target.roomHistory.length - 1];
        let reportedRoomId = lastVisit.roomId;
        if (this.consumeForge()) {
          const fake = ROOMS.filter((r) => r.id !== lastVisit.roomId);
          reportedRoomId = fake[Math.floor(Math.random() * fake.length)].id;
        }
        const sampleCard = target.hand.length > 0
          ? target.hand[Math.floor(Math.random() * target.hand.length)]
          : null;
        this.addPublicLog(`👁️ استمع ${player.name} لشهادة خادم حول ${target.name}.`, 'info');
        this.addPrivateLog(
          player,
          `شهادة حول ${target.name}: يتواجد حالياً في "${ROOM_MAP[reportedRoomId].name}"${sampleCard ? `، ويحمل ورقة "${CARD_MAP[sampleCard.id].name}".` : '، ويده فارغة.'}`
        );
        break;
      }
      case 'footprint': {
        const target = this.getPlayer(targetPlayerId);
        let lastTwo = target.roomHistory.slice(-2).map((h) => ROOM_MAP[h.roomId].name);
        if (this.consumeForge()) {
          const fakePool = ROOMS.filter((r) => r.id !== target.room);
          const fakeRoom = fakePool[Math.floor(Math.random() * fakePool.length)];
          lastTwo = [...lastTwo.slice(0, -1), fakeRoom.name];
        }
        this.addPublicLog(
          `👣 كشفت آثار الأقدام آخر تحرك لـ ${target.name}: (${lastTwo.join(' ← ')}).`,
          'alert'
        );
        break;
      }
      case 'detective_instinct': {
        this.drawCard(player);
        this.drawCard(player);
        this.enforceHandLimit(player);
        const thief = this.players.find((p) => p.role === 'thief');
        const currentSealRoom = this.sealCarried ? thief.room : this.sealRoom;
        let wing = ROOM_MAP[currentSealRoom].wing;
        if (this.consumeForge()) {
          wing = wing === 'north' ? 'south' : 'north';
        }
        const wingText = wing === 'north'
          ? 'الجناح الشمالي (المكتبة / برج الساعة / الشرفة)'
          : 'الجناح الجنوبي (القاعة الكبرى / المطبخ / القبو)';
        this.addPublicLog(`✨ حدس المحقق (${player.name}): الختم الملكي حالياً في ${wingText}!`, 'event');
        break;
      }
      case 'lantern_of_truth': {
        const target = this.getPlayer(targetPlayerId);
        let carriesSeal = target.role === 'thief' && this.sealCarried;
        if (this.consumeForge()) {
          carriesSeal = !carriesSeal;
        }
        this.addPublicLog(`🏮 سلّط ${player.name} مصباح الحقيقة على ${target.name} سراً.`, 'info');
        this.addPrivateLog(
          player,
          `مصباح الحقيقة على ${target.name}: ${carriesSeal ? '🔥 نعم! هذا اللاعب يحمل الختم الملكي الآن!' : 'لا يحمل الختم الملكي حالياً.'}`
        );
        break;
      }
      case 'blackout': {
        this.lastBlackoutAt = Date.now();
        if (this.timeline.length < 120) {
          this.timeline.push({ type: 'blackout', round: this.round, text: '🌑 انطفأت الشموع وتبعثر الجميع!' });
        }
        const roomIds = ROOMS.map((r) => r.id);
        for (const p of this.players) {
          const rndRoom = roomIds[Math.floor(Math.random() * roomIds.length)];
          this.movePlayerToRoom(p, rndRoom, { viaCard: true });
        }
        this.addPublicLog(`🌑 انطفأت الشموع فجأة! تفرّق جميع الضيوف في الظلام بين الغرف!`, 'blackout');
        break;
      }
      case 'whisper_swap': {
        const target = this.getPlayer(targetPlayerId);
        const count = Math.min(2, player.hand.length, target.hand.length);
        if (count === 0) {
          this.addPublicLog(`🃏 همس ${player.name} مع ${target.name} لكن لم تكن هناك أوراق كافية للتبديل.`, 'info');
        } else {
          for (let i = 0; i < count; i++) {
            const i1 = Math.floor(Math.random() * player.hand.length);
            const i2 = Math.floor(Math.random() * target.hand.length);
            const c1 = player.hand[i1];
            const c2 = target.hand[i2];
            player.hand[i1] = c2;
            target.hand[i2] = c1;
          }
          this.addPublicLog(`🃏 تبادل ${player.name} و${target.name} أوراقاً سراً في الهمس!`, 'info');
        }
        break;
      }
      case 'shadow_confusion': {
        const target = this.getPlayer(targetPlayerId);
        target.confused = true;
        this.addPublicLog(`🌀 أربكت الظلال ${target.name}! لن يتمكن من الحركة المجانية في دوره القادم.`, 'alert');
        break;
      }
      case 'reverse_turn': {
        this.turnDirection *= -1;
        const nextIdx = (this.turnIndex + this.turnDirection + this.players.length) % this.players.length;
        const nextPlayer = this.players[nextIdx];
        let revealedText = '';
        if (nextPlayer && nextPlayer.hand.length > 0) {
          const rnd = nextPlayer.hand[Math.floor(Math.random() * nextPlayer.hand.length)];
          revealedText = ` وكُشفت ورقة من يد ${nextPlayer.name}: "${CARD_MAP[rnd.id].name}"!`;
        }
        this.addPublicLog(`🔄 عكس ${player.name} اتجاه المأدبة!${revealedText}`, 'alert');
        break;
      }
      case 'forge_record': {
        this.forgedCluesRemaining += 1;
        this.addPublicLog(`🖋️ تسلل ${player.name} قرب أرشيف السجلات في الظلام...`, 'info');
        this.addPrivateLog(
          player,
          '🖋️ زوّرت السجل بنجاح! ورقة الدليل أو التحقيق التالية ستُظهر معلومة مضللة!'
        );
        break;
      }
      case 'mass_search': {
        const revealed = this.players.map((p) => {
          if (p.hand.length === 0) return `${p.name}: (بدون أوراق)`;
          const rnd = p.hand[Math.floor(Math.random() * p.hand.length)];
          return `${p.name}: ${CARD_MAP[rnd.id].name}`;
        });
        this.addPublicLog(`🔦 تفتيش جماعي أمر به ${player.name}! ${revealed.join(' | ')}`, 'event');
        break;
      }
      case 'royal_accusation': {
        this.startVoting(player.id, false, `⚖️ أعلن ${player.name} اتهاماً ملكياً! صوّتوا لاختيار المشتبه به.`);
        break;
      }
      default:
        break;
    }
  }

  startVoting(initiatorId, isFinalTrial, reason) {
    this.phase = 'voting';
    this.voting = {
      initiatorId,
      isFinalTrial,
      reason,
      votes: {},
      expiresAt: Date.now() + 15000
    };
    this.addPublicLog(reason, 'event');
  }

  castVote(playerId, suspectId) {
    if (this.phase !== 'voting' || !this.voting) return;
    const voter = this.getPlayer(playerId);
    if (!voter || voter.silencedAccomplice) return;
    if (suspectId !== 'skip' && !this.getPlayer(suspectId)) return;

    this.voting.votes[playerId] = suspectId;

    const eligibleVoters = this.players.filter((p) => !p.silencedAccomplice);
    if (Object.keys(this.voting.votes).length >= eligibleVoters.length) {
      this.resolveVoting();
    }
  }

  resolveVoting() {
    if (this.phase !== 'voting' || !this.voting) return;
    const { isFinalTrial, votes } = this.voting;
    const tally = {};

    for (const [voterId, targetId] of Object.entries(votes)) {
      const voter = this.getPlayer(voterId);
      const weight = voter && voter.characterId === 'rami' ? 2 : 1;
      tally[targetId] = (tally[targetId] || 0) + weight;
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

    this.voting = null;

    if (tied || topTarget === 'skip' || topCount === 0) {
      this.addPublicLog('⚖️ لم يتفق النبلاء على مشتبه به! انتهى التصويت دون إدانة.', 'info');
      if (isFinalTrial) {
        this.endGame('thief', 'أشرقت الشمس قبل القبض على اللص! فاز فريق الظلال.');
        return;
      }
      this.phase = 'playing';
      return;
    }

    const accused = this.getPlayer(topTarget);
    if (accused.role === 'thief') {
      this.endGame('guests', `⚖️ تم القبض على اللص الرئيسي "${accused.name}"! انتصر الضيوف والمحقق.`);
      return;
    }

    if (accused.role === 'jester') {
      this.endGame('jester', `🎭 وقعتم في الفخ! أُدين المُضَلِّل "${accused.name}" وفاز بالرهان وحده!`);
      return;
    }

    if (accused.role === 'accomplice') {
      accused.silencedAccomplice = true;
      this.addPublicLog(`🎭 قُبض على "${accused.name}" وتبيّن أنه شريك الظل! حُرم من التصويت وأوراق الخداع، لكن اللص الرئيسي لا يزال طليقاً!`, 'alert');
      if (isFinalTrial) {
        this.endGame('thief', 'أشرقت الشمس دون كشف اللص الرئيسي!');
        return;
      }
      this.phase = 'playing';
      return;
    }

    // إدانة بريء
    accused.cleared = true;
    if (isFinalTrial) {
      this.endGame('thief', `أخطأ القصر بإدانة البريء "${accused.name}" وأشرقت الشمس! هرب اللص.`);
      return;
    }

    const lucas = this.players.find((p) => p.characterId === 'lucas' && !p.lucasUsed);
    let penalty = 2;
    if (lucas) {
      lucas.lucasUsed = true;
      penalty = 1;
      this.addPublicLog(`🕵️ أُدين البريء "${accused.name}" (وبرّئ رسمياً)، لكن ${CHARACTER_MAP[lucas.characterId].name} خفّف ضياع الوقت إلى +1 جولة فقط!`, 'alert');
    } else {
      this.addPublicLog(`❌ أُدين البريء "${accused.name}" خطأً (أصبح مبرّأً رسمياً)، وتقدم الفجر +2 جولة!`, 'alert');
    }

    this.phase = 'playing';
    this.advanceRoundBy(penalty);
  }

  advanceRoundBy(steps) {
    for (let i = 0; i < steps; i++) {
      this.round += 1;
      if (this.round > this.settings.maxRounds) {
        this.round = this.settings.maxRounds;
        this.startVoting(null, true, '🌅 المحاكمة الأخيرة قبل شروق الشمس! صوّتوا للقبض على اللص.');
        return;
      }
      this.triggerRoundEvent();
      if (this.phase !== 'playing') return;
    }
  }

  triggerRoundEvent() {
    if (this.round === 2) {
      this.addPublicLog('⛈️ حدث القصر (الجولة 2 — عاصفة رعدية): يسحب كل لاعب ورقة إضافية!', 'event');
      for (const p of this.players) {
        this.drawCard(p);
        this.enforceHandLimit(p);
      }
    } else if (this.round === this.getGuardSweepRound()) {
      if (!this.sealCarried && this.sealRoom) {
        this.sealExposed = true;
        this.addPublicLog(`🛡️ حدث القصر (الجولة ${this.round} — تفتيش الحرس): وجد الحرس الختم متروكاً في "${ROOM_MAP[this.sealRoom].name}"!`, 'event');
      } else {
        this.addPublicLog(`🛡️ حدث القصر (الجولة ${this.round} — تفتيش الحرس): الختم اختفى من مكانه! اللص يحمله الآن!`, 'event');
      }
    } else if (this.round === this.getEscapeUnlockRound()) {
      this.addPublicLog(`🌙 حدث القصر (الجولة ${this.round} — اقتراب الفجر): فُتحت بوابة الشرفة السرية للهروب!`, 'event');
    }
  }

  endTurn(playerId) {
    if (this.phase !== 'playing') return;
    const current = this.getCurrentPlayer();
    if (!current || current.id !== playerId) throw new Error('ليس دورك.');

    // إزالة حالة الارتباك بعد انتهاء دوره
    current.confused = false;

    this.turnsTakenInRound += 1;
    this.turnIndex = (this.turnIndex + this.turnDirection + this.players.length) % this.players.length;

    if (this.turnsTakenInRound >= this.players.length) {
      this.turnsTakenInRound = 0;
      this.round += 1;
      if (this.round > this.settings.maxRounds) {
        this.round = this.settings.maxRounds;
        this.startVoting(null, true, '🌅 المحاكمة الأخيرة قبل شروق الشمس! فرصة أخيرة للقبض على اللص.');
        return;
      }
      this.triggerRoundEvent();
      if (this.phase !== 'playing') return;
    }

    this.beginPlayerTurn();
  }

  sendEmote(playerId, emoteId) {
    const player = this.getPlayer(playerId);
    const emote = QUICK_EMOTES.find((e) => e.id === emoteId);
    if (!player || !emote) return;
    this.lastEmotes[playerId] = { text: emote.text, at: Date.now() };
    this.addPublicLog(`${player.name}: "${emote.text}"`, 'emote');
  }

  endGame(team, reason) {
    this.phase = 'ended';
    this.pendingReaction = null;
    this.voting = null;
    this.winner = { team, reason };
    if (this.timeline.length < 120) {
      this.timeline.push({ type: 'end', round: this.round, text: reason });
    }
    this.addPublicLog(`🏁 نهاية المأدبة: ${reason}`, 'event');
  }

  resetToLobby(requesterId) {
    if (requesterId !== this.hostId) {
      throw new Error('فقط صاحب الغرفة يمكنه إعادة فتح البهو.');
    }
    this.phase = 'lobby';
    this.winner = null;
    this.pendingReaction = null;
    this.voting = null;
    this.round = 1;
    for (const p of this.players) {
      p.role = 'guest';
      p.hand = [];
      p.room = 'grand_hall';
      p.roomHistory = [];
      p.privateLogs = [];
      p.cleared = false;
      p.silencedAccomplice = false;
      p.confused = false;
      p.objectiveDone = false;
    }
    this.addPublicLog('عادت الغرفة إلى بهو الاستعداد لجولة جديدة.', 'info');
  }

  tickTimers() {
    const now = Date.now();
    if (this.phase === 'reaction' && this.pendingReaction && now >= this.pendingReaction.expiresAt) {
      this.finalizePendingReaction();
      return true;
    }
    if (this.phase === 'voting' && this.voting && now >= this.voting.expiresAt) {
      this.resolveVoting();
      return true;
    }
    if (this.phase === 'playing' && this.turnDeadline && now >= this.turnDeadline) {
      const current = this.getCurrentPlayer();
      if (current) {
        this.addPublicLog(`⏱️ انتهى وقت ${current.name}.`, 'info');
        this.endTurn(current.id);
        return true;
      }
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
      deck: this.deck,
      discardPile: this.discardPile,
      round: this.round,
      turnsTakenInRound: this.turnsTakenInRound,
      turnIndex: this.turnIndex,
      turnDirection: this.turnDirection,
      turnDeadline: this.turnDeadline,
      sealRoom: this.sealRoom,
      sealOriginalRoom: this.sealOriginalRoom,
      sealCarried: this.sealCarried,
      sealExposed: this.sealExposed,
      thiefVisited: this.thiefVisited,
      sealVisitedRooms: Array.from(this.sealVisitedRooms),
      lockedRooms: this.lockedRooms,
      pendingReaction: this.pendingReaction,
      voting: this.voting,
      publicLogs: this.publicLogs,
      timeline: this.timeline,
      forgedCluesRemaining: this.forgedCluesRemaining,
      lastBlackoutAt: this.lastBlackoutAt,
      lastEmotes: this.lastEmotes,
      winner: this.winner,
      seq: this.seq,
      botCounter: this.botCounter
    };
  }

  static fromJSON(data) {
    const room = new GameRoom(data.code, null);
    Object.assign(room, data);
    room.sealVisitedRooms = new Set(data.sealVisitedRooms || []);
    return room;
  }

  /**
   * إرجاع نسخة آمنة من حالة اللعبة مخصصة للاعب واحد فقط (تحفظ الأسرار والأوراق).
   */
  getStateForPlayer(viewerId) {
    const viewer = this.getPlayer(viewerId);
    const current = this.getCurrentPlayer();
    const isEnded = this.phase === 'ended';

    const canSeeThiefSecret = isEnded || (viewer && (viewer.role === 'thief' || viewer.role === 'accomplice'));
    const thief = this.players.find((p) => p.role === 'thief');

    return {
      code: this.code,
      phase: this.phase,
      hostId: this.hostId,
      settings: this.settings,
      guardSweepRound: this.getGuardSweepRound(),
      escapeUnlockRound: this.getEscapeUnlockRound(),
      round: this.round,
      turnDirection: this.turnDirection,
      currentPlayerId: current ? current.id : null,
      turnDeadline: this.turnDeadline,
      lastBlackoutAt: this.lastBlackoutAt,
      lockedRooms: Object.entries(this.lockedRooms)
        .filter(([, exp]) => exp >= this.round)
        .map(([rId]) => rId),
      sealInfo: {
        exposed: this.sealExposed || isEnded,
        carried: this.sealCarried,
        room: (this.sealExposed || (viewer && viewer.role === 'thief') || isEnded) ? this.sealRoom : null,
        originalRoom: isEnded ? this.sealOriginalRoom : null
      },
      pendingReaction: this.pendingReaction
        ? {
            cardId: this.pendingReaction.cardInstance.id,
            playerId: this.pendingReaction.playerId,
            expiresAt: this.pendingReaction.expiresAt,
            canCounter: Boolean(
              viewer &&
              this.pendingReaction.eligibleIds.includes(viewer.id) &&
              !this.pendingReaction.passedIds.includes(viewer.id)
            )
          }
        : null,
      voting: this.voting
        ? {
            initiatorId: this.voting.initiatorId,
            isFinalTrial: this.voting.isFinalTrial,
            reason: this.voting.reason,
            expiresAt: this.voting.expiresAt,
            votedIds: Object.keys(this.voting.votes),
            myVote: viewer ? this.voting.votes[viewer.id] || null : null
          }
        : null,
      winner: this.winner,
      publicLogs: this.publicLogs,
      timeline: isEnded ? this.timeline : [],
      lastEmotes: this.lastEmotes,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        connected: p.connected,
        characterId: p.characterId,
        room: p.room,
        handCount: p.hand.length,
        cleared: p.cleared,
        confused: p.confused,
        silencedAccomplice: p.silencedAccomplice,
        revealedRole: isEnded || (canSeeThiefSecret && (p.role === 'thief' || p.role === 'accomplice'))
          ? p.role
          : (p.cleared ? 'guest' : p.silencedAccomplice ? 'accomplice' : null)
      })),
      me: viewer
        ? {
            id: viewer.id,
            role: viewer.role,
            alibi: viewer.alibi,
            objectiveRoom: viewer.objectiveRoom,
            objectiveDone: viewer.objectiveDone,
            hand: viewer.hand,
            movedThisTurn: viewer.movedThisTurn,
            playedThisTurn: viewer.playedThisTurn,
            detectiveCharges: viewer.detectiveCharges,
            reachableRooms: (current && current.id === viewer.id && this.phase === 'playing')
              ? this.getReachableRooms(viewer)
              : [],
            privateLogs: viewer.privateLogs,
            thiefId: canSeeThiefSecret && thief ? thief.id : null
          }
        : null
    };
  }
}
