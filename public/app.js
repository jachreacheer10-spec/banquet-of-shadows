const state = {
  catalog: null,
  assets: null,
  images: {},
  ws: null,
  session: {
    roomCode: null,
    playerId: null,
    token: localStorage.getItem('bos_token') || null
  },
  game: null,
  renderPos: {},
  keys: {},
  joyVec: { vx: 0, vy: 0 },
  lastSentVec: { vx: 0, vy: 0 },
  lastMoveSentAt: 0,
  activeTaskModal: null,
  gearInterval: null,
  soundEnabled: true,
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

function $(id) { return document.getElementById(id); }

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
  setTimeout(() => el.remove(), 3200);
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
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch { /* ignore */ }
}

function loadImageCached(url) {
  if (!url) return null;
  if (state.images[url]) return state.images[url];
  const img = new Image();
  img.src = url;
  state.images[url] = img;
  return img;
}

async function fetchCatalogAndAssets() {
  const [catRes, assetsRes] = await Promise.all([
    fetch('/api/catalog'),
    fetch('/api/assets-manifest')
  ]);
  state.catalog = await catRes.json();
  state.assets = await assetsRes.json();

  if (state.assets?.board) loadImageCached(state.assets.board);
  for (const fig of state.catalog.figurines) {
    const url = state.assets?.figurines?.[fig.id];
    if (url) loadImageCached(url);
  }
  renderAssetsChecklist();
}

function getFigurine(figId) {
  return state.catalog.figurines.find((f) => f.id === figId) || state.catalog.figurines[0];
}

function figurineSvg(figId) {
  const f = getFigurine(figId);
  const c = f.color;
  const ink = '#1a1612';
  switch (figId) {
    case 'tophat':
      return `<svg viewBox="0 0 64 64"><ellipse cx="32" cy="48" rx="22" ry="6" fill="${c}" stroke="${ink}" stroke-width="3"/><rect x="18" y="16" width="28" height="30" rx="3" fill="${ink}"/><rect x="18" y="38" width="28" height="6" fill="${c}"/><path d="M18 52 Q26 47 32 52 Q38 47 46 52" fill="none" stroke="#fffdf5" stroke-width="3" stroke-linecap="round"/></svg>`;
    case 'scottie':
      return `<svg viewBox="0 0 64 64"><path d="M16 44 L16 28 L24 22 L28 14 L34 20 L46 22 L50 30 L42 36 L44 48 L36 48 L36 40 L24 40 L24 48 L16 48 Z" fill="${c}" stroke="${ink}" stroke-width="3"/><circle cx="38" cy="25" r="2.2" fill="#fffdf5"/><rect x="26" y="11" width="12" height="5" rx="2" fill="#e9b949" stroke="${ink}" stroke-width="2"/></svg>`;
    case 'roadster':
      return `<svg viewBox="0 0 64 64"><path d="M10 38 L16 24 L42 24 L54 34 L54 44 L10 44 Z" fill="${c}" stroke="${ink}" stroke-width="3"/><rect x="22" y="26" width="14" height="8" fill="#f3ebd4" stroke="${ink}" stroke-width="2"/><circle cx="20" cy="46" r="7" fill="#1a1612" stroke="#f0c659" stroke-width="2.5"/><circle cx="44" cy="46" r="7" fill="#1a1612" stroke="#f0c659" stroke-width="2.5"/></svg>`;
    case 'pocketwatch':
      return `<svg viewBox="0 0 64 64"><rect x="27" y="6" width="10" height="7" rx="2" fill="${c}" stroke="${ink}" stroke-width="2.5"/><circle cx="32" cy="34" r="20" fill="${c}" stroke="${ink}" stroke-width="3"/><circle cx="32" cy="34" r="14" fill="#fffdf5" stroke="${ink}" stroke-width="2"/><line x1="32" y1="34" x2="32" y2="23" stroke="${ink}" stroke-width="3" stroke-linecap="round"/><line x1="32" y1="34" x2="41" y2="37" stroke="#c84632" stroke-width="2.5" stroke-linecap="round"/></svg>`;
    case 'battleship':
      return `<svg viewBox="0 0 64 64"><path d="M8 38 L56 38 L48 50 L16 50 Z" fill="${c}" stroke="${ink}" stroke-width="3"/><rect x="20" y="26" width="22" height="12" fill="#f3ebd4" stroke="${ink}" stroke-width="2.5"/><rect x="26" y="16" width="8" height="10" fill="#c84632" stroke="${ink}" stroke-width="2.5"/></svg>`;
    case 'thimble':
      return `<svg viewBox="0 0 64 64"><path d="M18 48 L22 18 Q32 10 42 18 L46 48 Z" fill="${c}" stroke="${ink}" stroke-width="3"/><path d="M24 26 H40 M23 34 H41" stroke="#e9b949" stroke-width="2.5"/><circle cx="28" cy="22" r="2" fill="#fffdf5"/><circle cx="36" cy="22" r="2" fill="#fffdf5"/></svg>`;
    case 'candelabra':
      return `<svg viewBox="0 0 64 64"><path d="M32 18 V50 M22 50 H42 M18 28 Q18 38 32 38 Q46 38 46 28" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/><circle cx="18" cy="22" r="4" fill="#f0c659" stroke="${ink}" stroke-width="2"/><circle cx="32" cy="14" r="4.5" fill="#c84632" stroke="${ink}" stroke-width="2"/><circle cx="46" cy="22" r="4" fill="#f0c659" stroke="${ink}" stroke-width="2"/></svg>`;
    case 'vault':
    default:
      return `<svg viewBox="0 0 64 64"><rect x="14" y="14" width="36" height="36" rx="4" fill="${c}" stroke="${ink}" stroke-width="3"/><rect x="20" y="20" width="24" height="24" rx="2" fill="#e8dcc0" stroke="${ink}" stroke-width="2"/><circle cx="32" cy="32" r="7" fill="#e9b949" stroke="${ink}" stroke-width="2.5"/><circle cx="32" cy="32" r="2" fill="${ink}"/></svg>`;
  }
}

