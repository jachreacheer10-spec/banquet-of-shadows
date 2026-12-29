import { DurableObject } from 'cloudflare:workers';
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
import assetManifest from '../public/assets/manifest.json' with { type: 'json' };

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomCode() {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

export class GameRoomDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = null;
    this.roomCode = null;
    this.lastPersistAt = 0;
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get('room');
      if (saved) {
        this.room = GameRoom.fromJSON(saved);
        this.roomCode = this.room.code;
      }
    });
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/internal/exists') {
      return Response.json({ exists: Boolean(this.room) });
    }
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }
    const codeParam = url.searchParams.get('room');
    if (codeParam) this.roomCode = codeParam.trim().toUpperCase();

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async broadcastAndSchedule(forcePersist = true) {
    if (!this.room) return;
    const now = Date.now();
    if (forcePersist || now - this.lastPersistAt > 1200) {
      this.lastPersistAt = now;
      await this.ctx.storage.put('room', this.room.toJSON());
    }

    for (const ws of this.ctx.getWebSockets()) {
      const meta = ws.deserializeAttachment();
      if (meta?.playerId) {
        try {
          ws.send(JSON.stringify({
            type: 'state',
            state: this.room.getStateForPlayer(meta.playerId)
          }));
        } catch {
          // تجاهل المقابس المغلقة
        }
      }
    }

    if (this.room.phase === 'playing') {
      const anyConnected = this.ctx.getWebSockets().length > 0;
      if (anyConnected) {
        await this.ctx.storage.setAlarm(now + 100);
      } else {
        await this.ctx.storage.deleteAlarm();
      }
    } else if (this.room.phase === 'meeting' && this.room.meeting) {
      const hasUnvotedBot = this.room.players.some(
        (p) => p.isBot && p.alive && !this.room.meeting.votes[p.id]
      );
      const nextAt = hasUnvotedBot
        ? Math.min(this.room.meeting.expiresAt, now + 900)
        : this.room.meeting.expiresAt;
      await this.ctx.storage.setAlarm(nextAt);
    } else {
      await this.ctx.storage.deleteAlarm();
    }
  }

  async webSocketMessage(ws, raw) {
    let msg;
    try {
      msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw));
    } catch {
      ws.send(JSON.stringify({ type: 'error', message: 'رسالة غير صالحة.' }));
      return;
    }

    try {
      if (msg.type === 'create_room') {
        const code = String(msg.code || this.roomCode || '').trim().toUpperCase();
        if (!code) throw new Error('كود الغرفة مفقود.');
        if (this.room) {
          const existing = msg.token ? this.room.players.find((p) => p.token === msg.token) : null;
          if (!existing) throw new Error('هذه الغرفة موجودة بالفعل.');
          existing.connected = true;
          ws.serializeAttachment({ playerId: existing.id, roomCode: code });
          ws.send(JSON.stringify({
            type: 'session',
            roomCode: code,
            playerId: existing.id,
            token: existing.token
          }));
          await this.broadcastAndSchedule(true);
          return;
        }
        this.roomCode = code;
        this.room = new GameRoom(code, msg.playerName, msg.token || null);
        const host = this.room.players[0];
        ws.serializeAttachment({ playerId: host.id, roomCode: code });
        ws.send(JSON.stringify({
          type: 'session',
          roomCode: code,
          playerId: host.id,
          token: host.token
        }));
        await this.broadcastAndSchedule(true);
        return;
      }

      if (msg.type === 'join_room') {
        const code = String(msg.code || this.roomCode || '').trim().toUpperCase();
        if (!this.room) throw new Error(`لم يتم العثور على غرفة بالكود "${code}".`);

        let player = msg.token ? this.room.players.find((p) => p.token === msg.token) : null;
        if (player) {
          player.connected = true;
        } else {
          player = this.room.addPlayer(msg.playerName, { token: msg.token || null });
        }
        ws.serializeAttachment({ playerId: player.id, roomCode: code });
        ws.send(JSON.stringify({
          type: 'session',
          roomCode: code,
          playerId: player.id,
          token: player.token
        }));
        await this.broadcastAndSchedule(true);
        return;
      }

      const meta = ws.deserializeAttachment();
      if (!meta?.playerId || !this.room) {
        throw new Error('أنت غير متصل بأي غرفة.');
      }

      const pid = meta.playerId;
      let forcePersist = true;

      switch (msg.type) {
        case 'select_figurine':
          this.room.selectFigurine(pid, msg.figurineId);
          break;
        case 'update_settings':
          this.room.updateSettings(pid, msg.settings || {});
          break;
        case 'add_bot':
          if (pid !== this.room.hostId) throw new Error('فقط صاحب الغرفة يضيف البوتات.');
          this.room.addBot();
          break;
        case 'remove_player':
          if (pid !== this.room.hostId) throw new Error('فقط صاحب الغرفة يزيل اللاعبين.');
          this.room.removePlayer(msg.targetPlayerId);
          break;
        case 'start_game':
          this.room.startGame(pid);
          break;
        case 'move':
          this.room.setVelocity(pid, Number(msg.vx) || 0, Number(msg.vy) || 0);
          // التحديث يتم عبر الإنذار الدوري لتقليل الكتابة الفورية
          return;
        case 'complete_task':
          this.room.completeTask(pid, msg.taskId);
          break;
        case 'strike':
          this.room.strikePlayer(pid, msg.targetId || null);
          break;
        case 'use_vent':
          this.room.useVent(pid);
          break;
        case 'sabotage':
          this.room.triggerSabotage(pid, msg.kind);
          break;
        case 'fix_lights':
          this.room.fixLights(pid);
          break;
        case 'read_ledger':
          this.room.readLedger(pid);
          break;
        case 'detective_scan':
          this.room.detectiveScan(pid, msg.targetId || null);
          break;
        case 'report_or_bell':
          this.room.reportOrBell(pid);
          break;
        case 'meeting_chat':
          this.room.sendMeetingChat(pid, msg.text);
          forcePersist = false;
          break;
        case 'cast_vote':
          this.room.castVote(pid, msg.suspectId);
          break;
        case 'send_emote':
          this.room.sendEmote(pid, msg.emoteId);
          forcePersist = false;
          break;
        case 'reset_to_lobby':
          this.room.resetToLobby(pid);
          break;
        default:
          throw new Error('إجراء غير معروف.');
      }

      await this.broadcastAndSchedule(forcePersist);
    } catch (err) {
      ws.send(JSON.stringify({ type: 'error', message: err.message || 'حدث خطأ غير متوقع.' }));
    }
  }

  async webSocketClose(ws) {
    const meta = ws.deserializeAttachment();
    if (!meta?.playerId || !this.room) return;
    const player = this.room.getPlayer(meta.playerId);
    if (player) {
      player.connected = false;
      player.vx = 0;
      player.vy = 0;
      await this.broadcastAndSchedule(true);
    }
  }

  async alarm() {
    if (!this.room) return;
    const now = Date.now();
    const prevPhase = this.room.phase;
    runBotsTick(this.room, now);
    this.room.tick(now);
    const phaseChanged = this.room.phase !== prevPhase;
    await this.broadcastAndSchedule(phaseChanged);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/catalog') {
      return Response.json(
        {
          world: { width: WORLD_WIDTH, height: WORLD_HEIGHT, radius: PLAYER_RADIUS },
          rooms: ROOMS,
          walls: WALLS,
          doors: DOORS,
          vents: VENTS,
          stations: STATIONS,
          tasks: TASKS,
          figurines: FIGURINES,
          emotes: QUICK_EMOTES
        },
        { headers: { 'Cache-Control': 'public, max-age=60' } }
      );
    }

    if (url.pathname === '/api/assets-manifest') {
      return Response.json(assetManifest, {
        headers: { 'Cache-Control': 'public, max-age=60' }
      });
    }

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      for (let i = 0; i < 8; i++) {
        const roomCode = randomCode();
        const stub = ctx.exports.GameRoomDO.getByName(roomCode);
        const check = await stub.fetch('https://do.internal/internal/exists');
        const { exists } = await check.json();
        if (!exists) return Response.json({ roomCode });
      }
      return Response.json({ roomCode: randomCode() });
    }

    if (url.pathname === '/ws') {
      const roomCode = (url.searchParams.get('room') || '').trim().toUpperCase();
      if (!roomCode) return new Response('Missing room code', { status: 400 });
      const stub = ctx.exports.GameRoomDO.getByName(roomCode);
      return stub.fetch(request);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not found', { status: 404 });
  }
};
