import { QUICK_EMOTES, STATIONS, TASKS, VENTS } from './constants.js';
import { dist } from './engine.js';

const NAV_NODES = {
  grand_hall: { x: 800, y: 500, links: ['gh_west', 'gh_east', 'gh_top', 'gh_bot'] },
  gh_west: { x: 530, y: 500, links: ['grand_hall', 'west_hall'] },
  gh_east: { x: 1070, y: 500, links: ['grand_hall', 'east_hall'] },
  gh_top: { x: 800, y: 340, links: ['grand_hall', 'clocktower'] },
  gh_bot: { x: 800, y: 660, links: ['grand_hall', 'gallery'] },

  west_hall: { x: 240, y: 500, links: ['gh_west', 'lib_bot', 'cellar_top'] },
  east_hall: { x: 1360, y: 500, links: ['gh_east', 'bal_bot', 'kitchen_top'] },
  gallery: { x: 800, y: 800, links: ['gh_bot', 'cellar_right', 'kitchen_left'] },

  lib_bot: { x: 240, y: 380, links: ['west_hall', 'library'] },
  lib_right: { x: 440, y: 230, links: ['library', 'corridor_nw'] },
  library: { x: 260, y: 210, links: ['lib_bot', 'lib_right'] },
  corridor_nw: { x: 500, y: 220, links: ['lib_right', 'clock_left'] },

  clock_left: { x: 560, y: 210, links: ['corridor_nw', 'clocktower'] },
  clock_right: { x: 1040, y: 210, links: ['clocktower', 'corridor_ne'] },
  clocktower: { x: 800, y: 200, links: ['gh_top', 'clock_left', 'clock_right'] },
  corridor_ne: { x: 1100, y: 220, links: ['clock_right', 'bal_left'] },

  bal_left: { x: 1160, y: 230, links: ['corridor_ne', 'balcony'] },
  bal_bot: { x: 1360, y: 380, links: ['east_hall', 'balcony'] },
  balcony: { x: 1360, y: 210, links: ['bal_left', 'bal_bot'] },

  cellar_top: { x: 240, y: 620, links: ['west_hall', 'cellar'] },
  cellar_right: { x: 480, y: 790, links: ['gallery', 'cellar'] },
  cellar: { x: 240, y: 790, links: ['cellar_top', 'cellar_right'] },

  kitchen_top: { x: 1360, y: 620, links: ['east_hall', 'kitchen'] },
  kitchen_left: { x: 1120, y: 790, links: ['gallery', 'kitchen'] },
  kitchen: { x: 1340, y: 790, links: ['kitchen_top', 'kitchen_left'] }
};

function nearestNavNode(x, y) {
  let bestId = 'grand_hall';
  let bestD = Infinity;
  for (const [id, n] of Object.entries(NAV_NODES)) {
    const d = dist(x, y, n.x, n.y);
    if (d < bestD) {
      bestD = d;
      bestId = id;
    }
  }
  return bestId;
}

function bfsPath(startId, goalId) {
  if (startId === goalId) return [startId];
  const queue = [[startId]];
  const visited = new Set([startId]);
  while (queue.length > 0) {
    const path = queue.shift();
    const tail = path[path.length - 1];
    for (const next of NAV_NODES[tail].links) {
      if (next === goalId) return [...path, next];
      if (!visited.has(next)) {
        visited.add(next);
        queue.push([...path, next]);
      }
    }
  }
  return [startId];
}