function renderFigurineBadgeHtml(figId) {
  const fig = getFigurine(figId);
  const custom = state.assets?.figurines?.[figId];
  return `<div class="fig-badge" style="background:${fig.color}22">${custom ? `<img src="${custom}" alt="${esc(fig.name)}" />` : figurineSvg(figId)}</div>`;
}

function sendWs(payload) {
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN) return false;
  state.ws.send(JSON.stringify(payload));
  return true;
}

function connectWs(roomCode, onOpenAction = null) {
  if (state.ws && state.ws.readyState === WebSocket.OPEN && state.session.roomCode === roomCode) {
    if (onOpenAction) onOpenAction();
    return;
  }
  if (state.ws && state.ws.readyState !== WebSocket.CLOSED) state.ws.close();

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
      syncRenderPositions(msg.state);
      renderUI();
    }
  });

  ws.addEventListener('close', () => {
    if (state.session.roomCode && state.session.token) {
      const code = state.session.roomCode;
      setTimeout(() => {
        connectWs(code, () => {
          sendWs({
            type: 'join_room',
            code,
            playerName: $('input-name').value.trim() || 'لاعب',
            token: state.session.token
          });
        });
      }, 1500);
    }
  });
}

function syncRenderPositions(g) {
  for (const p of g.players) {
    if (!state.renderPos[p.id]) {
      state.renderPos[p.id] = { x: p.x, y: p.y, walkPhase: 0 };
    }
  }
}

function switchScreen(screenId) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  $(screenId).classList.add('active');
}

function renderUI() {
  const g = state.game;
  if (!g) {
    switchScreen('screen-landing');
    return;
  }
  if (g.phase === 'lobby') {
    switchScreen('screen-lobby');
    renderLobby(g);
    $('meeting-overlay').classList.add('hidden');
    $('gameover-overlay').classList.add('hidden');
    $('task-modal').classList.add('hidden');
    $('sabotage-modal').classList.add('hidden');
    return;
  }

  switchScreen('screen-game');
  renderGameHUD(g);
  renderOverlays(g);
}

function renderLobby(g) {
  $('lobby-room-code').textContent = g.code;
  $('lobby-player-count').textContent = g.players.length;

  const isHost = g.hostId === state.session.playerId;
  $('host-settings-box').classList.toggle('hidden', !isHost);
  $('guest-wait-box').classList.toggle('hidden', isHost);
  $('btn-add-bot').classList.toggle('hidden', !isHost || g.players.length >= 8);

  if (isHost) {
    $('select-meeting-sec').value = String(g.settings.meetingSeconds);
    $('select-kill-cd').value = String(g.settings.killCooldown);
    $('select-tasks-count').value = String(g.settings.tasksPerPlayer);
    const startBtn = $('btn-start-game');
    const missing = Math.max(0, 4 - g.players.length);
    startBtn.disabled = missing > 0;
    startBtn.textContent = missing > 0
      ? `⏳ أضف ${missing} لاعبين أو بوتات للبدء`
      : '🕯️ إطفاء الشموع وبدء المطاردة';
  }

  const list = $('lobby-players-list');
  list.innerHTML = g.players
    .map((p) => {
      const fig = getFigurine(p.figurineId);
      const isMe = p.id === state.session.playerId;
      const tags = [p.id === g.hostId ? 'المضيف' : null, p.isBot ? 'بوت' : null, isMe ? 'أنت' : null]
        .filter(Boolean).join(' • ');
      return `
        <div class="lobby-player-item">
          <div class="lobby-player-info">
            ${renderFigurineBadgeHtml(p.figurineId)}
            <div>
              <div><strong>${esc(p.name)}</strong> ${tags ? `<span class="hint-text">(${tags})</span>` : ''}</div>
              <div class="hint-text">${esc(fig.name)}</div>
            </div>
          </div>
          ${isHost && !isMe ? `<button class="btn btn-xs btn-ghost" data-remove-player="${p.id}">إزالة</button>` : ''}
        </div>
      `;
    }).join('');

  list.querySelectorAll('[data-remove-player]').forEach((btn) => {
    btn.addEventListener('click', () => sendWs({ type: 'remove_player', targetPlayerId: btn.dataset.removePlayer }));
  });

  const mePlayer = g.players.find((p) => p.id === state.session.playerId);
  const grid = $('figurines-grid');
  grid.innerHTML = state.catalog.figurines
    .map((f) => {
      const owner = g.players.find((p) => p.figurineId === f.id);
      const selected = mePlayer?.figurineId === f.id;
      const taken = owner && owner.id !== state.session.playerId;
      return `
        <div class="char-card ${selected ? 'selected' : ''} ${taken ? 'taken' : ''}" data-fig-id="${f.id}">
          <div class="char-head">
            ${renderFigurineBadgeHtml(f.id)}
            <div>
              <div><strong>${esc(f.name)}</strong></div>
              <div class="char-title">${esc(f.title)}</div>
            </div>
          </div>
          <div class="char-ability">${esc(f.description)}</div>
          ${taken ? `<div class="hint-text">اختاره: ${esc(owner.name)}</div>` : ''}
        </div>
      `;
    }).join('');

  grid.querySelectorAll('.char-card:not(.taken)').forEach((card) => {
    card.addEventListener('click', () => sendWs({ type: 'select_figurine', figurineId: card.dataset.figId }));
  });
}

