import { CARD_MAP, QUICK_EMOTES, ROOM_MAP, ROOMS } from './constants.js';

function pickRandom(arr) {
  if (!arr || arr.length === 0) return null;
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * إيجاد أقرب خطوة تالية نحو غرفة مستهدفة عبر البحث بالعرض (BFS).
 */
function findNextStepToward(startRoomId, goalRoomId, reachableRooms) {
  if (!goalRoomId || startRoomId === goalRoomId) return null;
  if (reachableRooms.includes(goalRoomId)) return goalRoomId;

  const queue = [[startRoomId]];
  const visited = new Set([startRoomId]);

  while (queue.length > 0) {
    const path = queue.shift();
    const last = path[path.length - 1];
    if (last === goalRoomId && path.length > 1) {
      const nextStep = path[1];
      if (reachableRooms.includes(nextStep)) return nextStep;
    }
    for (const neighbor of ROOM_MAP[last].neighbors) {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push([...path, neighbor]);
      }
    }
  }
  return pickRandom(reachableRooms);
}

/**
 * تنفيذ دور البوت الحالي خطوة بخطوة.
 */
export function runBotAction(room) {
  if (room.phase === 'reaction' && room.pendingReaction) {
    const pr = room.pendingReaction;
    let acted = false;
    for (const botId of pr.eligibleIds) {
      if (pr.passedIds.includes(botId)) continue;
      const bot = room.getPlayer(botId);
      if (!bot || !bot.isBot) continue;

      const isTargeted = pr.targetPlayerId === bot.id;
      const shouldCounter =
        (bot.role === 'thief' && (isTargeted || pr.cardInstance.id === 'detective_instinct')) ||
        (bot.role !== 'thief' && Math.random() < 0.25);

      room.respondReaction(bot.id, shouldCounter);
      acted = true;
      if (room.phase !== 'reaction') break;
    }
    return acted;
  }

  if (room.phase === 'voting' && room.voting) {
    let acted = false;
    for (const p of room.players) {
      if (!p.isBot || p.silencedAccomplice || room.voting.votes[p.id]) continue;

      const candidates = room.players.filter(
        (other) => other.id !== p.id && !other.cleared && !other.silencedAccomplice
      );
      let choice = 'skip';

      if (p.role === 'thief' || p.role === 'accomplice') {
        const innocents = candidates.filter((c) => c.role !== 'thief' && c.role !== 'accomplice');
        const target = pickRandom(innocents);
        if (target && (room.voting.isFinalTrial || Math.random() < 0.75)) {
          choice = target.id;
        }
      } else if (p.role === 'jester') {
        choice = Math.random() < 0.65 ? p.id : 'skip';
      } else {
        // المشتبه بهم الذين زاروا الشرفة أو غرف الختم
        const suspicious = candidates.filter((c) =>
          c.room === 'balcony' || c.roomHistory.some((h) => ['library', 'kitchen', 'cellar'].includes(h.roomId))
        );
        if (room.voting.isFinalTrial || Math.random() < 0.65) {
          choice = (pickRandom(suspicious) || pickRandom(candidates))?.id || 'skip';
        }
      }

      room.castVote(p.id, choice);
      acted = true;
      if (room.phase !== 'voting') break;
    }
    return acted;
  }

  if (room.phase !== 'playing') return false;
  const bot = room.getCurrentPlayer();
  if (!bot || !bot.isBot) return false;

  // 1. قدرة المحقق الصامت
  if (bot.role === 'detective' && bot.detectiveCharges > 0 && Math.random() < 0.6) {
    const outerRooms = ROOMS.filter((r) => r.id !== 'grand_hall').map((r) => r.id);
    const targetRoom = pickRandom(outerRooms);
    if (targetRoom) {
      room.detectiveInspect(bot.id, targetRoom);
    }
  }

  // 2. الحركة المجانية
  if (!bot.movedThisTurn && !bot.confused) {
    const reachable = room.getReachableRooms(bot);
    if (reachable.length > 0) {
      let targetRoom = null;
      if (bot.role === 'thief') {
        if (!room.sealCarried && room.sealRoom) {
          targetRoom = findNextStepToward(bot.room, room.sealRoom, reachable);
        } else if (room.round >= room.getEscapeUnlockRound() - 1) {
          targetRoom = findNextStepToward(bot.room, 'balcony', reachable);
        } else {
          targetRoom = pickRandom(reachable);
        }
      } else if (bot.role === 'jester') {
        const suspRooms = reachable.filter((r) => ['balcony', 'library', 'kitchen', 'cellar'].includes(r));
        targetRoom = pickRandom(suspRooms) || pickRandom(reachable);
      } else if (bot.role === 'guest' && !bot.objectiveDone && bot.objectiveRoom) {
        targetRoom = findNextStepToward(bot.room, bot.objectiveRoom, reachable);
      } else {
        targetRoom = pickRandom(reachable);
      }

      if (targetRoom) {
        room.freeMove(bot.id, targetRoom);
        if (room.phase === 'ended') return true;
      }
    }
  }

  // 3. لعب ورقة واحدة مناسبة
  if (!bot.playedThisTurn && bot.hand.length > 0) {
    const playable = bot.hand.filter((c) => {
      const def = CARD_MAP[c.id];
      if (def.targetType === 'reaction') return false;
      if (bot.silencedAccomplice && def.category === 'purple') return false;
      if (c.id === 'royal_accusation' && room.round < 3) return false;
      if (def.targetType === 'nearby_player') {
        return room.players.some(
          (other) =>
            other.id !== bot.id &&
            (other.room === bot.room || ROOM_MAP[bot.room].neighbors.includes(other.room))
        );
      }
      return true;
    });

    if (playable.length > 0 && Math.random() < 0.85) {
      let chosenCard = pickRandom(playable);

      // اللص يفضل الممر السري للوصول لغرفة الختم أو الشرفة
      if (bot.role === 'thief') {
        const passage = playable.find((c) => c.id === 'secret_passage');
        if (passage && !room.sealCarried && room.sealRoom) {
          chosenCard = passage;
        } else if (passage && room.sealCarried && room.round >= room.getEscapeUnlockRound()) {
          chosenCard = passage;
        }
      }

      const def = CARD_MAP[chosenCard.id];
      let targetRoomId = null;
      let targetPlayerId = null;

      if (def.targetType === 'room') {
        if (chosenCard.id === 'secret_passage' && bot.role === 'thief') {
          if (!room.sealCarried && room.sealRoom) targetRoomId = room.sealRoom;
          else if (room.sealCarried && room.round >= room.getEscapeUnlockRound()) targetRoomId = 'balcony';
        }
        if (!targetRoomId) {
          targetRoomId = pickRandom(ROOMS.filter((r) => r.id !== bot.room).map((r) => r.id));
        }
      } else if (def.targetType === 'other_player') {
        const others = room.players.filter((p) => p.id !== bot.id);
        targetPlayerId = pickRandom(others)?.id || null;
      } else if (def.targetType === 'nearby_player') {
        const nearby = room.players.filter(
          (p) =>
            p.id !== bot.id &&
            (p.room === bot.room || ROOM_MAP[bot.room].neighbors.includes(p.room))
        );
        targetPlayerId = pickRandom(nearby)?.id || null;
      }

      room.playCard(bot.id, chosenCard.uid, { targetPlayerId, targetRoomId });
      if (room.phase !== 'playing') return true;
    }
  }

  // تعبير سريع أحياناً لإضفاء حيوية
  if (Math.random() < 0.18) {
    const emote = pickRandom(QUICK_EMOTES);
    if (emote) room.sendEmote(bot.id, emote.id);
  }

  // 4. إنهاء الدور
  if (room.phase === 'playing' && room.getCurrentPlayer()?.id === bot.id) {
    room.endTurn(bot.id);
  }
  return true;
}