function steerBotToward(room, bot, goalX, goalY, now) {
  if (!bot.ai) bot.ai = {};
  if (!bot.alive) {
    // الأشباح تطير مباشرة نحو الهدف
    const d = dist(bot.x, bot.y, goalX, goalY);
    if (d < 14) {
      room.setVelocity(bot.id, 0, 0);
      return true;
    }
    room.setVelocity(bot.id, (goalX - bot.x) / d, (goalY - bot.y) / d);
    return false;
  }

  if (dist(bot.x, bot.y, goalX, goalY) < 42) {
    room.setVelocity(bot.id, 0, 0);
    return true;
  }

  // إذا كنا في نفس الغرفة/الممر المباشر أو قريبين بدون جدار
  const startNode = nearestNavNode(bot.x, bot.y);
  const goalNode = nearestNavNode(goalX, goalY);

  if (startNode === goalNode) {
    const d = dist(bot.x, bot.y, goalX, goalY);
    room.setVelocity(bot.id, (goalX - bot.x) / d, (goalY - bot.y) / d);
    return false;
  }

  const path = bfsPath(startNode, goalNode);
  const wpId = path.length > 1 ? path[1] : goalNode;
  const wp = NAV_NODES[wpId];

  // إذا اقتربنا من العقدة الحالية فتقدم للتالية
  const target = dist(bot.x, bot.y, NAV_NODES[startNode].x, NAV_NODES[startNode].y) > 45 && path.length > 1
    ? (dist(bot.x, bot.y, wp.x, wp.y) < dist(bot.x, bot.y, NAV_NODES[startNode].x, NAV_NODES[startNode].y) ? wp : NAV_NODES[startNode])
    : wp;

  // كسر التعليق إن ثبت البوت
  if (bot.ai.lastX !== undefined && Math.abs(bot.x - bot.ai.lastX) < 1 && Math.abs(bot.y - bot.ai.lastY) < 1 && now - (bot.ai.lastCheckAt || 0) > 1200) {
    bot.ai.unstuckUntil = now + 500;
    bot.ai.unstuckVx = (Math.random() - 0.5) * 2;
    bot.ai.unstuckVy = (Math.random() - 0.5) * 2;
  }
  if (now - (bot.ai.lastCheckAt || 0) > 1200) {
    bot.ai.lastX = bot.x;
    bot.ai.lastY = bot.y;
    bot.ai.lastCheckAt = now;
  }

  if ((bot.ai.unstuckUntil || 0) > now) {
    room.setVelocity(bot.id, bot.ai.unstuckVx, bot.ai.unstuckVy);
    return false;
  }

  const d = dist(bot.x, bot.y, target.x, target.y) || 1;
  room.setVelocity(bot.id, (target.x - bot.x) / d, (target.y - bot.y) / d);
  return false;
}

const BOT_CHAT_LINES = [
  'كنت أُنجز مهمتي في المكتبة!',
  'رأيت شخصاً يتسلل قرب المطبخ!',
  'أين كان الجميع عندما انطفأت الشموع؟',
  'أشعر أن أحدكم يتظاهر بالمهام...',
  'دعونا نتحقق من سجل القبو في الجولة القادمة.'
];

