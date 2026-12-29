const state = {
  catalog: null,
  assets: null,
  ws: null,
  session: {
    roomCode: null,
    playerId: null,
    token: localStorage.getItem('bos_token') || null
  },
  game: null,
  activeLogTab: 'private',
  inspectMode: false,
  soundEnabled: true,
  lastBlackoutShown: 0,
  lastTurnPlayedSound: null,
  replayTimer: null,
  lastReplayKey: null
};

const ROLE_LABELS = {
  thief: { title: 'اللص الرئيسي 🗡️', cls: 'role-thief' },
  accomplice: { title: 'شريك الظل 🎭', cls: 'role-accomplice' },
  detective: { title: 'المحقق السري 🔎', cls: 'role-detective' },
  jester: { title: 'المُضَلِّل 🃏', cls: 'role-jester' },
  guest: { title: 'ضيف نبيل 👑', cls: 'role-guest' }
};

function $(id) {
  return document.getElementById(id);
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(message, isOk = false) {
  const container = $('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${isOk ? 'ok' : ''}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function playTone(freq = 440, duration = 0.12, type = 'sine') {
  if (!state.soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!playTone.ctx) playTone.ctx = new AudioCtx();
    const ctx = playTone.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // تجاهل قيود الصوت قبل تفاعل المستخدم
  }
}

async function fetchCatalogAndAssets() {
  const [catRes, assetsRes] = await Promise.all([
    fetch('/api/catalog'),
    fetch('/api/assets-manifest')
  ]);
  state.catalog = await catRes.json();
  state.assets = await assetsRes.json();
  renderAssetsChecklist();
}

function getChar(charId) {
  return state.catalog.characters.find((c) => c.id === charId) || state.catalog.characters[0];
}

function getRoom(roomId) {
  return state.catalog.rooms.find((r) => r.id === roomId);
}

function getCardDef(cardId) {
  return state.catalog.cards.find((c) => c.id === cardId);
}

function renderAvatarHtml(charId, extraClass = '') {
  const char = getChar(charId);
  const custom = state.assets?.characters?.[charId]?.portrait;
  if (custom) {
    return `<div class="avatar-circle ${extraClass}" style="border-color:${char.color}"><img decoding="async" src="${custom}" alt="${esc(char.name)}" /></div>`;
  }
  return `<div class="avatar-circle ${extraClass}" style="border-color:${char.color}">${char.icon}</div>`;
}

function renderTokenHtml(charId, playerName) {
  const char = getChar(charId);
  const custom = state.assets?.characters?.[charId]?.token || state.assets?.characters?.[charId]?.portrait;
  if (custom) {
    return `<div class="token-dot" title="${esc(playerName)}" style="border-color:${char.color}"><img decoding="async" src="${custom}" alt="${esc(playerName)}" /></div>`;
  }
  return `<div class="token-dot" title="${esc(playerName)}" style="border-color:${char.color}">${char.icon}</div>`;
}

function sendWs(payload) {
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
    showToast('الاتصال بالخادم غير جاهز بعد، حاول بعد لحظة.');
    return false;
  }
  state.ws.send(JSON.stringify(payload));
  return true;
}

function connectWs(roomCode, onOpenAction = null) {
  if (state.ws && state.ws.readyState === WebSocket.OPEN && state.session.roomCode === roomCode) {
    if (onOpenAction) onOpenAction();
    return;
  }
  if (state.ws && state.ws.readyState !== WebSocket.CLOSED) {
    state.ws.close();
  }
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const query = roomCode ? `?room=${encodeURIComponent(roomCode)}` : '';
  const ws = new WebSocket(`${proto}://${location.host}/ws${query}`);
  state.ws = ws;

  ws.addEventListener('open', () => {
    if (onOpenAction) onOpenAction();
  });

  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.type === 'error') {
      showToast(msg.message);
      return;
    }
    if (msg.type === 'session') {
      state.session.roomCode = msg.roomCode;
      state.session.playerId = msg.playerId;
      state.session.token = msg.token;
      localStorage.setItem('bos_token', msg.token);
      localStorage.setItem('bos_room', msg.roomCode);
      history.replaceState(null, '', `?room=${msg.roomCode}`);
      return;
    }
    if (msg.type === 'state') {
      state.game = msg.state;
      renderAll();
    }
  });

  ws.addEventListener('close', () => {
    if (state.session.roomCode && state.session.token) {
      const reconnectCode = state.session.roomCode;
      setTimeout(() => {
        connectWs(reconnectCode, () => {
          sendWs({
            type: 'join_room',
            code: reconnectCode,
            playerName: $('input-name').value.trim() || 'لاعب',
            token: state.session.token
          });
        });
      }, 1500);
    }
  });
}

function switchScreen(screenId) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  $(screenId).classList.add('active');
}