function renderGameHUD(g) {
  const me = g.me;
  if (!me) return;

  $('game-room-code').textContent = g.code;
  const roleInfo = ROLE_LABELS[me.role] || ROLE_LABELS.guest;
  const rolePill = $('hud-role-pill');
  rolePill.className = `role-badge ${roleInfo.cls}`;
  rolePill.textContent = me.alive ? roleInfo.title : `${roleInfo.title} (شبح 👻)`;

  $('task-pct-label').textContent = `${g.taskProgress.pct}%`;
  $('task-bar-fill').style.width = `${g.taskProgress.pct}%`;
  $('sabotage-alert').classList.toggle('hidden', !g.blackoutActive);

  // قائمة المهام
  const tasksEl = $('hud-tasks-list');
  if (me.role === 'thief' || me.role === 'accomplice') {
    tasksEl.innerHTML = `<div class="hud-task-item">🗡️ مهمتك: أسقط الضيوف وتجنب الكشف!</div>
      <div class="hud-task-item">🕳️ استخدم الفتحات السرية للهروب السريع.</div>`;
  } else if (me.role === 'jester') {
    tasksEl.innerHTML = `<div class="hud-task-item">🎭 مهمتك: تصرف بريبة ليصوتوا لطردك!</div>`;
  } else {
    tasksEl.innerHTML = me.tasks.map((slot) => {
      const def = state.catalog.tasks.find((t) => t.id === slot.id);
      const room = state.catalog.rooms.find((r) => r.id === def.roomId);
      return `<div class="hud-task-item ${slot.done ? 'done' : ''}">${def.icon} ${esc(def.name)} (${esc(room?.name || '')})</div>`;
    }).join('');
  }

  // آخر الأدلة والأحداث
  const combinedLogs = [
    ...(me.privateLogs || []).map((l) => ({ ...l, type: 'private' })),
    ...(g.publicLogs || [])
  ].sort((a, b) => b.at - a.at).slice(0, 12);

  $('hud-logs-feed').innerHTML = combinedLogs
    .map((l) => `<div class="log-entry ${l.type}">${esc(l.text)}</div>`)
    .join('');

  updateActionButtons(g);
}

function getNearbyInteractables(g) {
  const me = g.me;
  if (!me || !state.catalog) return {};
  const mx = state.renderPos[me.id]?.x ?? me.x;
  const my = state.renderPos[me.id]?.y ?? me.y;
  const d = (ax, ay) => Math.hypot(mx - ax, my - ay);

  const nearBody = me.alive
    ? g.bodies.find((b) => !b.reported && d(b.x, b.y) <= 130)
    : null;
  const bell = state.catalog.stations.find((s) => s.id === 'bell');
  const nearBell = me.alive && !me.bellUsed && g.meetingCooldownMs <= 0 && d(bell.x, bell.y) <= 125;

  const sw = state.catalog.stations.find((s) => s.id === 'power_switch');
  const nearSwitch = me.alive && g.blackoutActive && d(sw.x, sw.y) <= 120;

  const ledger = state.catalog.stations.find((s) => s.id === 'ledger');
  const nearLedger = d(ledger.x, ledger.y) <= 120;

  const nearTask = (me.role === 'guest' || me.role === 'detective')
    ? me.tasks.map((slot) => ({ slot, def: state.catalog.tasks.find((t) => t.id === slot.id) }))
        .find(({ slot, def }) => !slot.done && def && d(def.x, def.y) <= 125)
    : null;

  const nearVent = (me.role === 'thief' || me.role === 'accomplice') && me.alive
    ? state.catalog.vents.find((v) => d(v.x, v.y) <= 105)
    : null;

  const nearVictim = (me.role === 'thief' || me.role === 'accomplice') && me.alive
    ? g.players.find((p) => p.id !== me.id && p.alive && p.role !== 'thief' && p.role !== 'accomplice' && d(p.x, p.y) <= 130)
    : null;

  const nearScanTarget = me.role === 'detective' && me.alive
    ? g.players.find((p) => p.id !== me.id && p.alive && d(p.x, p.y) <= 135)
    : null;

  return { nearBody, nearBell, nearSwitch, nearLedger, nearTask, nearVent, nearVictim, nearScanTarget };
}

function updateActionButtons(g) {
  const me = g.me;
  if (!me || g.phase !== 'playing') return;
  const n = getNearbyInteractables(g);

  // زر الاستخدام / المهمة / القاطع / السجل
  const useBtn = $('btn-act-use');
  if (n.nearSwitch) {
    useBtn.disabled = false;
    $('lbl-act-use').textContent = 'إصلاح 💡';
  } else if (n.nearTask) {
    useBtn.disabled = false;
    $('lbl-act-use').textContent = 'مهمة 🧩';
  } else if (n.nearLedger) {
    useBtn.disabled = false;
    $('lbl-act-use').textContent = 'السجل 📜';
  } else {
    useBtn.disabled = true;
    $('lbl-act-use').textContent = 'استخدام';
  }

  // زر الإبلاغ / الجرس
  const repBtn = $('btn-act-report');
  if (n.nearBody) {
    repBtn.disabled = false;
    $('lbl-act-report').textContent = 'إبلاغ 📢';
  } else if (n.nearBell) {
    repBtn.disabled = false;
    $('lbl-act-report').textContent = 'جرس 🔔';
  } else {
    repBtn.disabled = true;
    $('lbl-act-report').textContent = 'إبلاغ';
  }

  // أزرار الأدوار الخاصة
  const isEvil = me.role === 'thief' || me.role === 'accomplice';
  const specBtn = $('btn-act-special');
  const ventBtn = $('btn-act-vent');
  const sabBtn = $('btn-act-sabotage');

  if (isEvil && me.alive) {
    specBtn.classList.remove('hidden');
    ventBtn.classList.remove('hidden');
    sabBtn.classList.remove('hidden');
    $('icon-act-special').textContent = '🗡️';
    const strikeSec = Math.ceil(me.strikeCooldownMs / 1000);
    specBtn.disabled = strikeSec > 0 || !n.nearVictim;
    $('lbl-act-special').textContent = strikeSec > 0 ? `${strikeSec}ث` : 'إسقاط';

    ventBtn.disabled = !n.nearVent;

    const sabSec = Math.ceil(me.sabotageCooldownMs / 1000);
    sabBtn.disabled = sabSec > 0;
    $('lbl-act-sabotage').textContent = sabSec > 0 ? `${sabSec}ث` : 'تخريب';
  } else if (me.role === 'detective' && me.alive) {
    specBtn.classList.remove('hidden');
    ventBtn.classList.add('hidden');
    sabBtn.classList.add('hidden');
    $('icon-act-special').textContent = '🏮';
    const scanSec = Math.ceil(me.inspectCooldownMs / 1000);
    specBtn.disabled = scanSec > 0 || !n.nearScanTarget;
    $('lbl-act-special').textContent = scanSec > 0 ? `${scanSec}ث` : 'فحص';
  } else {
    specBtn.classList.add('hidden');
    ventBtn.classList.add('hidden');
    sabBtn.classList.add('hidden');
  }
}