export function runBotsTick(room, now = Date.now()) {
  let changed = false;

  if (room.phase === 'meeting' && room.meeting) {
    for (const bot of room.players) {
      if (!bot.isBot || !bot.alive) continue;
      if (!bot.ai) bot.ai = {};

      if (!bot.ai.chattedInMeeting && Math.random() < 0.05) {
        bot.ai.chattedInMeeting = true;
        room.sendMeetingChat(bot.id, BOT_CHAT_LINES[Math.floor(Math.random() * BOT_CHAT_LINES.length)]);
        changed = true;
      }

      if (!room.meeting.votes[bot.id]) {
        if (!bot.ai.voteAt) {
          bot.ai.voteAt = now + 2200 + Math.random() * 4500;
        }
        if (now >= bot.ai.voteAt) {
          const aliveOthers = room.players.filter((p) => p.alive && p.id !== bot.id);
          let choice = 'skip';
          if (bot.role === 'thief' || bot.role === 'accomplice') {
            const innocents = aliveOthers.filter((p) => p.role !== 'thief' && p.role !== 'accomplice');
            if (innocents.length > 0 && Math.random() < 0.7) {
              choice = innocents[Math.floor(Math.random() * innocents.length)].id;
            }
          } else if (bot.role === 'jester') {
            choice = Math.random() < 0.6 ? bot.id : 'skip';
          } else if (bot.ai.suspectId && aliveOthers.some((p) => p.id === bot.ai.suspectId)) {
            choice = bot.ai.suspectId;
          } else if (aliveOthers.length > 0 && Math.random() < 0.35) {
            choice = aliveOthers[Math.floor(Math.random() * aliveOthers.length)].id;
          }
          bot.ai.voteAt = null;
          bot.ai.chattedInMeeting = false;
          room.castVote(bot.id, choice);
          changed = true;
          if (room.phase !== 'meeting') break;
        }
      }
    }
    return changed;
  }

  if (room.phase !== 'playing') return false;

  for (const bot of room.players) {
    if (!bot.isBot) continue;
    if (!bot.ai) bot.ai = {};

    // اللص أو الشريك
    if (bot.role === 'thief' || bot.role === 'accomplice') {
      if (!bot.alive) {
        room.setVelocity(bot.id, 0, 0);
        continue;
      }

      // محاولة تخريب أحياناً
      if (now >= bot.sabotageCooldownUntil && Math.random() < 0.04) {
        const kinds = ['blackout', 'doors', 'forge'];
        try {
          room.triggerSabotage(bot.id, kinds[Math.floor(Math.random() * kinds.length)]);
          changed = true;
        } catch { /* ignore */ }
      }

      // البحث عن ضحية معزولة
      const targets = room.players.filter(
        (p) => p.alive && p.role !== 'thief' && p.role !== 'accomplice'
      );
      if (targets.length > 0 && now >= bot.strikeCooldownUntil) {
        const isolated = targets.find((t) => {
          const witnesses = room.players.filter(
            (w) => w.id !== bot.id && w.id !== t.id && w.alive && dist(w.x, w.y, t.x, t.y) < 270
          );
          return witnesses.length === 0;
        });

        if (isolated) {
          if (dist(bot.x, bot.y, isolated.x, isolated.y) <= 110) {
            try {
              room.strikePlayer(bot.id, isolated.id);
              changed = true;
              // هروب فوري نحو فتحة أو غرفة أخرى
              const nearVent = VENTS.find((v) => dist(bot.x, bot.y, v.x, v.y) <= 105);
              if (nearVent) room.useVent(bot.id);
              bot.ai.roamTarget = null;
            } catch { /* ignore */ }
            continue;
          }
          steerBotToward(room, bot, isolated.x, isolated.y, now);
          continue;
        }
      }

      // تجوّل تمويهي قرب محطات المهام
      if (!bot.ai.roamTarget || now >= (bot.ai.roamUntil || 0)) {
        const t = TASKS[Math.floor(Math.random() * TASKS.length)];
        bot.ai.roamTarget = { x: t.x, y: t.y };
        bot.ai.roamUntil = now + 5000 + Math.random() * 4000;
      }
      steerBotToward(room, bot, bot.ai.roamTarget.x, bot.ai.roamTarget.y, now);
      continue;
    }

    // المحقق والضيوف والمضلل
    if (bot.alive && (bot.role === 'guest' || bot.role === 'detective')) {
      // الإبلاغ عن جثة قريبة
      const nearBody = room.bodies.find((b) => !b.reported && dist(bot.x, bot.y, b.x, b.y) <= 125);
      if (nearBody) {
        try {
          room.reportOrBell(bot.id);
          return true;
        } catch { /* ignore */ }
      }

      // المحقق يفحص لاعباً قريباً
      if (bot.role === 'detective' && now >= bot.inspectCooldownUntil) {
        const nearPlayer = room.players.find(
          (p) => p.id !== bot.id && p.alive && dist(bot.x, bot.y, p.x, p.y) <= 125
        );
        if (nearPlayer) {
          try {
            room.detectiveScan(bot.id, nearPlayer.id);
            if (nearPlayer.role === 'thief' || nearPlayer.role === 'accomplice') {
              bot.ai.suspectId = nearPlayer.id;
            }
            changed = true;
          } catch { /* ignore */ }
        }
      }

      // إصلاح الشموع عند الانطفاء
      if (room.blackoutUntil > now) {
        const sw = STATIONS.find((s) => s.id === 'power_switch');
        const arrived = steerBotToward(room, bot, sw.x, sw.y, now);
        if (arrived) {
          try {
            room.fixLights(bot.id);
            changed = true;
          } catch { /* ignore */ }
        }
        continue;
      }
    }

    // تنفيذ المهام (للضيوف والمحقق، حتى لو تحولوا لأشباح!)
    if (bot.role === 'guest' || bot.role === 'detective') {
      const nextSlot = bot.tasks.find((t) => !t.done);
      if (nextSlot) {
        const taskDef = TASKS.find((t) => t.id === nextSlot.id);
        const arrived = steerBotToward(room, bot, taskDef.x, taskDef.y, now);
        if (arrived) {
          if (!bot.ai.taskReadyAt) {
            bot.ai.taskReadyAt = now + 2200;
          } else if (now >= bot.ai.taskReadyAt) {
            bot.ai.taskReadyAt = null;
            try {
              room.completeTask(bot.id, nextSlot.id);
              changed = true;
              if (room.phase === 'ended') return true;
            } catch { /* ignore */ }
          }
        } else {
          bot.ai.taskReadyAt = null;
        }
        continue;
      }
    }

    // المُضَلِّل (أو ضيف أنهى مهامه): التجول قرب الفتحات أو المحطات
    if (!bot.ai.roamTarget || now >= (bot.ai.roamUntil || 0)) {
      const pool = bot.role === 'jester' ? VENTS : TASKS;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      bot.ai.roamTarget = { x: pick.x, y: pick.y };
      bot.ai.roamUntil = now + 4500 + Math.random() * 4000;
    }
    steerBotToward(room, bot, bot.ai.roamTarget.x, bot.ai.roamTarget.y, now);

    if (Math.random() < 0.008) {
      const emote = QUICK_EMOTES[Math.floor(Math.random() * QUICK_EMOTES.length)];
      if (emote) room.sendEmote(bot.id, emote.id);
    }
  }

  return changed;
}