function renderAll() {
  const g = state.game;
  if (!g) {
    switchScreen('screen-landing');
    return;
  }

  if (g.phase === 'lobby') {
    switchScreen('screen-lobby');
    renderLobby(g);
    $('gameover-overlay').classList.add('hidden');
    $('voting-overlay').classList.add('hidden');
    $('reaction-overlay').classList.add('hidden');
    return;
  }

  switchScreen('screen-game');
  renderGame(g);
}

function renderLobby(g) {
  $('lobby-room-code').textContent = g.code;
  $('lobby-player-count').textContent = g.players.length;

  const isHost = g.hostId === state.session.playerId;
  $('host-settings-box').classList.toggle('hidden', !isHost);
  $('guest-wait-box').classList.toggle('hidden', isHost);
  $('btn-add-bot').classList.toggle('hidden', !isHost || g.players.length >= 8);

  if (isHost) {
    $('select-max-rounds').value = String(g.settings.maxRounds);
    $('select-turn-seconds').value = String(g.settings.turnSeconds);
    const startBtn = $('btn-start-game');
    const missing = Math.max(0, 4 - g.players.length);
    startBtn.disabled = missing > 0;
    startBtn.textContent = missing > 0
      ? `⏳ أضف ${missing} لاعبين أو بوتات للبدء`
      : '🕯️ إطفاء الشموع وبدء المأدبة';
  }

  const list = $('lobby-players-list');
  list.innerHTML = g.players
    .map((p) => {
      const char = getChar(p.characterId);
      const isMe = p.id === state.session.playerId;
      const tags = [
        p.id === g.hostId ? 'المضيف' : null,
        p.isBot ? 'بوت' : null,
        isMe ? 'أنت' : null
      ].filter(Boolean).join(' • ');

      return `
        <div class="lobby-player-item">
          <div class="lobby-player-info">
            ${renderAvatarHtml(p.characterId)}
            <div>
              <div><strong>${esc(p.name)}</strong> ${tags ? `<span class="hint-text">(${tags})</span>` : ''}</div>
              <div class="hint-text">${esc(char.name)}</div>
            </div>
          </div>
          ${isHost && !isMe ? `<button class="btn btn-xs btn-ghost" data-remove-player="${p.id}">إزالة</button>` : ''}
        </div>
      `;
    })
    .join('');

  list.querySelectorAll('[data-remove-player]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sendWs({ type: 'remove_player', targetPlayerId: btn.dataset.removePlayer });
    });
  });

  const mePlayer = g.players.find((p) => p.id === state.session.playerId);
  const grid = $('characters-grid');
  grid.innerHTML = state.catalog.characters
    .map((c) => {
      const owner = g.players.find((p) => p.characterId === c.id);
      const selected = mePlayer?.characterId === c.id;
      const taken = owner && owner.id !== state.session.playerId;
      return `
        <div class="char-card ${selected ? 'selected' : ''} ${taken ? 'taken' : ''}" data-char-id="${c.id}">
          <div class="char-head">
            ${renderAvatarHtml(c.id)}
            <div>
              <div><strong>${esc(c.name)}</strong></div>
              <div class="char-title">${esc(c.title)}</div>
            </div>
          </div>
          <div class="char-ability">${esc(c.ability)}</div>
          ${taken ? `<div class="hint-text">اختاره: ${esc(owner.name)}</div>` : ''}
        </div>
      `;
    })
    .join('');

  grid.querySelectorAll('.char-card:not(.taken)').forEach((card) => {
    card.addEventListener('click', () => {
      sendWs({ type: 'select_character', characterId: card.dataset.charId });
    });
  });
}

