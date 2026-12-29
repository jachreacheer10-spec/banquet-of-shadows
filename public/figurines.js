/**
 * رسم وتحريك مجسمات مونوبولي الثمانية بأسلوب الكوميكس الخمسيني (1950s Ink Comic)
 * يشمل: أيقونات SVG عالية التفاصيل للبهو + رسم وتحريك 60fps على Canvas + جسيمات الحركة.
 */

const INK = '#1a1612';
const CREAM = '#fffdf5';

export function figurineSvg(figId, color = '#e9b949') {
  switch (figId) {
    case 'tophat':
      return `<svg viewBox="0 0 64 64">
        <ellipse cx="24" cy="56" rx="6" ry="3.5" fill="${INK}"/>
        <ellipse cx="40" cy="56" rx="6" ry="3.5" fill="${INK}"/>
        <circle cx="32" cy="40" r="11" fill="#f6d5b0" stroke="${INK}" stroke-width="2.5"/>
        <circle cx="28" cy="38" r="2.2" fill="${INK}"/>
        <circle cx="36" cy="38" r="4.2" fill="#cbe0e0" stroke="${INK}" stroke-width="2"/>
        <path d="M21 44 Q27 40 32 44 Q37 40 43 44" fill="none" stroke="${CREAM}" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M21 44 Q27 40 32 44 Q37 40 43 44" fill="none" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/>
        <ellipse cx="32" cy="31" rx="18" ry="4.5" fill="${color}" stroke="${INK}" stroke-width="2.5"/>
        <rect x="20" y="9" width="24" height="22" rx="3" fill="${INK}"/>
        <rect x="20" y="24" width="24" height="5" fill="${color}"/>
      </svg>`;

    case 'scottie':
      return `<svg viewBox="0 0 64 64">
        <path d="M12 36 Q7 29 13 26" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"/>
        <path d="M16 44 L16 28 L25 24 L30 16 L36 22 L49 23 L52 31 L43 36 L44 50 L36 50 L36 42 L24 42 L24 50 L16 50 Z" fill="${color}" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
        <circle cx="39" cy="26" r="3" fill="${CREAM}" stroke="${INK}" stroke-width="1.5"/>
        <circle cx="40" cy="26" r="1.4" fill="${INK}"/>
        <circle cx="51" cy="27" r="2.5" fill="${INK}"/>
        <path d="M26 15 Q34 9 42 16 Z" fill="#e9b949" stroke="${INK}" stroke-width="2"/>
        <rect x="33" y="34" width="9" height="4" rx="2" fill="#446b6a" stroke="${INK}" stroke-width="1.5"/>
      </svg>`;

    case 'roadster':
      return `<svg viewBox="0 0 64 64">
        <path d="M8 38 L15 24 L42 23 L55 34 L55 44 L8 44 Z" fill="${color}" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M21 24 L25 16 L37 16 L40 24 Z" fill="#cbe0e0" stroke="${INK}" stroke-width="2.2"/>
        <circle cx="49" cy="34" r="3.5" fill="#f0c659" stroke="${INK}" stroke-width="2"/>
        <circle cx="33" cy="31" r="3" fill="${CREAM}" stroke="${INK}" stroke-width="1.8"/>
        <circle cx="34" cy="31" r="1.3" fill="${INK}"/>
        <circle cx="19" cy="46" r="7.5" fill="${INK}" stroke="#f0c659" stroke-width="2.5"/>
        <circle cx="19" cy="46" r="2.5" fill="${CREAM}"/>
        <circle cx="44" cy="46" r="7.5" fill="${INK}" stroke="#f0c659" stroke-width="2.5"/>
        <circle cx="44" cy="46" r="2.5" fill="${CREAM}"/>
      </svg>`;

    case 'pocketwatch':
      return `<svg viewBox="0 0 64 64">
        <ellipse cx="24" cy="56" rx="6" ry="3.5" fill="${CREAM}" stroke="${INK}" stroke-width="2"/>
        <ellipse cx="40" cy="56" rx="6" ry="3.5" fill="${CREAM}" stroke="${INK}" stroke-width="2"/>
        <rect x="27" y="5" width="10" height="7" rx="2" fill="${color}" stroke="${INK}" stroke-width="2.2"/>
        <circle cx="19" cy="14" r="5" fill="#c84632" stroke="${INK}" stroke-width="2"/>
        <circle cx="45" cy="14" r="5" fill="#c84632" stroke="${INK}" stroke-width="2"/>
        <circle cx="32" cy="33" r="19" fill="${color}" stroke="${INK}" stroke-width="2.8"/>
        <circle cx="32" cy="33" r="14" fill="${CREAM}" stroke="${INK}" stroke-width="2"/>
        <circle cx="27" cy="29" r="2.2" fill="${INK}"/>
        <circle cx="37" cy="29" r="2.2" fill="${INK}"/>
        <line x1="32" y1="33" x2="32" y2="23" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
        <line x1="32" y1="33" x2="40" y2="37" stroke="#c84632" stroke-width="2.4" stroke-linecap="round"/>
      </svg>`;

    case 'battleship':
      return `<svg viewBox="0 0 64 64">
        <path d="M6 39 L58 39 L49 51 L15 51 Z" fill="${color}" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
        <rect x="19" y="27" width="24" height="12" rx="2" fill="${CREAM}" stroke="${INK}" stroke-width="2.2"/>
        <rect x="26" y="15" width="9" height="12" fill="#c84632" stroke="${INK}" stroke-width="2.2"/>
        <circle cx="26" cy="33" r="2.2" fill="${INK}"/>
        <circle cx="36" cy="33" r="2.2" fill="${INK}"/>
        <line x1="43" y1="31" x2="54" y2="28" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
        <circle cx="33" cy="10" r="3" fill="#e8dcc0" stroke="${INK}" stroke-width="1.5"/>
      </svg>`;

    case 'thimble':
      return `<svg viewBox="0 0 64 64">
        <path d="M32 7 Q42 5 46 14 Q38 16 32 14 Z" fill="#c84632" stroke="${INK}" stroke-width="2"/>
        <ellipse cx="24" cy="56" rx="5.5" ry="3.5" fill="${INK}"/>
        <ellipse cx="40" cy="56" rx="5.5" ry="3.5" fill="${INK}"/>
        <path d="M17 50 L21 19 Q32 11 43 19 L47 50 Z" fill="${color}" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
        <rect x="22" y="24" width="20" height="7" rx="2" fill="${INK}"/>
        <circle cx="27" cy="27.5" r="2" fill="#f0c659"/>
        <circle cx="37" cy="27.5" r="2" fill="#f0c659"/>
        <path d="M21 38 H43 M20 44 H44" stroke="#e9b949" stroke-width="2.2"/>
      </svg>`;

    case 'candelabra':
      return `<svg viewBox="0 0 64 64">
        <path d="M32 19 V51 M21 52 H43" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
        <path d="M16 28 Q16 40 32 40 Q48 40 48 28" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"/>
        <path d="M16 28 Q16 40 32 40 Q48 40 48 28" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
        <rect x="13" y="22" width="6" height="8" fill="${CREAM}" stroke="${INK}" stroke-width="1.8"/>
        <rect x="29" y="15" width="6" height="10" fill="${CREAM}" stroke="${INK}" stroke-width="1.8"/>
        <rect x="45" y="22" width="6" height="8" fill="${CREAM}" stroke="${INK}" stroke-width="1.8"/>
        <path d="M16 14 Q20 19 16 22 Q12 19 16 14 Z" fill="#f0c659" stroke="${INK}" stroke-width="1.5"/>
        <path d="M32 6 Q37 12 32 15 Q27 12 32 6 Z" fill="#c84632" stroke="${INK}" stroke-width="1.5"/>
        <path d="M48 14 Q52 19 48 22 Q44 19 48 14 Z" fill="#f0c659" stroke="${INK}" stroke-width="1.5"/>
      </svg>`;

    case 'vault':
    default:
      return `<svg viewBox="0 0 64 64">
        <ellipse cx="23" cy="56" rx="5.5" ry="3.5" fill="${INK}"/>
        <ellipse cx="41" cy="56" rx="5.5" ry="3.5" fill="${INK}"/>
        <rect x="13" y="13" width="38" height="38" rx="5" fill="${color}" stroke="${INK}" stroke-width="2.8"/>
        <rect x="19" y="19" width="26" height="26" rx="2" fill="#e8dcc0" stroke="${INK}" stroke-width="2"/>
        <rect x="22" y="22" width="20" height="7" rx="2" fill="${INK}"/>
        <circle cx="27" cy="25.5" r="2" fill="#f0c659"/>
        <circle cx="37" cy="25.5" r="2" fill="#f0c659"/>
        <circle cx="32" cy="37" r="6" fill="#e9b949" stroke="${INK}" stroke-width="2.2"/>
        <circle cx="32" cy="37" r="2" fill="${INK}"/>
      </svg>`;
  }
}

