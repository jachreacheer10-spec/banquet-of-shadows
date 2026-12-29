import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import {
  DOORS,
  FIGURINES,
  PLAYER_RADIUS,
  QUICK_EMOTES,
  ROOMS,
  STATIONS,
  TASKS,
  VENTS,
  WALLS,
  WORLD_HEIGHT,
  WORLD_WIDTH
} from './game/constants.js';
import { GameRoom } from './game/engine.js';
import { runBotsTick } from './game/bots.js';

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
    figurines: {},
    ui: {
      jesterBadge: findImageInDir(path.join(ASSETS_DIR, 'ui'), 'jester-badge'),
      replayBanner: findImageInDir(path.join(ASSETS_DIR, 'ui'), 'replay-banner')
    }
  };

  for (const fig of FIGURINES) {
    manifest.figurines[fig.id] = findImageInDir(path.join(ASSETS_DIR, 'figurines'), fig.id);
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
  const roomMeta = new Map(); // code -> { lastActiveAt, lastBroadcastAt }
  const clientSessions = new WeakMap();

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(reqUrl.pathname);

    if (pathname === '/api/catalog') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          world: { width: WORLD_WIDTH, height: WORLD_HEIGHT, radius: PLAYER_RADIUS },
          rooms: ROOMS,
          walls: WALLS,
          doors: DOORS,
          vents: VENTS,
          stations: STATIONS,
          tasks: TASKS,
          figurines: FIGURINES,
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
    if (meta) {
      meta.lastActiveAt = Date.now();
      meta.lastBroadcastAt = Date.now();
    }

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
          roomMeta.set(code, { lastActiveAt: Date.now(), lastBroadcastAt: 0 });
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
        let skipImmediateBroadcast = false;

        switch (msg.type) {
          case 'select_figurine':
            room.selectFigurine(pid, msg.figurineId);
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
            break;
          case 'move':
            room.setVelocity(pid, Number(msg.vx) || 0, Number(msg.vy) || 0);
            skipImmediateBroadcast = true;
            break;
          case 'complete_task':
            room.completeTask(pid, msg.taskId);
            break;
          case 'strike':
            room.strikePlayer(pid, msg.targetId || null);
            break;
          case 'use_vent':
            room.useVent(pid);
            break;
          case 'sabotage':
            room.triggerSabotage(pid, msg.kind);
            break;
          case 'fix_lights':
            room.fixLights(pid);
            break;
          case 'read_ledger':
            room.readLedger(pid);
            break;
          case 'detective_scan':
            room.detectiveScan(pid, msg.targetId || null);
            break;
          case 'report_or_bell':
            room.reportOrBell(pid);
            break;
          case 'meeting_chat':
            room.sendMeetingChat(pid, msg.text);
            break;
          case 'cast_vote':
            room.castVote(pid, msg.suspectId);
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

        if (!skipImmediateBroadcast) {
          broadcastRoomState(room.code);
        }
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
        player.vx = 0;
        player.vy = 0;
        broadcastRoomState(room.code);
      }
    });
  });

  const interval = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      const meta = roomMeta.get(code);
      const botActed = runBotsTick(room, now);
      const ticked = room.tick(now);

      if (botActed || ticked || (room.phase === 'playing' && meta && now - meta.lastBroadcastAt > 350)) {
        broadcastRoomState(code);
      }

      const anyConnectedHuman = room.players.some((p) => !p.isBot && p.connected);
      if (!anyConnectedHuman && meta && now - meta.lastActiveAt > 30 * 60 * 1000) {
        rooms.delete(code);
        roomMeta.delete(code);
      }
    }
  }, 80);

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
    console.log(`\n🕯️ مأدبة الظلال (النسخة الحية) — يعمل على:\n   http://localhost:${PORT}\n`);
  });
}