function renderGame(g) {
  $('game-room-code').textContent = g.code;

  // تأثير انطفاء الشموع
  if (g.lastBlackoutAt && g.lastBlackoutAt > state.lastBlackoutShown) {
    state.lastBlackoutShown = g.lastBlackoutAt;
    const flash = $('blackout-flash');
    flash.classList.remove('hidden');
    playTone(110, 0.45, 'sawtooth');
    setTimeout(() => flash.classList.add('hidden'), 2100);
  }

  // عداد الفجر
  const tracker = $('dawn-tracker');
  let trackerHtml = '';
  for (let r = 1; r <= g.settings.maxRounds; r++) {
    const cls = r < g.round ? 'passed' : r === g.round ? 'current' : '';
    let label = r;
    if (r === g.guardSweepRound) label = '🛡️';
    if (r === g.escapeUnlockRound) label = '🌙';
    if (r === g.settings.maxRounds) label = '🌅';
    trackerHtml += `<div class="dawn-step ${cls}" title="الجولة ${r}">${label}</div>`;
  }
  tracker.innerHTML = trackerHtml;

  // حالة الدور الحالي
  const isMyTurn = g.currentPlayerId === state.session.playerId && g.phase === 'playing';
  const currentPlayer = g.players.find((p) => p.id === g.currentPlayerId);
  const pill = $('turn-status-pill');
  pill.classList.toggle('my-turn', isMyTurn);
  $('turn-label').textContent = isMyTurn
    ? '🔥 دورك الآن!'
    : `دور: ${currentPlayer ? currentPlayer.name : '...'}`;

  if (isMyTurn && state.lastTurnPlayedSound !== `${g.round}_${g.currentPlayerId}`) {
    state.lastTurnPlayedSound = `${g.round}_${g.currentPlayerId}`;
    playTone(587, 0.14, 'triangle');
  }

  // شريط اللاعبين
  const now = Date.now();
  $('players-strip').innerHTML = g.players
    .map((p) => {
      const room = getRoom(p.room);
      const isTurn = p.id === g.currentPlayerId && g.phase === 'playing';
      const isMe = p.id === state.session.playerId;
      const emote = g.lastEmotes?.[p.id];
      const showEmote = emote && now - emote.at < 4500;
      const badges = [
        p.cleared ? '✅ مبرّأ' : null,
        p.silencedAccomplice ? '🎭 شريك مكشوف' : null,
        p.confused ? '🌀 مرتبك' : null,
        !p.connected && !p.isBot ? '📡 منقطع' : null
      ].filter(Boolean).join(' • ');

      return `
        <div class="player-chip ${isTurn ? 'active-turn' : ''} ${isMe ? 'is-me' : ''}">
          ${showEmote ? `<div class="emote-bubble">${esc(emote.text)}</div>` : ''}
          ${renderAvatarHtml(p.characterId)}
          <div class="chip-meta">
            <span class="chip-name">${esc(p.name)} ${p.isBot ? '🤖' : ''}</span>
            <span class="chip-sub">${room.icon} ${esc(room.name)} • ${p.handCount} أوراق</span>
            ${badges ? `<span class="chip-sub">${badges}</span>` : ''}
          </div>
        </div>
      `;
    })
    .join('');

  // حالة الختم
  const sealPill = $('seal-status-pill');
  if (g.sealInfo.carried) {
    sealPill.textContent = g.round >= g.escapeUnlockRound
      ? '👑 الختم محمول! بوابة الشرفة مفتوحة!'
      : '👑 الختم مفقود — اللص يحمله الآن!';
  } else if (g.sealInfo.room) {
    sealPill.textContent = `👑 الختم في: ${getRoom(g.sealInfo.room).name}`;
  } else {
    sealPill.textContent = '👑 الختم: مخفي في إحدى غرف القصر';
  }

  renderBoard(g, isMyTurn);
  renderRolePanel(g);
  renderLogs(g);
  renderHand(g, isMyTurn);
  renderOverlays(g);
}

function renderBoard(g, isMyTurn) {
  // لوح مخصص إن وجد
  const boardImg = $('custom-board-img');
  if (state.assets?.board) {
    boardImg.src = state.assets.board;
    boardImg.classList.remove('hidden');
  } else {
    boardImg.classList.add('hidden');
  }

  // رسم خطوط الاتصال SVG
  const svg = $('board-connections');
  const drawn = new Set();
  let linesHtml = '';
  for (const r of state.catalog.rooms) {
    for (const nId of r.neighbors) {
      const key = [r.id, nId].sort().join('--');
      if (drawn.has(key)) continue;
      drawn.add(key);
      const n = getRoom(nId);
      linesHtml += `<line x1="${r.x}" y1="${r.y}" x2="${n.x}" y2="${n.y}" stroke="#1a1612" stroke-width="0.75" stroke-dasharray="1.8,1.1" stroke-opacity="0.75" />`;
    }
  }
  svg.innerHTML = linesHtml;

  const me = g.me;
  const myPlayer = g.players.find((p) => p.id === state.session.playerId);
  const canFreeMove = isMyTurn && me && !me.movedThisTurn && !state.inspectMode;
  const reachable = canFreeMove ? new Set(me.reachableRooms) : new Set();

  $('board-hint').textContent = state.inspectMode
    ? '🔎 وضع التحقيق الصامت: انقر على أي غرفة لفحصها سراً'
    : canFreeMove
      ? '✨ دورك: انقر على غرفة مضاءة بالذهبي للتحرك خطوة مجانية، أو العب ورقة'
      : isMyTurn
        ? '🃏 يمكنك لعب ورقة من يدك أو الضغط على "إنهاء الدور"'
        : 'راقب تحركات الضيوف واقرأ الأدلة...';

  const layer = $('board-rooms-layer');
  layer.innerHTML = state.catalog.rooms
    .map((r) => {
      const isLocked = g.lockedRooms.includes(r.id);
      const isReachable = reachable.has(r.id);
      const isMyRoom = myPlayer?.room === r.id;
      const hasSealHere = !g.sealInfo.carried && g.sealInfo.room === r.id;
      const escapeReady = r.isEscape && g.round >= g.escapeUnlockRound;
      const occupants = g.players.filter((p) => p.room === r.id);

      const classes = [
        'room-node',
        isReachable ? 'reachable' : '',
        state.inspectMode ? 'inspectable' : '',
        isLocked ? 'locked' : '',
        isMyRoom ? 'my-room' : ''
      ].filter(Boolean).join(' ');

      return `
        <div class="${classes}" style="left:${r.x}%; top:${r.y}%;" data-room-id="${r.id}">
          <div class="room-title">${r.icon} ${esc(r.name)}</div>
          <div class="room-badges">
            ${isLocked ? '<span>🔒 مغلقة</span>' : ''}
            ${hasSealHere ? '<span>👑 الختم</span>' : ''}
            ${escapeReady ? '<span>🌙 هروب مفتوح</span>' : ''}
            ${me?.objectiveRoom === r.id && !me.objectiveDone ? '<span>⭐ هدفك</span>' : ''}
          </div>
          <div class="room-tokens">
            ${occupants.map((p) => renderTokenHtml(p.characterId, p.name)).join('')}
          </div>
        </div>
      `;
    })
    .join('');

  layer.querySelectorAll('.room-node').forEach((node) => {
    node.addEventListener('click', () => {
      const roomId = node.dataset.roomId;
      if (state.inspectMode) {
        state.inspectMode = false;
        sendWs({ type: 'detective_inspect', roomId });
        return;
      }
      if (reachable.has(roomId)) {
        sendWs({ type: 'free_move', roomId });
      }
    });
  });
}