/* ====== رسم المجسمات والـ Canvas 60fps ====== */
function drawMonopolyFigurine(ctx, p, rx, ry, walkPhase, isLocal) {
  const fig = getFigurine(p.figurineId);
  const imgUrl = state.assets?.figurines?.[p.figurineId];
  const customImg = imgUrl ? loadImageCached(imgUrl) : null;

  ctx.save();
  if (!p.alive) ctx.globalAlpha = 0.52;

  const moving = Math.hypot(p.vx || 0, p.vy || 0) > 0.05;
  const bob = moving ? Math.abs(Math.sin(walkPhase)) * -5 : 0;
  const tilt = moving ? Math.sin(walkPhase) * 0.12 : 0;

  // ظل المجسم على السجاد
  ctx.fillStyle = 'rgba(26, 22, 18, 0.28)';
  ctx.beginPath();
  ctx.ellipse(rx, ry + 20, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(rx, ry + bob);
  ctx.rotate(tilt);

  if (customImg && customImg.complete && customImg.naturalWidth > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#fffdf5';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = isLocal ? '#e9b949' : '#1a1612';
    ctx.stroke();
    ctx.clip();
    ctx.drawImage(customImg, -22, -22, 44, 44);
  } else {
    // قاعدة مجسم مونوبولي الكرتوني
    ctx.fillStyle = fig.color;
    ctx.strokeStyle = '#1a1612';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // رسم الشكل المميز للمجسم
    ctx.fillStyle = '#fffdf5';
    ctx.font = '22px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fig.icon, 0, 1);
  }

  ctx.restore();

  // الاسم فوق الشخصية
  ctx.save();
  ctx.font = 'bold 13px Cairo, sans-serif';
  ctx.textAlign = 'center';
  const nameColor = p.revealedRole === 'thief'
    ? '#c84632'
    : p.revealedRole === 'accomplice'
      ? '#84598e'
      : '#1a1612';
  const tagW = Math.max(54, ctx.measureText(p.name).width + 14);
  ctx.fillStyle = 'rgba(249, 243, 226, 0.9)';
  ctx.strokeStyle = '#1a1612';
  ctx.lineWidth = 1.6;
  ctx.fillRect(rx - tagW / 2, ry - 42, tagW, 18);
  ctx.strokeRect(rx - tagW / 2, ry - 42, tagW, 18);
  ctx.fillStyle = nameColor;
  ctx.fillText(p.name, rx, ry - 32);

  // فقاعة تعبير سريع فوق الشخصية
  const emote = state.game?.lastEmotes?.[p.id];
  if (emote && Date.now() - emote.at < 4000) {
    const ew = Math.max(70, ctx.measureText(emote.text).width + 16);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1a1612';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(rx - ew / 2, ry - 68, ew, 22, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1a1612';
    ctx.font = 'bold 11px Cairo, sans-serif';
    ctx.fillText(emote.text, rx, ry - 56);
  }
  ctx.restore();
}

function gameRenderLoop(ts) {
  requestAnimationFrame(gameRenderLoop);
  const g = state.game;
  if (!g || g.phase === 'lobby' || !state.catalog) return;

  const canvas = $('game-canvas');
  const stage = canvas.parentElement;
  if (canvas.width !== stage.clientWidth || canvas.height !== stage.clientHeight) {
    canvas.width = stage.clientWidth;
    canvas.height = stage.clientHeight;
  }
  const ctx = canvas.getContext('2d');
  const now = Date.now();

  // تحديث تنعيم مواقع اللاعبين
  for (const p of g.players) {
    const rp = state.renderPos[p.id] || { x: p.x, y: p.y, walkPhase: 0 };
    rp.x += (p.x - rp.x) * 0.28;
    rp.y += (p.y - rp.y) * 0.28;
    if (Math.hypot(p.vx || 0, p.vy || 0) > 0.05) {
      rp.walkPhase += 0.28;
    } else {
      rp.walkPhase = 0;
    }
    state.renderPos[p.id] = rp;
  }

  const me = g.me;
  const myPos = state.renderPos[me.id] || { x: me.x, y: me.y };
  const camX = myPos.x - canvas.width / 2;
  const camY = myPos.y - canvas.height / 2;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#1a1612';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(-camX, -camY);

  // أرضيات الغرف بأسلوب ورق الكوميكس القديم
  for (const r of state.catalog.rooms) {
    ctx.fillStyle = r.color;
    ctx.fillRect(r.x, r.y, r.w, r.h);

    // مربعات بلاط خفيفة
    ctx.strokeStyle = 'rgba(26, 22, 18, 0.07)';
    ctx.lineWidth = 1;
    for (let gx = r.x; gx < r.x + r.w; gx += 48) {
      ctx.beginPath(); ctx.moveTo(gx, r.y); ctx.lineTo(gx, r.y + r.h); ctx.stroke();
    }
    for (let gy = r.y; gy < r.y + r.h; gy += 48) {
      ctx.beginPath(); ctx.moveTo(r.x, gy); ctx.lineTo(r.x + r.w, gy); ctx.stroke();
    }

    // عنوان الغرفة
    ctx.fillStyle = 'rgba(26, 22, 18, 0.45)';
    ctx.font = 'bold 20px Lalezar, Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${r.icon} ${r.name}`, r.x + r.w / 2, r.y + r.h / 2);
  }

  // الجدران الصلبة
  ctx.fillStyle = '#2d251e';
  ctx.strokeStyle = '#1a1612';
  ctx.lineWidth = 2;
  for (const w of state.catalog.walls) {
    ctx.fillRect(w.x, w.y, w.w, w.h);
    ctx.strokeRect(w.x, w.y, w.w, w.h);
  }

  // الأبواب المغلقة مؤقتاً
  const lockedSet = new Set(g.lockedDoors || []);
  for (const door of state.catalog.doors) {
    if (lockedSet.has(door.id)) {
      ctx.fillStyle = '#c84632';
      ctx.fillRect(door.x, door.y, door.w, door.h);
      ctx.strokeStyle = '#1a1612';
      ctx.strokeRect(door.x, door.y, door.w, door.h);
    }
  }

  // الفتحات السرية
  for (const v of state.catalog.vents) {
    ctx.fillStyle = '#3c3834';
    ctx.strokeStyle = '#1a1612';
    ctx.lineWidth = 2.5;
    ctx.fillRect(v.x - 18, v.y - 14, 36, 28);
    ctx.strokeRect(v.x - 18, v.y - 14, 36, 28);
    ctx.strokeStyle = '#8b8378';
    ctx.beginPath();
    ctx.moveTo(v.x - 12, v.y - 4); ctx.lineTo(v.x + 12, v.y - 4);
    ctx.moveTo(v.x - 12, v.y + 4); ctx.lineTo(v.x + 12, v.y + 4);
    ctx.stroke();
  }

  // نقاط التفاعل (الجرس، قاطع الشموع، السجل)
  for (const st of state.catalog.stations) {
    const highlight = st.id === 'power_switch' && g.blackoutActive;
    ctx.fillStyle = highlight ? '#c84632' : '#f0c659';
    ctx.strokeStyle = '#1a1612';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(st.x, st.y, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = 'bold 13px Cairo, sans-serif';
    ctx.fillStyle = '#1a1612';
    ctx.textAlign = 'center';
    ctx.fillText(st.label, st.x, st.y + 38);
  }

  // محطات المهام
  const myTaskIds = new Set((me.tasks || []).filter((t) => !t.done).map((t) => t.id));
  for (const t of state.catalog.tasks) {
    const isMine = myTaskIds.has(t.id);
    ctx.fillStyle = isMine ? '#f0c659' : '#dfd4b8';
    ctx.strokeStyle = '#1a1612';
    ctx.lineWidth = isMine ? 3 : 2;
    ctx.fillRect(t.x - 17, t.y - 17, 34, 34);
    ctx.strokeRect(t.x - 17, t.y - 17, 34, 34);
    ctx.font = '18px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.icon, t.x, t.y + 1);
    if (isMine) {
      ctx.fillStyle = '#c84632';
      ctx.font = 'bold 11px Cairo, sans-serif';
      ctx.fillText('★ مهمة', t.x, t.y - 26);
    }
  }

  // نطاق الرؤية (Fog of War)
  const isEvil = me.role === 'thief' || me.role === 'accomplice';
  const visionRadius = !me.alive || isEvil
    ? 480
    : g.blackoutActive
      ? 175
      : 390;

  // الجثث (الضيوف المُغمى عليهم) ضمن نطاق الرؤية
  for (const b of g.bodies) {
    if (Math.hypot(b.x - myPos.x, b.y - myPos.y) <= visionRadius + 30) {
      ctx.fillStyle = '#e9b2a4';
      ctx.strokeStyle = '#1a1612';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, 24, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = 'bold 13px Cairo, sans-serif';
      ctx.fillStyle = '#c84632';
      ctx.textAlign = 'center';
      ctx.fillText(`💫 ${b.name}`, b.x, b.y - 20);
    }
  }

  // الشخصيات ضمن نطاق الرؤية
  for (const p of g.players) {
    const rp = state.renderPos[p.id] || { x: p.x, y: p.y, walkPhase: 0 };
    if (p.id === me.id || !me.alive || Math.hypot(rp.x - myPos.x, rp.y - myPos.y) <= visionRadius + 25) {
      drawMonopolyFigurine(ctx, p, rp.x, rp.y, rp.walkPhase, p.id === me.id);
    }
  }

  ctx.restore();

  // طبقة ضباب الرؤية الكوميكسي حول اللاعب
  const grad = ctx.createRadialGradient(
    canvas.width / 2, canvas.height / 2, visionRadius * 0.55,
    canvas.width / 2, canvas.height / 2, visionRadius
  );
  grad.addColorStop(0, 'rgba(26, 22, 18, 0)');
  grad.addColorStop(1, g.blackoutActive && !isEvil && me.alive ? 'rgba(18, 14, 10, 0.94)' : 'rgba(26, 22, 18, 0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // خريطة مصغرة أعلى اليسار
  drawMiniMap(ctx, g, myPos);
  updateActionButtons(g);
}

function drawMiniMap(ctx, g, myPos) {
  const mw = 160;
  const mh = 100;
  const mx = 12;
  const my = 12;
  const sx = mw / state.catalog.world.width;
  const sy = mh / state.catalog.world.height;

  ctx.save();
  ctx.fillStyle = 'rgba(249, 243, 226, 0.92)';
  ctx.strokeStyle = '#1a1612';
  ctx.lineWidth = 2.5;
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeRect(mx, my, mw, mh);

  for (const r of state.catalog.rooms) {
    ctx.strokeStyle = 'rgba(26, 22, 18, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx + r.x * sx, my + r.y * sy, r.w * sx, r.h * sy);
  }

  // مهام اللاعب على الخريطة المصغرة
  const myTaskIds = new Set((g.me?.tasks || []).filter((t) => !t.done).map((t) => t.id));
  ctx.fillStyle = '#c84632';
  for (const t of state.catalog.tasks) {
    if (myTaskIds.has(t.id)) {
      ctx.beginPath();
      ctx.arc(mx + t.x * sx, my + t.y * sy, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // موقع اللاعب
  ctx.fillStyle = '#2d8a4e';
  ctx.strokeStyle = '#1a1612';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(mx + myPos.x * sx, my + myPos.y * sy, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/* ====== الألغاز المصغرة (Mini-Tasks) ====== */
function openTaskPuzzle(taskDef) {
  state.activeTaskModal = taskDef;
  const modal = $('task-modal');
  $('task-modal-title').textContent = `${taskDef.icon} ${taskDef.name}`;
  const body = $('task-puzzle-body');
  if (state.gearInterval) {
    clearInterval(state.gearInterval);
    state.gearInterval = null;
  }

  const finishTask = () => {
    playTone(660, 0.16, 'triangle');
    modal.classList.add('hidden');
    state.activeTaskModal = null;
    sendWs({ type: 'complete_task', taskId: taskDef.id });
    showToast(`✅ أتممت "${taskDef.name}"!`, true);
  };

  if (taskDef.puzzleType === 'sequence' || taskDef.puzzleType === 'seal') {
    $('task-modal-hint').textContent = 'اضغط القطع بالترتيب الصحيح من 1 إلى 4:';
    const order = [1, 2, 3, 4].sort(() => Math.random() - 0.5);
    let expected = 1;
    body.innerHTML = `<div class="puzzle-grid">${order.map((n) => `<button class="puzzle-tile" data-num="${n}">قطعة #${n}</button>`).join('')}</div>`;
    body.querySelectorAll('[data-num]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.num);
        if (val === expected) {
          btn.classList.add('solved');
          btn.disabled = true;
          playTone(440 + val * 60, 0.08);
          expected += 1;
          if (expected > 4) finishTask();
        } else {
          playTone(180, 0.15, 'sawtooth');
          showToast('ترتيب خاطئ! ابدأ من 1.');
          expected = 1;
          body.querySelectorAll('[data-num]').forEach((b) => { b.classList.remove('solved'); b.disabled = false; });
        }
      });
    });
  } else if (taskDef.puzzleType === 'gears') {
    $('task-modal-hint').textContent = 'اضغط "تثبيت الترس" عندما يدخل المؤشر المنطقة الذهبية (3 مرات):';
    let hits = 0;
    let pos = 0;
    let dir = 2.6;
    body.innerHTML = `
      <div class="gear-meter"><div class="gear-zone"></div><div id="gear-needle" class="gear-needle" style="left:0%"></div></div>
      <button id="btn-gear-hit" class="btn btn-gold btn-lg">⚙️ تثبيت الترس (<span id="gear-hits">0</span>/3)</button>
    `;
    state.gearInterval = setInterval(() => {
      pos += dir;
      if (pos >= 96 || pos <= 0) dir *= -1;
      const needle = $('gear-needle');
      if (needle) needle.style.left = `${pos}%`;
    }, 25);
    $('btn-gear-hit').addEventListener('click', () => {
      if (pos >= 36 && pos <= 62) {
        hits += 1;
        $('gear-hits').textContent = String(hits);
        playTone(540, 0.1);
        if (hits >= 3) {
          clearInterval(state.gearInterval);
          state.gearInterval = null;
          finishTask();
        }
      } else {
        playTone(190, 0.14, 'sawtooth');
        showToast('خارج المنطقة الذهبية! حاول مجدداً.');
      }
    });
  } else {
    $('task-modal-hint').textContent = 'اضغط على جميع العلامات المضيئة (4) لإتمام المهمة:';
    let left = 4;
    const icons = ['🔥', '🧪', '🔑', '📜'];
    body.innerHTML = `<div class="puzzle-grid">${icons.map((ic) => `<button class="puzzle-tile" data-tap="1">${ic} إتمام</button>`).join('')}</div>`;
    body.querySelectorAll('[data-tap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.classList.add('solved');
        btn.disabled = true;
        playTone(520, 0.08);
        left -= 1;
        if (left <= 0) finishTask();
      });
    });
  }

  modal.classList.remove('hidden');
}

/* ====== الاجتماعات ونهاية اللعبة ====== */
function renderOverlays(g) {
  const mOverlay = $('meeting-overlay');
  if (g.phase === 'meeting' && g.meeting) {
    $('meeting-reason').textContent = g.meeting.reason;
    const list = $('meeting-vote-list');
    const me = g.me;
    const alreadyVoted = Boolean(g.meeting.myVote);

    const voteCards = g.players
      .filter((p) => p.alive)
      .map((p) => {
        const fig = getFigurine(p.figurineId);
        const isVoted = g.meeting.myVote === p.id;
        const hasVotedMark = g.meeting.votedIds.includes(p.id) ? '✓ صوّت' : '';
        return `
          <button class="target-btn ${isVoted ? 'voted' : ''}" data-vote="${p.id}" ${!me.alive || alreadyVoted ? 'disabled' : ''}>
            <span>${fig.icon} ${esc(p.name)} <small class="hint-text">${hasVotedMark}</small></span>
            <span>${isVoted ? 'تم اختياره' : 'طرد ⚖️'}</span>
          </button>
        `;
      }).join('');

    list.innerHTML = `
      ${voteCards}
      <button class="target-btn ${g.meeting.myVote === 'skip' ? 'voted' : ''}" data-vote="skip" ${!me.alive || alreadyVoted ? 'disabled' : ''}>
        <span>امتناع عن التصويت</span>
        <span>تخطي</span>
      </button>
    `;
    list.querySelectorAll('[data-vote]').forEach((btn) => {
      btn.addEventListener('click', () => sendWs({ type: 'cast_vote', suspectId: btn.dataset.vote }));
    });

    $('meeting-chat-feed').innerHTML = (g.meeting.chat || [])
      .map((c) => `<div><strong>${esc(c.name)}:</strong> ${esc(c.text)}</div>`)
      .join('') || '<span class="hint-text">ناقشوا الأدلة على ديسكورد أو اكتبوا هنا...</span>';

    mOverlay.classList.remove('hidden');
    $('task-modal').classList.add('hidden');
    $('sabotage-modal').classList.add('hidden');
  } else {
    mOverlay.classList.add('hidden');
  }

  const endOverlay = $('gameover-overlay');
  if (g.phase === 'ended' && g.winner) {
    const team = g.winner.team;
    const jesterImg = team === 'jester' ? state.assets?.ui?.jesterBadge : null;
    if (jesterImg) {
      $('gameover-badge').innerHTML = `<img class="gameover-badge-img" src="${jesterImg}" alt="فوز المضلل" />`;
    } else {
      $('gameover-badge').textContent = team === 'guests' ? '👑⚖️' : team === 'jester' ? '🎭🃏' : '🌑🗡️';
    }
    $('gameover-title').textContent = team === 'guests'
      ? 'انتصر الضيوف والمحقق!'
      : team === 'jester'
        ? 'انتصر المُضَلِّل وحده!'
        : 'انتصر اللص وفريق الظلال!';
    $('gameover-reason').textContent = g.winner.reason;

    const banner = $('replay-banner-img');
    if (state.assets?.ui?.replayBanner) {
      banner.src = state.assets.ui.replayBanner;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }

    $('gameover-reveal').innerHTML = g.players.map((p) => {
      const r = ROLE_LABELS[p.revealedRole] || ROLE_LABELS.guest;
      return `<div class="reveal-row"><span>${esc(p.name)}</span><strong>${r.title}</strong></div>`;
    }).join('');

    const replayKey = `${g.code}_${g.timeline?.length || 0}`;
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
  if (state.replayTimer) clearInterval(state.replayTimer);
  const events = g.timeline || [];
  const roomsEl = $('replay-rooms');
  const tokensEl = $('replay-tokens');
  const svgEl = $('replay-svg');
  const captionEl = $('replay-caption');

  roomsEl.innerHTML = state.catalog.rooms
    .filter((r) => !r.id.includes('hall') || r.id === 'grand_hall')
    .map((r) => `<div class="replay-room-label" style="left:${((r.x + r.w / 2) / 1600) * 100}%; top:${((r.y + r.h / 2) / 1000) * 100}%">${r.icon} ${esc(r.name)}</div>`)
    .join('');

  const thief = g.players.find((p) => p.revealedRole === 'thief');
  const thiefPts = [];

  tokensEl.innerHTML = g.players.map((p) => {
    const fig = getFigurine(p.figurineId);
    const isThief = thief && p.id === thief.id;
    return `<div id="rep-tok-${p.id}" class="replay-token ${isThief ? 'is-thief' : ''}" style="left:50%; top:50%">${fig.icon}</div>`;
  }).join('');

  svgEl.innerHTML = '';
  if (events.length === 0) {
    captionEl.textContent = g.winner?.reason || 'انتهت المطاردة.';
    return;
  }

  let idx = 0;
  const stepMs = Math.max(180, Math.min(550, Math.floor(5500 / events.length)));

  const step = () => {
    if (idx >= events.length) {
      clearInterval(state.replayTimer);
      state.replayTimer = null;
      return;
    }
    const ev = events[idx++];
    if (ev.playerId && typeof ev.x === 'number' && typeof ev.y === 'number') {
      const tok = $(`rep-tok-${ev.playerId}`);
      if (tok) {
        tok.style.left = `${(ev.x / 1600) * 100}%`;
        tok.style.top = `${(ev.y / 1000) * 100}%`;
      }
      if (ev.isThief) {
        thiefPts.push(`${ev.x},${ev.y}`);
        if (thiefPts.length > 1) {
          svgEl.innerHTML = `<polyline points="${thiefPts.join(' ')}" fill="none" stroke="#c84632" stroke-width="10" stroke-dasharray="18,12" />`;
        }
      }
    }
    captionEl.textContent = ev.text || 'تحرك في القصر...';
  };

  step();
  state.replayTimer = setInterval(step, stepMs);
}

/* ====== مدخلات الحركة (لوحة المفاتيح + عصا اللمس) ====== */
function syncInputVelocity() {
  let kx = 0;
  let ky = 0;
  if (state.keys.ArrowRight || state.keys.KeyD) kx += 1;
  if (state.keys.ArrowLeft || state.keys.KeyA) kx -= 1;
  if (state.keys.ArrowDown || state.keys.KeyS) ky += 1;
  if (state.keys.ArrowUp || state.keys.KeyW) ky -= 1;

  const vx = kx !== 0 ? kx : state.joyVec.vx;
  const vy = ky !== 0 ? ky : state.joyVec.vy;
  const mag = Math.hypot(vx, vy);
  const nx = mag > 1 ? vx / mag : vx;
  const ny = mag > 1 ? vy / mag : vy;

  const now = Date.now();
  const changed = Math.abs(nx - state.lastSentVec.vx) > 0.08 || Math.abs(ny - state.lastSentVec.vy) > 0.08;
  if (state.game?.phase === 'playing' && (changed || (mag > 0.05 && now - state.lastMoveSentAt > 120))) {
    state.lastSentVec = { vx: nx, vy: ny };
    state.lastMoveSentAt = now;
    sendWs({ type: 'move', vx: nx, vy: ny });
  }
}

function setupJoystick() {
  const zone = $('joystick-zone');
  const knob = $('joystick-knob');
  let active = false;

  const updateFromPointer = (clientX, clientY) => {
    const rect = zone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const distP = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, distP);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    knob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
    state.joyVec = { vx: kx / maxR, vy: ky / maxR };
    syncInputVelocity();
  };

  const resetJoy = () => {
    active = false;
    knob.style.transform = 'translate(-50%, -50%)';
    state.joyVec = { vx: 0, vy: 0 };
    syncInputVelocity();
  };

  zone.addEventListener('pointerdown', (e) => {
    active = true;
    zone.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY);
  });
  zone.addEventListener('pointermove', (e) => {
    if (active) updateFromPointer(e.clientX, e.clientY);
  });
  zone.addEventListener('pointerup', resetJoy);
  zone.addEventListener('pointercancel', resetJoy);
}

function renderAssetsChecklist() {
  if (!state.assets || !state.catalog) return;
  $('assets-checklist').innerHTML = state.catalog.figurines.map((f) => {
    const loaded = Boolean(state.assets.figurines?.[f.id]);
    return `<div class="asset-item"><div>${loaded ? '✅ مخصص' : '🎨 رسم 2D مدمج'} — <strong>${esc(f.name)}</strong></div><code>public/assets/figurines/${f.id}.webp</code></div>`;
  }).join('');
}

function setupEventListeners() {
  const savedName = localStorage.getItem('bos_name');
  if (savedName) $('input-name').value = savedName;
  const roomFromUrl = new URLSearchParams(location.search).get('room');
  if (roomFromUrl) $('input-room-code').value = roomFromUrl.toUpperCase();

  $('btn-create-room').addEventListener('click', async () => {
    const name = $('input-name').value.trim();
    if (!name) return showToast('اكتب اسمك أولاً!');
    localStorage.setItem('bos_name', name);
    try {
      const res = await fetch('/api/rooms', { method: 'POST' });
      const { roomCode } = await res.json();
      connectWs(roomCode, () => sendWs({ type: 'create_room', code: roomCode, playerName: name, token: state.session.token }));
    } catch {
      showToast('تعذر إنشاء الغرفة.');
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
      showToast('تم نسخ رابط الدعوة!', true);
    } catch {
      showToast(`الكود: ${state.session.roomCode}`, true);
    }
  });

  $('btn-add-bot').addEventListener('click', () => sendWs({ type: 'add_bot' }));
  const sendSettings = () => sendWs({
    type: 'update_settings',
    settings: {
      meetingSeconds: Number($('select-meeting-sec').value),
      killCooldown: Number($('select-kill-cd').value),
      tasksPerPlayer: Number($('select-tasks-count').value)
    }
  });
  $('select-meeting-sec').addEventListener('change', sendSettings);
  $('select-kill-cd').addEventListener('change', sendSettings);
  $('select-tasks-count').addEventListener('change', sendSettings);

  $('btn-start-game').addEventListener('click', () => sendWs({ type: 'start_game' }));
  $('btn-toggle-tasks').addEventListener('click', () => $('hud-drawer').classList.toggle('collapsed'));
  $('btn-sound-toggle').addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    $('btn-sound-toggle').textContent = state.soundEnabled ? '🔊' : '🔇';
  });

  // أزرار اللعب الحي
  $('btn-act-use').addEventListener('click', () => {
    const g = state.game;
    if (!g) return;
    const n = getNearbyInteractables(g);
    if (n.nearSwitch) sendWs({ type: 'fix_lights' });
    else if (n.nearTask) openTaskPuzzle(n.nearTask.def);
    else if (n.nearLedger) sendWs({ type: 'read_ledger' });
  });
  $('btn-act-report').addEventListener('click', () => sendWs({ type: 'report_or_bell' }));
  $('btn-act-special').addEventListener('click', () => {
    const role = state.game?.me?.role;
    if (role === 'detective') sendWs({ type: 'detective_scan' });
    else sendWs({ type: 'strike' });
  });
  $('btn-act-vent').addEventListener('click', () => sendWs({ type: 'use_vent' }));
  $('btn-act-sabotage').addEventListener('click', () => $('sabotage-modal').classList.remove('hidden'));

  document.querySelectorAll('[data-sabotage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('sabotage-modal').classList.add('hidden');
      sendWs({ type: 'sabotage', kind: btn.dataset.sabotage });
    });
  });

  $('btn-close-task').addEventListener('click', () => {
    if (state.gearInterval) clearInterval(state.gearInterval);
    $('task-modal').classList.add('hidden');
  });

  $('btn-send-chat').addEventListener('click', () => {
    const txt = $('input-meeting-chat').value.trim();
    if (!txt) return;
    $('input-meeting-chat').value = '';
    sendWs({ type: 'meeting_chat', text: txt });
  });
  $('input-meeting-chat').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('btn-send-chat').click();
  });

  $('btn-back-lobby').addEventListener('click', () => sendWs({ type: 'reset_to_lobby' }));
  $('btn-replay-again').addEventListener('click', () => {
    if (state.game?.phase === 'ended') startMysteryReplay(state.game);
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
    if (state.game) renderUI();
    showToast('تم فحص التصاميم!', true);
  });

  $('emotes-bar').innerHTML = state.catalog.emotes
    .map((e) => `<button class="emote-btn" data-emote="${e.id}">${esc(e.text)}</button>`)
    .join('');
  $('emotes-bar').querySelectorAll('[data-emote]').forEach((btn) => {
    btn.addEventListener('click', () => sendWs({ type: 'send_emote', emoteId: btn.dataset.emote }));
  });

  // لوحة المفاتيح
  window.addEventListener('keydown', (e) => {
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    state.keys[e.code] = true;
    syncInputVelocity();
    if (state.game?.phase === 'playing') {
      if (e.code === 'Space') { e.preventDefault(); $('btn-act-use').click(); }
      if (e.code === 'KeyR') $('btn-act-report').click();
      if (e.code === 'KeyQ') $('btn-act-special').click();
      if (e.code === 'KeyE') $('btn-act-vent').click();
    }
  });
  window.addEventListener('keyup', (e) => {
    state.keys[e.code] = false;
    syncInputVelocity();
  });

  setupJoystick();

  // مؤقت الاجتماع
  setInterval(() => {
    const g = state.game;
    if (g?.phase === 'meeting' && g.meeting) {
      const sec = Math.max(0, Math.ceil((g.meeting.expiresAt - Date.now()) / 1000));
      $('meeting-timer').textContent = String(sec);
    }
    if (g?.phase === 'playing') {
      updateActionButtons(g);
    }
  }, 250);
}

async function init() {
  await fetchCatalogAndAssets();
  setupEventListeners();
  requestAnimationFrame(gameRenderLoop);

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