function drawFeet(ctx, walkPhase, moving, footColor = INK, gloveBorder = false) {
  const stepA = moving ? Math.sin(walkPhase) * 6 : 0;
  const stepB = moving ? -Math.sin(walkPhase) * 6 : 0;
  const liftA = moving ? Math.max(0, -Math.cos(walkPhase)) * 3.5 : 0;
  const liftB = moving ? Math.max(0, Math.cos(walkPhase)) * 3.5 : 0;

  for (const [ox, oy, lift] of [[-7, 17 + stepA * 0.35, liftA], [7, 17 + stepB * 0.35, liftB]]) {
    ctx.fillStyle = footColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = gloveBorder ? 2 : 1.5;
    ctx.beginPath();
    ctx.ellipse(ox + (ox < 0 ? stepA * 0.45 : stepB * 0.45), oy - lift, 6, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (gloveBorder) ctx.stroke();
  }
}

function drawEyes(ctx, x1, x2, y, timeMs, blinkOffset = 0) {
  const blinking = ((timeMs + blinkOffset) % 3400) < 120;
  if (blinking) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1 - 2.5, y); ctx.lineTo(x1 + 2.5, y);
    ctx.moveTo(x2 - 2.5, y); ctx.lineTo(x2 + 2.5, y);
    ctx.stroke();
    return;
  }
  for (const x of [x1, x2]) {
    ctx.fillStyle = CREAM;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x + 0.8, y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawAnimatedFigurine(ctx, p, fig, rx, ry, walkPhase, timeMs, isLocal, customImg) {
  const moving = Math.hypot(p.vx || 0, p.vy || 0) > 0.05;
  const idleBreath = Math.sin(timeMs * 0.005 + (p.x || 0) * 0.02) * 1.4;
  const bob = !p.alive
    ? Math.sin(timeMs * 0.006) * 5 - 4
    : moving
      ? Math.abs(Math.sin(walkPhase)) * -5.5
      : idleBreath;
  const tilt = moving ? Math.sin(walkPhase) * 0.09 : 0;
  const flip = p.facing === 'left' ? -1 : 1;

  ctx.save();
  if (!p.alive) ctx.globalAlpha = 0.52;

  // ظل المجسم على السجاد
  ctx.fillStyle = 'rgba(26, 22, 18, 0.28)';
  ctx.beginPath();
  ctx.ellipse(rx, ry + 21, 18 - Math.abs(bob) * 0.4, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // هالة خفيفة حول اللاعب المحلي
  if (isLocal) {
    ctx.strokeStyle = 'rgba(233, 185, 73, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(rx, ry + 21, 22, 8.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.translate(rx, ry + bob);
  ctx.scale(flip, 1);
  ctx.rotate(tilt);

  if (customImg && customImg.complete && customImg.naturalWidth > 0) {
    drawFeet(ctx, walkPhase, moving, INK, false);
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fillStyle = CREAM;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = isLocal ? '#e9b949' : INK;
    ctx.stroke();
    ctx.clip();
    ctx.drawImage(customImg, -22, -22, 44, 44);
    ctx.restore();
    return;
  }

  const c = fig.color;
  switch (p.figurineId) {
    case 'tophat': {
      drawFeet(ctx, walkPhase, moving, INK);
      // وجه نبيل
      ctx.fillStyle = '#f5d2ab';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 5, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawEyes(ctx, -3.5, 4.5, 3, timeMs, 100);
      // عدسة عين ذهبية
      ctx.strokeStyle = '#e9b949';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(4.5, 3, 4.5, 0, Math.PI * 2); ctx.stroke();
      // شارب أبيض متحرك
      const twitch = moving ? Math.sin(walkPhase * 2) * 1.2 : 0;
      ctx.strokeStyle = CREAM;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-9, 10 + twitch); ctx.quadraticCurveTo(-4, 6, 0, 9);
      ctx.quadraticCurveTo(4, 6, 9, 10 - twitch);
      ctx.stroke();
      // القبعة الطويلة
      ctx.fillStyle = c;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(0, -5, 18, 4.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.fillRect(-11, -24, 22, 19);
      ctx.fillStyle = c;
      ctx.fillRect(-11, -10, 22, 4.5);
      break;
    }

    case 'scottie': {
      // ذيل يهتز باستمرار
      const wag = Math.sin(timeMs * (moving ? 0.028 : 0.012)) * 5;
      ctx.strokeStyle = c;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-14, 7);
      ctx.quadraticCurveTo(-22, -2 + wag, -18, -7 + wag);
      ctx.stroke();
      drawFeet(ctx, walkPhase, moving, c, true);
      // جسم الكلب
      ctx.fillStyle = c;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(-15, -5, 25, 18, 7);
      ctx.fill();
      ctx.stroke();
      // رأس وأنف
      ctx.beginPath();
      ctx.roundRect(0, -16, 19, 16, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(19, -9, 3, 0, Math.PI * 2); ctx.fill();
      drawEyes(ctx, 7, 13, -10, timeMs, 400);
      // قبعة المحقق
      ctx.fillStyle = '#e9b949';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(8, -17, 10, 3.5, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'roadster': {
      // جسم السيارة
      ctx.fillStyle = c;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-22, 10);
      ctx.lineTo(-18, -5);
      ctx.lineTo(8, -6);
      ctx.lineTo(22, 3);
      ctx.lineTo(22, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // زجاج أمامي
      ctx.fillStyle = '#cbe0e0';
      ctx.fillRect(-10, -13, 13, 8);
      ctx.strokeRect(-10, -13, 13, 8);
      drawEyes(ctx, 1, 7, -1, timeMs, 700);
      // ضوء أمامي
      ctx.fillStyle = '#f0c659';
      ctx.beginPath(); ctx.arc(21, 5, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // العجلات الدوارة
      const wheelRot = moving ? walkPhase * 1.4 : 0;
      for (const wx of [-12, 12]) {
        ctx.save();
        ctx.translate(wx, 14);
        ctx.rotate(wheelRot);
        ctx.fillStyle = INK;
        ctx.strokeStyle = '#f0c659';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = CREAM;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.moveTo(0, -4); ctx.lineTo(0, 4); ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'pocketwatch': {
      drawFeet(ctx, walkPhase, moving, CREAM, true);
      // أجراس الساعة تهتز عند الحركة
      const bellJiggle = moving ? Math.sin(walkPhase * 2) * 2 : 0;
      ctx.fillStyle = '#c84632';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(-13, -15 + bellJiggle, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(13, -15 - bellJiggle, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = c;
      ctx.fillRect(-4, -23, 8, 6);
      ctx.strokeRect(-4, -23, 8, 6);
      // قرص الساعة
      ctx.fillStyle = c;
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = CREAM;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      drawEyes(ctx, -4.5, 4.5, -4, timeMs, 950);
      // عقارب الساعة تدور
      const handA = timeMs * 0.004;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(0, 1); ctx.lineTo(Math.cos(handA) * 8, 1 + Math.sin(handA) * 8); ctx.stroke();
      ctx.strokeStyle = '#c84632';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(0, 1); ctx.lineTo(Math.cos(-handA * 0.4) * 6, 1 + Math.sin(-handA * 0.4) * 6); ctx.stroke();
      break;
    }

    case 'battleship': {
      const waveRock = Math.sin(timeMs * 0.008) * 0.06;
      ctx.rotate(waveRock);
      // بدن السفينة
      ctx.fillStyle = c;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-24, 5);
      ctx.lineTo(24, 5);
      ctx.lineTo(17, 17);
      ctx.lineTo(-17, 17);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // قمرة القيادة
      ctx.fillStyle = CREAM;
      ctx.fillRect(-12, -7, 22, 12);
      ctx.strokeRect(-12, -7, 22, 12);
      drawEyes(ctx, -4, 4, -2, timeMs, 1200);
      // مدفع
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(10, -1); ctx.lineTo(21, -4); ctx.stroke();
      // مدخنة
      ctx.fillStyle = '#c84632';
      ctx.lineWidth = 2;
      ctx.fillRect(-6, -17, 8, 10);
      ctx.strokeRect(-6, -17, 8, 10);
      break;
    }

    case 'thimble': {
      drawFeet(ctx, walkPhase, moving, INK);
      // ريشة الخوذة ترفرف
      const plumeBounce = moving ? Math.sin(walkPhase * 2) * 2.5 : Math.sin(timeMs * 0.005);
      ctx.fillStyle = '#c84632';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-2, -19);
      ctx.quadraticCurveTo(-15, -26 + plumeBounce, -18, -15 + plumeBounce);
      ctx.quadraticCurveTo(-8, -14, -2, -16);
      ctx.fill();
      ctx.stroke();
      // الخوذة
      ctx.fillStyle = c;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-14, 14);
      ctx.lineTo(-11, -11);
      ctx.quadraticCurveTo(0, -21, 11, -11);
      ctx.lineTo(14, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // قناع العيون
      ctx.fillStyle = INK;
      ctx.fillRect(-9, -6, 18, 6);
      ctx.fillStyle = '#f0c659';
      ctx.beginPath(); ctx.arc(-4, -3, 2, 0, Math.PI * 2); ctx.arc(4, -3, 2, 0, Math.PI * 2); ctx.fill();
      break;
    }

    case 'candelabra': {
      drawFeet(ctx, walkPhase, moving, INK);
      // قاعدة وأذرع الشمعدان
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, 14); ctx.moveTo(-10, 14); ctx.lineTo(10, 14); ctx.stroke();
      ctx.strokeStyle = c;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-14, -4); ctx.quadraticCurveTo(-14, 6, 0, 6); ctx.quadraticCurveTo(14, 6, 14, -4); ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      // الشموع
      for (const [cx, cy] of [[-14, -12], [0, -17], [14, -12]]) {
        ctx.fillStyle = CREAM;
        ctx.fillRect(cx - 3, cy, 6, 9);
        ctx.strokeRect(cx - 3, cy, 6, 9);
        // لهب راقص
        const fSway = Math.sin(timeMs * 0.018 + cx) * 2;
        ctx.fillStyle = cx === 0 ? '#c84632' : '#f0c659';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 9);
        ctx.quadraticCurveTo(cx + 4 + fSway, cy - 3, cx, cy);
        ctx.quadraticCurveTo(cx - 4 + fSway, cy - 3, cx, cy - 9);
        ctx.fill();
        ctx.stroke();
      }
      drawEyes(ctx, -3.5, 3.5, 3, timeMs, 1600);
      break;
    }

    case 'vault':
    default: {
      drawFeet(ctx, walkPhase, moving, INK);
      ctx.fillStyle = c;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.roundRect(-17, -17, 34, 32, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8dcc0';
      ctx.lineWidth = 1.8;
      ctx.fillRect(-12, -12, 24, 22);
      ctx.strokeRect(-12, -12, 24, 22);
      // فتحة عيون متلصصة
      ctx.fillStyle = INK;
      ctx.fillRect(-10, -10, 20, 6);
      ctx.fillStyle = '#f0c659';
      ctx.beginPath(); ctx.arc(-4, -7, 1.8, 0, Math.PI * 2); ctx.arc(4, -7, 1.8, 0, Math.PI * 2); ctx.fill();
      // عجلة القفل الدوارة
      const dialRot = moving ? walkPhase : timeMs * 0.001;
      ctx.save();
      ctx.translate(0, 3);
      ctx.rotate(dialRot);
      ctx.fillStyle = '#e9b949';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.stroke();
      ctx.restore();
      break;
    }
  }

  ctx.restore();
}

export class ParticleSystem {
  constructor() {
    this.items = [];
  }

  spawnDust(x, y, color = '#f3ebd4') {
    if (this.items.length > 80) return;
    this.items.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y + 16 + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 0.8,
      vy: -0.4 - Math.random() * 0.6,
      r: 3 + Math.random() * 3.5,
      life: 1,
      color
    });
  }

  updateAndDraw(ctx) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const pt = this.items[i];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.life -= 0.045;
      if (pt.life <= 0) {
        this.items.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = pt.life * 0.8;
      ctx.fillStyle = pt.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * pt.life, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}