function renderRolePanel(g) {
  const me = g.me;
  if (!me) return;
  const info = ROLE_LABELS[me.role] || ROLE_LABELS.guest;
  const char = getChar(g.players.find((p) => p.id === me.id)?.characterId);

  let missionText = '';
  if (me.role === 'thief') {
    missionText = g.sealInfo.carried
      ? `تحمل الختم الآن! اهرب عبر <strong>الشرفة السرية</strong> بدءاً من الجولة ${g.escapeUnlockRound} أو انجُ حتى الفجر.`
      : `الختم في <strong>${getRoom(g.sealInfo.room)?.name || 'القصر'}</strong>. التقطه قبل الجولة ${g.guardSweepRound}!`;
  } else if (me.role === 'accomplice') {
    const thief = g.players.find((p) => p.id === me.thiefId);
    missionText = `اللص الرئيسي هو <strong>${esc(thief?.name || '')}</strong>. ساعده على تضليل النبلاء!`;
  } else if (me.role === 'detective') {
    missionText = `استخدم قدرتك السرية وأوراق الأدلة لفضح اللص الرئيسي والتصويت ضدّه.`;
  } else if (me.role === 'jester') {
    missionText = `أنت <strong>المُضَلِّل</strong>! تصرّف بريبة لتجعلهم يصوّتون ضدك خطأً — إذا أُدنت تفوز وحدك فوراً!`;
  } else {
    missionText = me.objectiveDone
      ? `تمت مهمتك الجانبية! ساعد الغرفة في كشف اللص.`
      : `سرك: ${esc(me.alibi)} — زر <strong>${getRoom(me.objectiveRoom)?.name}</strong> لسحب ورقة إضافية.`;
  }

  const jesterImg = me.role === 'jester' ? state.assets?.ui?.jesterBadge : null;
  $('my-role-card').innerHTML = `
    <div class="role-panel-head">
      <span class="role-badge ${info.cls}">${info.title}</span>
      ${jesterImg ? `<img class="role-emblem-img" src="${jesterImg}" alt="المضلل" decoding="async" />` : ''}
    </div>
    <p class="role-desc">${missionText}</p>
    <p class="role-desc role-ability-line">
      ${char.icon} <strong>${esc(char.name)}:</strong> ${esc(char.ability)}
    </p>
  `;
}

function renderLogs(g) {
  const feed = $('log-feed');
  const items = state.activeLogTab === 'private'
    ? (g.me?.privateLogs || []).slice().reverse().map((l) => ({ ...l, type: 'private' }))
    : (g.publicLogs || []).slice().reverse();

  feed.innerHTML = items.length === 0
    ? '<div class="hint-text">لا توجد سجلات بعد...</div>'
    : items
        .map((l) => `<div class="log-entry ${l.type}"><strong>[ج${l.round}]</strong> ${esc(l.text)}</div>`)
        .join('');
}

