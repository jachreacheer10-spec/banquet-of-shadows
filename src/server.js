import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import {
  CARD_DEFINITIONS,
  CHARACTERS,
  QUICK_EMOTES,
  ROOMS
} from './game/constants.js';
import { GameRoom } from './game/engine.js';
import { runBotAction } from './game/bots.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const ASSETS_DIR = path.join(PUBLIC_DIR, 'assets');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.md': 'text/markdown; charset=utf-8'
};

const IMAGE_EXTS = ['.png', '.webp', '.jpg', '.jpeg', '.svg'];

function findImageInDir(dirPath, baseName) {
  if (!fs.existsSync(dirPath)) return null;
  for (const ext of IMAGE_EXTS) {
    const candidate = path.join(dirPath, `${baseName}${ext}`);
    if (fs.existsSync(candidate)) {
      const rel = path.relative(PUBLIC_DIR, candidate).replace(/\\/g, '/');
      return `/${rel}`;
    }
  }
  return null;
}

export function scanAssetsManifest() {
  const manifest = {
    board: findImageInDir(path.join(ASSETS_DIR, 'board'), 'palace-map'),
    cardBack: findImageInDir(path.join(ASSETS_DIR, 'cards'), 'card-back'),
    frames: {
      blue: findImageInDir(path.join(ASSETS_DIR, 'cards', 'frames'), 'blue'),
      gold: findImageInDir(path.join(ASSETS_DIR, 'cards', 'frames'), 'gold'),
      purple: findImageInDir(path.join(ASSETS_DIR, 'cards', 'frames'), 'purple'),
      red: findImageInDir(path.join(ASSETS_DIR, 'cards', 'frames'), 'red')
    },
    cardArt: {},
    characters: {},
    ui: {
      jesterBadge: findImageInDir(path.join(ASSETS_DIR, 'ui'), 'jester-badge'),
      replayBanner: findImageInDir(path.join(ASSETS_DIR, 'ui'), 'replay-banner')
    }
  };

  for (const card of CARD_DEFINITIONS) {
    const art = findImageInDir(path.join(ASSETS_DIR, 'cards', 'art'), card.id);
    if (art) manifest.cardArt[card.id] = art;
  }

  for (const char of CHARACTERS) {
    const charDir = path.join(ASSETS_DIR, 'characters');
    manifest.characters[char.id] = {
      portrait: findImageInDir(charDir, `${char.id}_portrait`),
      token: findImageInDir(charDir, `${char.id}_token`)
    };
  }

  return manifest;
}

function generateRoomCode(existingRooms) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!existingRooms.has(code)) return code;
  }
  return `P${Date.now().toString().slice(-4)}`;
}

