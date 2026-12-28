import { DurableObject } from 'cloudflare:workers';
import {
  CARD_DEFINITIONS,
  CHARACTERS,
  QUICK_EMOTES,
  ROOMS
} from './game/constants.js';
import { GameRoom } from './game/engine.js';
import { runBotAction } from './game/bots.js';
import assetManifest from '../public/assets/manifest.json' with { type: 'json' };

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomCode() {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

function needsBotAction(room) {
  if (!room) return false;
  if (room.phase === 'playing') return Boolean(room.getCurrentPlayer()?.isBot);
  if (room.phase === 'reaction' && room.pendingReaction) {
    return room.pendingReaction.eligibleIds.some((id) => {
      const p = room.getPlayer(id);
      return p && p.isBot && !room.pendingReaction.passedIds.includes(id);
    });
  }
  if (room.phase === 'voting' && room.voting) {
    return room.players.some((p) => p.isBot && !p.silencedAccomplice && !room.voting.votes[p.id]);
  }
  return false;
}

export class GameRoomDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = null;
    this.roomCode = null;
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
    if (codeParam) {
      this.roomCode = codeParam.trim().toUpperCase();
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async persistAndSchedule() {
    if (!this.room) return;
    await this.ctx.storage.put('room', this.room.toJSON());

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

    const candidates = [];
    const now = Date.now();
    if (this.room.phase === 'playing' && this.room.turnDeadline) {
      candidates.push(this.room.turnDeadline);
    }
    if (this.room.phase === 'reaction' && this.room.pendingReaction) {
      candidates.push(this.room.pendingReaction.expiresAt);
    }
    if (this.room.phase === 'voting' && this.room.voting) {
      candidates.push(this.room.voting.expiresAt);
    }
    if (needsBotAction(this.room)) {
      candidates.push(now + 900);
    }

    if (candidates.length > 0) {
      await this.ctx.storage.setAlarm(Math.min(...candidates));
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
          // إعادة اتصال في حال وُجدت الغرفة لنفس الرمز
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
          await this.persistAndSchedule();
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
        await this.persistAndSchedule();
        return;
      }

      if (msg.type === 'join_room') {
        const code = String(msg.code || this.roomCode || '').trim().toUpperCase();
        if (!this.room) {
          throw new Error(`لم يتم العثور على غرفة بالكود "${code}".`);
        }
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
        await this.persistAndSchedule();
        return;
      }

      const meta = ws.deserializeAttachment();
      if (!meta?.playerId || !this.room) {
        throw new Error('أنت غير متصل بأي غرفة.');
      }

      const pid = meta.playerId;
      switch (msg.type) {
        case 'select_character':
          this.room.selectCharacter(pid, msg.characterId);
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
        case 'free_move':
          this.room.freeMove(pid, msg.roomId);
          break;
        case 'detective_inspect':
          this.room.detectiveInspect(pid, msg.roomId);
          break;
        case 'play_card':
          this.room.playCard(pid, msg.cardUid, {
            targetPlayerId: msg.targetPlayerId || null,
            targetRoomId: msg.targetRoomId || null
          });
          break;
        case 'respond_reaction':
          this.room.respondReaction(pid, Boolean(msg.counter));
          break;
        case 'cast_vote':
          this.room.castVote(pid, msg.suspectId);
          break;
        case 'end_turn':
          this.room.endTurn(pid);
          break;
        case 'send_emote':
          this.room.sendEmote(pid, msg.emoteId);
          break;
        case 'reset_to_lobby':
          this.room.resetToLobby(pid);
          break;
        default:
          throw new Error('إجراء غير معروف.');
      }

      await this.persistAndSchedule();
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
      await this.persistAndSchedule();
    }
  }

  async alarm() {
    if (!this.room) return;
    this.room.tickTimers();
    if (needsBotAction(this.room)) {
      runBotAction(this.room);
    }
    await this.persistAndSchedule();
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/catalog') {
      return Response.json(
        {
          rooms: ROOMS,
          characters: CHARACTERS,
          cards: CARD_DEFINITIONS,
          emotes: QUICK_EMOTES
        },
        { headers: { 'Cache-Control': 'public, max-age=300' } }
      );
    }

    if (url.pathname === '/api/assets-manifest') {
      return Response.json(assetManifest, {
        headers: { 'Cache-Control': 'public, max-age=300' }
      });
    }

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      for (let i = 0; i < 8; i++) {
        const roomCode = randomCode();
        const stub = ctx.exports.GameRoomDO.getByName(roomCode);
        const check = await stub.fetch('https://do.internal/internal/exists');
        const { exists } = await check.json();
        if (!exists) {
          return Response.json({ roomCode });
        }
      }
      return Response.json({ roomCode: randomCode() });
    }

    if (url.pathname === '/ws') {
      const roomCode = (url.searchParams.get('room') || '').trim().toUpperCase();
      if (!roomCode) {
        return new Response('Missing room code', { status: 400 });
      }
      const stub = ctx.exports.GameRoomDO.getByName(roomCode);
      return stub.fetch(request);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not found', { status: 404 });
  }
};