function renderHand(g, isMyTurn) {
  const me = g.me;
  if (!me) return;

  $('hand-count').textContent = me.hand.length;
  $('turn-action-flags').textContent = isMyTurn
    ? `الحركة: ${me.movedThisTurn ? 'تمت ✓' : 'متاحة'} • الورقة: ${me.playedThisTurn ? 'لُعبت ✓' : 'متاحة'}`
    : '';

  $('btn-end-turn').disabled = !isMyTurn;

  const detBtn = $('btn-detective-inspect');
  const showDet = me.role === 'detective';
  detBtn.classList.toggle('hidden', !showDet);
  if (showDet) {
    $('detective-charges').textContent = me.detectiveCharges;
    detBtn.disabled = !isMyTurn || me.detectiveCharges <= 0;
    detBtn.textContent = state.inspectMode
      ? 'إلغاء التحقيق'
      : `🔎 تحقيق صامت (${me.detectiveCharges})`;
  }

  const handEl = $('player-hand');
  const myPlayer = g.players.find((p) => p.id === me.id);

  handEl.innerHTML = me.hand
    .map((card) => {
      const def = getCardDef(card.id);
      const isReactionOnly = def.targetType === 'reaction';
      const silencedBlock = myPlayer?.silencedAccomplice && def.category === 'purple';
      const playable = isMyTurn && !me.playedThisTurn && !isReactionOnly && !silencedBlock;

      const frameImg = state.assets?.frames?.[def.category];
      const artImg = state.assets?.cardArt?.[def.id];

      return `
        <div class="game-card cat-${def.category} ${playable ? '' : 'disabled'}" data-uid="${card.uid}" data-card-id="${def.id}">
          ${frameImg ? `<img class="card-frame-img" src="${frameImg}" alt="" />` : ''}
          <div class="card-art-box">
            ${artImg ? `<img loading="lazy" decoding="async" src="${artImg}" alt="${esc(def.name)}" />` : def.icon}
          </div>
          <div class="card-name">${esc(def.name)}</div>
          <div class="card-desc">${esc(def.description)}</div>
        </div>
      `;
    })
    .join('');

  handEl.querySelectorAll('.game-card:not(.disabled)').forEach((el) => {
    el.addEventListener('click', () => {
      handleCardClick(el.dataset.uid, el.dataset.cardId);
    });
  });
}

function handleCardClick(cardUid, cardId) {
  const def = getCardDef(cardId);
  const g = state.game;
  if (!def || !g) return;

  if (def.targetType === 'none') {
    sendWs({ type: 'play_card', cardUid });
    return;
  }

  const modal = $('target-modal');
  $('target-modal-title').textContent = `${def.icon} ${def.name}`;
  $('target-modal-desc').textContent = def.description;
  const list = $('target-modal-list');

  if (def.targetType === 'room') {
    list.innerHTML = state.catalog.rooms
      .map((r) => `<button class="target-btn" data-room="${r.id}"><span>${r.icon} ${esc(r.name)}</span><span>اختيار ←</span></button>`)
      .join('');
    list.querySelectorAll('[data-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        modal.classList.add('hidden');
        sendWs({ type: 'play_card', cardUid, targetRoomId: btn.dataset.room });
      });
    });
  } else {
    const me = g.players.find((p) => p.id === state.session.playerId);
    const myRoom = getRoom(me.room);
    const candidates = g.players.filter((p) => {
      if (p.id === me.id) return false;
      if (def.targetType === 'nearby_player') {
        return p.room === me.room || myRoom.neighbors.includes(p.room);
      }
      return true;
    });

    if (candidates.length === 0) {
      showToast('لا يوجد لاعبون قريبون منك لتطبيق هذه الورقة.');
      return;
    }

    list.innerHTML = candidates
      .map((p) => {
        const room = getRoom(p.room);
        return `<button class="target-btn" data-player="${p.id}"><span>${esc(p.name)} (${room.icon} ${esc(room.name)})</span><span>اختيار ←</span></button>`;
      })
      .join('');
    list.querySelectorAll('[data-player]').forEach((btn) => {
      btn.addEventListener('click', () => {
        modal.classList.add('hidden');
        sendWs({ type: 'play_card', cardUid, targetPlayerId: btn.dataset.player });
      });
    });
  }

  modal.classList.remove('hidden');
}