export function createAppServer() {
  const rooms = new Map();
  const roomMeta = new Map(); // code -> { nextBotAt, lastActiveAt }
  const clientSessions = new WeakMap(); // ws -> { roomCode, playerId }

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(reqUrl.pathname);

    if (pathname === '/api/catalog') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          rooms: ROOMS,
          characters: CHARACTERS,
          cards: CARD_DEFINITIONS,
          emotes: QUICK_EMOTES
        })
      );
      return;
    }

    if (pathname === '/api/assets-manifest') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(scanAssetsManifest()));
      return;
    }

    if (pathname === '/api/rooms' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ roomCode: generateRoomCode(rooms) }));
      return;
    }

    const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath = path.resolve(PUBLIC_DIR, safeRel);
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      const cacheHeader = safeRel.startsWith('assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache';
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': cacheHeader
      });
      res.end(content);
    });
  });

  const wss = new WebSocketServer({ server, path: '/ws' });

  function sendJson(ws, payload) {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcastRoomState(roomCode) {
    const room = rooms.get(roomCode);
    if (!room) return;
    const meta = roomMeta.get(roomCode);
    if (meta) meta.lastActiveAt = Date.now();

    for (const client of wss.clients) {
      const session = clientSessions.get(client);
      if (session && session.roomCode === roomCode) {
        sendJson(client, {
          type: 'state',
          state: room.getStateForPlayer(session.playerId)
        });
      }
    }
  }

  function scheduleBotPace(roomCode, delayMs = 950) {
    const meta = roomMeta.get(roomCode);
    if (meta) {
      meta.nextBotAt = Date.now() + delayMs;
    }
  }

  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        sendJson(ws, { type: 'error', message: 'رسالة غير صالحة.' });
        return;
      }

      try {
        if (msg.type === 'create_room') {
          const requestedCode = msg.code ? String(msg.code).trim().toUpperCase() : '';
          const code = requestedCode && !rooms.has(requestedCode)
            ? requestedCode
            : generateRoomCode(rooms);
          const room = new GameRoom(code, msg.playerName, msg.token || null);
          const host = room.players[0];
          rooms.set(code, room);
          roomMeta.set(code, { nextBotAt: 0, lastActiveAt: Date.now() });
          clientSessions.set(ws, { roomCode: code, playerId: host.id });

          sendJson(ws, {
            type: 'session',
            roomCode: code,
            playerId: host.id,
            token: host.token
          });
          broadcastRoomState(code);
          return;
        }

        if (msg.type === 'join_room') {
          const code = String(msg.code || '').trim().toUpperCase();
          const room = rooms.get(code);
          if (!room) {
            throw new Error(`لم يتم العثور على غرفة بالكود "${code}".`);
          }

          // إعادة اتصال لاعب موجود عبر الرمز السري
          let player = msg.token ? room.players.find((p) => p.token === msg.token) : null;
          if (player) {
            player.connected = true;
          } else {
            player = room.addPlayer(msg.playerName, { token: msg.token || null });
          }

          clientSessions.set(ws, { roomCode: code, playerId: player.id });
          sendJson(ws, {
            type: 'session',
            roomCode: code,
            playerId: player.id,
            token: player.token
          });
          broadcastRoomState(code);
          return;
        }

        const session = clientSessions.get(ws);
        if (!session) throw new Error('أنت غير متصل بأي غرفة.');
        const room = rooms.get(session.roomCode);
        if (!room) throw new Error('الغرفة لم تعد موجودة.');

        const pid = session.playerId;

        switch (msg.type) {
          case 'select_character':
            room.selectCharacter(pid, msg.characterId);
            break;
          case 'update_settings':
            room.updateSettings(pid, msg.settings || {});
            break;
          case 'add_bot':
            if (pid !== room.hostId) throw new Error('فقط صاحب الغرفة يضيف البوتات.');
            room.addBot();
            break;
          case 'remove_player':
            if (pid !== room.hostId) throw new Error('فقط صاحب الغرفة يزيل اللاعبين.');
            room.removePlayer(msg.targetPlayerId);
            break;
          case 'start_game':
            room.startGame(pid);
            scheduleBotPace(room.code, 1000);
            break;
          case 'free_move':
            room.freeMove(pid, msg.roomId);
            break;
          case 'detective_inspect':
            room.detectiveInspect(pid, msg.roomId);
            break;
          case 'play_card':
            room.playCard(pid, msg.cardUid, {
              targetPlayerId: msg.targetPlayerId || null,
              targetRoomId: msg.targetRoomId || null
            });
            scheduleBotPace(room.code, 900);
            break;
          case 'respond_reaction':
            room.respondReaction(pid, Boolean(msg.counter));
            scheduleBotPace(room.code, 700);
            break;
          case 'cast_vote':
            room.castVote(pid, msg.suspectId);
            scheduleBotPace(room.code, 650);
            break;
          case 'end_turn':
            room.endTurn(pid);
            scheduleBotPace(room.code, 900);
            break;
          case 'send_emote':
            room.sendEmote(pid, msg.emoteId);
            break;
          case 'reset_to_lobby':
            room.resetToLobby(pid);
            break;
          default:
            throw new Error('إجراء غير معروف.');
        }

        broadcastRoomState(room.code);
      } catch (err) {
        sendJson(ws, { type: 'error', message: err.message || 'حدث خطأ غير متوقع.' });
      }
    });

    ws.on('close', () => {
      const session = clientSessions.get(ws);
      if (!session) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;
      const player = room.getPlayer(session.playerId);
      if (player) {
        player.connected = false;
        broadcastRoomState(room.code);
      }
    });
  });

  const interval = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      const meta = roomMeta.get(code);
      let changed = room.tickTimers();

      if (meta && now >= meta.nextBotAt) {
        const needsBot =
          (room.phase === 'playing' && room.getCurrentPlayer()?.isBot) ||
          (room.phase === 'reaction' && room.pendingReaction?.eligibleIds.some((id) => {
            const p = room.getPlayer(id);
            return p && p.isBot && !room.pendingReaction.passedIds.includes(id);
          })) ||
          (room.phase === 'voting' && room.players.some((p) => p.isBot && !p.silencedAccomplice && !room.voting?.votes[p.id]));

        if (needsBot) {
          const acted = runBotAction(room);
          if (acted) {
            changed = true;
            scheduleBotPace(code, 1000);
          }
        }
      }

      if (changed) {
        broadcastRoomState(code);
      }

      // حذف الغرف الخاملة أكثر من 30 دقيقة
      const anyConnectedHuman = room.players.some((p) => !p.isBot && p.connected);
      if (!anyConnectedHuman && meta && now - meta.lastActiveAt > 30 * 60 * 1000) {
        rooms.delete(code);
        roomMeta.delete(code);
      }
    }
  }, 450);

  server.on('close', () => {
    clearInterval(interval);
    wss.close();
  });

  return { server, wss, rooms };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const PORT = Number(process.env.PORT) || 3000;
  const { server } = createAppServer();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🕯️ مأدبة الظلال — الخادم يعمل الآن على:\n   http://localhost:${PORT}\n`);
  });
}