function renderOverlays(g) {
  // رد الفعل السريع
  const rOverlay = $('reaction-overlay');
  if (g.phase === 'reaction' && g.pendingReaction?.canCounter) {
    const actor = g.players.find((p) => p.id === g.pendingReaction.playerId);
    const card = getCardDef(g.pendingReaction.cardId);
    $('reaction-text').textContent = `لعب ${actor?.name || 'لاعب'} ورقة "${card?.name || ''}". هل تريد إلغاءها بورقة "إشاعة كاذبة"؟`;
    rOverlay.classList.remove('hidden');
  } else {
    rOverlay.classList.add('hidden');
  }

  // التصويت
  const vOverlay = $('voting-overlay');
  if (g.phase === 'voting' && g.voting) {
    const me = g.players.find((p) => p.id === state.session.playerId);
    $('voting-reason').textContent = g.voting.reason;
    const opts = $('voting-options');
    const alreadyVoted = Boolean(g.voting.myVote);
    const silenced = me?.silencedAccomplice;

    if (silenced) {
      opts.innerHTML = '<p class="hint-text">أنت شريك ظل مكشوف ولا يحق لك التصويت.</p>';
    } else if (alreadyVoted) {
      opts.innerHTML = `<p class="hint-text">تم تسجيل صوتك! بانتظار بقية الضيوف (${g.voting.votedIds.length}/${g.players.filter((p) => !p.silencedAccomplice).length})...</p>`;
    } else {
      const playerBtns = g.players
        .filter((p) => !p.cleared && !p.silencedAccomplice)
        .map((p) => {
          const char = getChar(p.characterId);
          return `<button class="target-btn" data-vote="${p.id}"><span>${char.icon} ${esc(p.name)}</span><span>اتهام ⚖️</span></button>`;
        })
        .join('');
      opts.innerHTML = `${playerBtns}<button class="target-btn" data-vote="skip"><span>امتناع عن التصويت</span><span>تخطي</span></button>`;
      opts.querySelectorAll('[data-vote]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sendWs({ type: 'cast_vote', suspectId: btn.dataset.vote });
        });
      });
    }
    vOverlay.classList.remove('hidden');
  } else {
    vOverlay.classList.add('hidden');
  }

  // نهاية اللعبة
  const endOverlay = $('gameover-overlay');
  if (g.phase === 'ended' && g.winner) {
    const team = g.winner.team;
    const jesterWinImg = team === 'jester' ? state.assets?.ui?.jesterBadge : null;
    if (jesterWinImg) {
      $('gameover-badge').innerHTML = `<img class="gameover-badge-img" src="${jesterWinImg}" alt="فوز المضلل" />`;
    } else {
      $('gameover-badge').textContent = team === 'guests' ? '👑⚖️' : team === 'jester' ? '🎭🃏' : '🌑🗡️';
    }
    const replayBanner = $('replay-banner-img');
    if (state.assets?.ui?.replayBanner) {
      replayBanner.src = state.assets.ui.replayBanner;
      replayBanner.classList.remove('hidden');
    } else {
      replayBanner.classList.add('hidden');
    }
    $('gameover-title').textContent = team === 'guests'
      ? 'انتصر الضيوف والمحقق!'
      : team === 'jester'
        ? 'انتصر المُضَلِّل وحده!'
        : 'انتصر اللص وفريق الظلال!';
    $('gameover-reason').textContent = g.winner.reason;

    const origRoom = g.sealInfo.originalRoom ? getRoom(g.sealInfo.originalRoom)?.name : 'غير معروف';
    $('gameover-reveal').innerHTML = `
      <div class="reveal-row"><span>مكان الختم الأصلي:</span><strong>${esc(origRoom)}</strong></div>
      ${g.players.map((p) => {
        const r = ROLE_LABELS[p.revealedRole] || ROLE_LABELS.guest;
        return `<div class="reveal-row"><span>${esc(p.name)}</span><strong>${r.title}</strong></div>`;
      }).join('')}
    `;

    const replayKey = `${g.code}_${g.round}_${g.timeline?.length || 0}`;
    if (state.lastReplayKey !== replayKey) {
      state.lastReplayKey = replayKey;
      startMysteryReplay(g);
    }

    const isHost = g.hostId === state.session.playerId;
    $('btn-back-lobby').classList.toggle('hidden', !isHost);
    $('gameover-wait-host').classList.toggle('hidden', isHost);
    endOverlay.classList.remove('hidden');
  } else {
    if (state.replayTimer) {
      clearInterval(state.replayTimer);
      state.replayTimer = null;
    }
    state.lastReplayKey = null;
    endOverlay.classList.add('hidden');
  }
}

function startMysteryReplay(g) {
  if (state.replayTimer) {
    clearInterval(state.replayTimer);
    state.replayTimer = null;
  }
  const events = g.timeline || [];
  const roomsEl = $('replay-rooms');
  const tokensEl = $('replay-tokens');
  const svgEl = $('replay-svg');
  const captionEl = $('replay-caption');

  roomsEl.innerHTML = state.catalog.rooms
    .map((r) => `<div class="replay-room-label" style="left:${r.x}%; top:${r.y}%">${r.icon} ${esc(r.name)}</div>`)
    .join('');

  const positions = Object.fromEntries(g.players.map((p) => [p.id, 'grand_hall']));
  const thief = g.players.find((p) => p.revealedRole === 'thief');
  const thiefTrail = [{ x: getRoom('grand_hall').x, y: getRoom('grand_hall').y }];

  tokensEl.innerHTML = g.players
    .map((p) => {
      const char = getChar(p.characterId);
      const custom = state.assets?.characters?.[p.characterId]?.portrait;
      const isThief = thief && p.id === thief.id;
      return `<div id="rep-tok-${p.id}" class="replay-token ${isThief ? 'is-thief' : ''}" style="left:50%; top:52%" title="${esc(p.name)}">${custom ? `<img src="${custom}" alt="${esc(p.name)}" />` : char.icon}</div>`;
    })
    .join('');

  svgEl.innerHTML = '';
  if (events.length === 0) {
    captionEl.textContent = g.winner?.reason || 'انتهت المأدبة.';
    return;
  }

  let idx = 0;
  const stepMs = Math.max(240, Math.min(650, Math.floor(5500 / events.length)));

  const renderStep = () => {
    if (idx >= events.length) {
      clearInterval(state.replayTimer);
      state.replayTimer = null;
      return;
    }
    const ev = events[idx++];
    if (ev.playerId && ev.roomId && getRoom(ev.roomId)) {
      positions[ev.playerId] = ev.roomId;
      const r = getRoom(ev.roomId);
      const sameRoom = Object.entries(positions).filter(([, rId]) => rId === ev.roomId);
      sameRoom.forEach(([pid], slot) => {
        const tok = $(`rep-tok-${pid}`);
        if (tok) {
          const offset = (slot - (sameRoom.length - 1) / 2) * 4.5;
          tok.style.left = `${Math.min(92, Math.max(8, r.x + offset))}%`;
          tok.style.top = `${Math.min(90, Math.max(10, r.y + 8))}%`;
        }
      });

      if (ev.isThief) {
        thiefTrail.push({ x: r.x, y: r.y });
        if (thiefTrail.length > 1) {
          const pts = thiefTrail.map((pt) => `${pt.x},${pt.y}`).join(' ');
          svgEl.innerHTML = `<polyline points="${pts}" fill="none" stroke="#c84632" stroke-width="1.4" stroke-dasharray="2.2,1.3" />`;
        }
      }
    }
    captionEl.textContent = `[ج${ev.round}] ${ev.text}`;
  };

  renderStep();
  state.replayTimer = setInterval(renderStep, stepMs);
}

function renderAssetsChecklist() {
  if (!state.assets || !state.catalog) return;
  const items = [
    { label: 'لوح القصر', path: 'assets/board/palace-map.webp', loaded: Boolean(state.assets.board) },
    { label: 'ظهر البطاقة', path: 'assets/cards/card-back.webp', loaded: Boolean(state.assets.cardBack) },
    ...['blue', 'gold', 'purple', 'red'].map((cat) => ({
      label: `إطار الفئة (${cat})`,
      path: `assets/cards/frames/${cat}.png`,
      loaded: Boolean(state.assets.frames[cat])
    })),
    ...state.catalog.characters.map((c) => ({
      label: `شخصية: ${c.name}`,
      path: `assets/characters/${c.id}_portrait.webp`,
      loaded: Boolean(state.assets.characters[c.id]?.portrait)
    })),
    ...state.catalog.cards.map((card) => ({
      label: `رسمة ورقة: ${card.name}`,
      path: `assets/cards/art/${card.id}.webp`,
      loaded: Boolean(state.assets.cardArt[card.id])
    }))
  ];

  $('assets-checklist').innerHTML = items
    .map((it) => `
      <div class="asset-item">
        <div>${it.loaded ? '✅ مُحمّل بنجاح' : '⬜ يستخدم التصميم المؤقت'} — <strong>${esc(it.label)}</strong></div>
        <code>public/${it.path}</code>
      </div>
    `)
    .join('');
}

function startUiTimers() {
  setInterval(() => {
    const g = state.game;
    if (!g) return;
    const now = Date.now();

    if (g.phase === 'playing' && g.turnDeadline) {
      const sec = Math.max(0, Math.ceil((g.turnDeadline - now) / 1000));
      $('turn-timer').textContent = `${sec}ث`;
    }
    if (g.phase === 'reaction' && g.pendingReaction) {
      const pct = Math.max(0, Math.min(100, ((g.pendingReaction.expiresAt - now) / 5000) * 100));
      $('reaction-timer-fill').style.width = `${pct}%`;
    }
    if (g.phase === 'voting' && g.voting) {
      const sec = Math.max(0, Math.ceil((g.voting.expiresAt - now) / 1000));
      $('voting-timer').textContent = String(sec);
    }
  }, 200);
}

function setupEventListeners() {
  const savedName = localStorage.getItem('bos_name');
  if (savedName) $('input-name').value = savedName;

  const urlParams = new URLSearchParams(location.search);
  const roomFromUrl = urlParams.get('room');
  if (roomFromUrl) {
    $('input-room-code').value = roomFromUrl.toUpperCase();
  }

  $('btn-create-room').addEventListener('click', async () => {
    const name = $('input-name').value.trim();
    if (!name) return showToast('اكتب اسمك أولاً!');
    localStorage.setItem('bos_name', name);
    try {
      const res = await fetch('/api/rooms', { method: 'POST' });
      const { roomCode } = await res.json();
      connectWs(roomCode, () => sendWs({ type: 'create_room', code: roomCode, playerName: name, token: state.session.token }));
    } catch {
      showToast('تعذر إنشاء الغرفة، حاول مجدداً.');
    }
  });

  $('btn-join-room').addEventListener('click', () => {
    const name = $('input-name').value.trim();
    const code = $('input-room-code').value.trim().toUpperCase();
    if (!name) return showToast('اكتب اسمك أولاً!');
    if (!code) return showToast('أدخل كود الغرفة!');
    localStorage.setItem('bos_name', name);
    connectWs(code, () => sendWs({ type: 'join_room', code, playerName: name, token: state.session.token }));
  });

  $('btn-copy-invite').addEventListener('click', async () => {
    const url = `${location.origin}?room=${state.session.roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('تم نسخ رابط الدعوة لأصدقائك!', true);
    } catch {
      showToast(`شارك هذا الكود: ${state.session.roomCode}`, true);
    }
  });

  $('btn-add-bot').addEventListener('click', () => sendWs({ type: 'add_bot' }));
  $('select-max-rounds').addEventListener('change', () => {
    sendWs({
      type: 'update_settings',
      settings: {
        maxRounds: Number($('select-max-rounds').value),
        turnSeconds: Number($('select-turn-seconds').value)
      }
    });
  });
  $('select-turn-seconds').addEventListener('change', () => {
    sendWs({
      type: 'update_settings',
      settings: {
        maxRounds: Number($('select-max-rounds').value),
        turnSeconds: Number($('select-turn-seconds').value)
      }
    });
  });

  $('btn-start-game').addEventListener('click', () => sendWs({ type: 'start_game' }));
  $('btn-end-turn').addEventListener('click', () => {
    state.inspectMode = false;
    sendWs({ type: 'end_turn' });
  });

  $('btn-detective-inspect').addEventListener('click', () => {
    state.inspectMode = !state.inspectMode;
    renderAll();
  });

  $('btn-counter-yes').addEventListener('click', () => sendWs({ type: 'respond_reaction', counter: true }));
  $('btn-counter-no').addEventListener('click', () => sendWs({ type: 'respond_reaction', counter: false }));
  $('btn-cancel-target').addEventListener('click', () => $('target-modal').classList.add('hidden'));
  $('btn-back-lobby').addEventListener('click', () => sendWs({ type: 'reset_to_lobby' }));
  $('btn-replay-again').addEventListener('click', () => {
    if (state.game && state.game.phase === 'ended') startMysteryReplay(state.game);
  });

  $('tab-private').addEventListener('click', () => {
    state.activeLogTab = 'private';
    $('tab-private').classList.add('active');
    $('tab-public').classList.remove('active');
    if (state.game) renderLogs(state.game);
  });
  $('tab-public').addEventListener('click', () => {
    state.activeLogTab = 'public';
    $('tab-public').classList.add('active');
    $('tab-private').classList.remove('active');
    if (state.game) renderLogs(state.game);
  });

  $('btn-sound-toggle').addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    $('btn-sound-toggle').textContent = state.soundEnabled ? '🔊' : '🔇';
  });

  document.querySelectorAll('[data-open-modal]').forEach((btn) => {
    btn.addEventListener('click', () => $(btn.dataset.openModal).classList.remove('hidden'));
  });
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => $(btn.dataset.closeModal).classList.add('hidden'));
  });

  $('btn-refresh-assets').addEventListener('click', async () => {
    const res = await fetch('/api/assets-manifest');
    state.assets = await res.json();
    renderAssetsChecklist();
    if (state.game) renderAll();
    showToast('تم فحص وتحديث التصاميم!', true);
  });

  // تعبيرات سريعة
  $('emotes-bar').innerHTML = state.catalog.emotes
    .map((e) => `<button class="emote-btn" data-emote="${e.id}">${esc(e.text)}</button>`)
    .join('');
  $('emotes-bar').querySelectorAll('[data-emote]').forEach((btn) => {
    btn.addEventListener('click', () => sendWs({ type: 'send_emote', emoteId: btn.dataset.emote }));
  });
}

async function init() {
  await fetchCatalogAndAssets();
  setupEventListeners();
  startUiTimers();

  // محاولة استعادة الجلسة تلقائياً إذا كان الكود في الرابط ومطابقاً للجلسة المحفوظة
  const urlRoom = new URLSearchParams(location.search).get('room');
  const savedRoom = localStorage.getItem('bos_room');
  if (urlRoom && savedRoom === urlRoom.toUpperCase() && state.session.token) {
    connectWs(savedRoom, () => {
      sendWs({
        type: 'join_room',
        code: savedRoom,
        playerName: localStorage.getItem('bos_name') || 'لاعب',
        token: state.session.token
      });
    });
  }
}

init();
