/**
 * ثوابت لعبة "مأدبة الظلال — نسخة الشخصيات الحية"
 * خريطة القصر (1600×1000)، مجسمات مونوبولي الكلاسيكية، المهام، الفتحات السرية، والأدوار.
 */

export const WORLD_WIDTH = 1600;
export const WORLD_HEIGHT = 1000;
export const PLAYER_RADIUS = 22;
export const PLAYER_SPEED = 245; // بكسل/ثانية
export const GHOST_SPEED = 310;

export const ROOMS = [
  { id: 'library', name: 'المكتبة', x: 40, y: 40, w: 400, h: 340, color: '#e6d8b5', icon: '📚' },
  { id: 'clocktower', name: 'برج الساعة', x: 560, y: 40, w: 480, h: 300, color: '#d7dfe0', icon: '🕰️' },
  { id: 'balcony', name: 'الشرفة السرية', x: 1160, y: 40, w: 400, h: 340, color: '#dbe3eb', icon: '🌙' },
  { id: 'grand_hall', name: 'القاعة الكبرى', x: 540, y: 340, w: 520, h: 320, color: '#f0dfba', icon: '🕯️' },
  { id: 'cellar', name: 'القبو', x: 40, y: 620, w: 440, h: 340, color: '#dfd0c4', icon: '🗝️' },
  { id: 'kitchen', name: 'المطبخ', x: 1120, y: 620, w: 440, h: 340, color: '#edd6ca', icon: '🍷' },
  { id: 'gallery', name: 'الرواق الجنوبي', x: 480, y: 660, w: 640, h: 300, color: '#e8dec6', icon: '🖼️' },
  { id: 'west_hall', name: 'الممر الغربي', x: 40, y: 380, w: 500, h: 240, color: '#ede3cb', icon: '🚪' },
  { id: 'east_hall', name: 'الممر الشرقي', x: 1060, y: 380, w: 500, h: 240, color: '#ede3cb', icon: '🚪' }
];

export const ROOM_MAP = Object.fromEntries(ROOMS.map((r) => [r.id, r]));

// الجدران الصلبة داخل القصر (عرض/ارتفاع 20 بكسل مع فتحات أبواب >= 100px)
export const WALLS = [
  // حدود القصر الخارجية
  { x: 20, y: 20, w: 1560, h: 20 },
  { x: 20, y: 960, w: 1560, h: 20 },
  { x: 20, y: 40, w: 20, h: 920 },
  { x: 1560, y: 40, w: 20, h: 920 },

  // المكتبة (40..440, 40..380) — باب يمين (180..280) وباب سفلي (190..290)
  { x: 430, y: 40, w: 20, h: 140 },
  { x: 430, y: 280, w: 20, h: 100 },
  { x: 40, y: 370, w: 150, h: 20 },
  { x: 290, y: 370, w: 160, h: 20 },

  // برج الساعة (560..1040, 40..340) — باب يسار (160..260)، باب يمين (160..260)، باب سفلي (750..850)
  { x: 550, y: 40, w: 20, h: 120 },
  { x: 550, y: 260, w: 20, h: 80 },
  { x: 1030, y: 40, w: 20, h: 120 },
  { x: 1030, y: 260, w: 20, h: 80 },
  { x: 550, y: 330, w: 200, h: 20 },
  { x: 850, y: 330, w: 200, h: 20 },

  // الشرفة السرية (1160..1560, 40..380) — باب يسار (180..280) وباب سفلي (1310..1410)
  { x: 1150, y: 40, w: 20, h: 140 },
  { x: 1150, y: 280, w: 20, h: 100 },
  { x: 1150, y: 370, w: 160, h: 20 },
  { x: 1410, y: 370, w: 150, h: 20 },

  // القاعة الكبرى (540..1060, 340..660) — باب يسار (450..550)، باب يمين (450..550)، باب سفلي (750..850)
  { x: 530, y: 340, w: 20, h: 110 },
  { x: 530, y: 550, w: 20, h: 110 },
  { x: 1050, y: 340, w: 20, h: 110 },
  { x: 1050, y: 550, w: 20, h: 110 },
  { x: 530, y: 650, w: 220, h: 20 },
  { x: 850, y: 650, w: 220, h: 20 },

  // القبو (40..480, 620..960) — باب علوي (190..290) وباب يمين (740..840)
  { x: 40, y: 610, w: 150, h: 20 },
  { x: 290, y: 610, w: 200, h: 20 },
  { x: 470, y: 620, w: 20, h: 120 },
  { x: 470, y: 840, w: 20, h: 120 },

  // المطبخ (1120..1560, 620..960) — باب علوي (1310..1410) وباب يسار (740..840)
  { x: 1110, y: 610, w: 200, h: 20 },
  { x: 1410, y: 610, w: 150, h: 20 },
  { x: 1110, y: 620, w: 20, h: 120 },
  { x: 1110, y: 840, w: 20, h: 120 }
];

// أبواب قابلة للإغلاق المؤقت (يغلقها اللص لـ 10 ثوانٍ)
export const DOORS = [
  { id: 'door_lib_right', roomId: 'library', x: 430, y: 180, w: 20, h: 100 },
  { id: 'door_lib_bot', roomId: 'library', x: 190, y: 370, w: 100, h: 20 },
  { id: 'door_clock_bot', roomId: 'clocktower', x: 750, y: 330, w: 100, h: 20 },
  { id: 'door_bal_left', roomId: 'balcony', x: 1150, y: 180, w: 20, h: 100 },
  { id: 'door_cellar_top', roomId: 'cellar', x: 190, y: 610, w: 100, h: 20 },
  { id: 'door_kitchen_top', roomId: 'kitchen', x: 1310, y: 610, w: 100, h: 20 }
];

// الفتحات السرية (يتسلل منها اللص وشريكه)
export const VENTS = [
  { id: 'vent_lib', roomId: 'library', x: 95, y: 95, targetId: 'vent_cellar', label: 'فتحة المكتبة' },
  { id: 'vent_cellar', roomId: 'cellar', x: 95, y: 700, targetId: 'vent_lib', label: 'فتحة القبو' },
  { id: 'vent_balcony', roomId: 'balcony', x: 1505, y: 95, targetId: 'vent_kitchen', label: 'فتحة الشرفة' },
  { id: 'vent_kitchen', roomId: 'kitchen', x: 1505, y: 905, targetId: 'vent_balcony', label: 'فتحة المطبخ' }
];

// نقاط التفاعل الثابتة
export const STATIONS = [
  { id: 'bell', type: 'bell', roomId: 'grand_hall', x: 800, y: 495, label: 'جرس الطوارئ 🔔' },
  { id: 'power_switch', type: 'power_switch', roomId: 'clocktower', x: 800, y: 115, label: 'قاطع الشموع 💡' },
  { id: 'ledger', type: 'ledger', roomId: 'cellar', x: 155, y: 885, label: 'سجل المراقبة 📜' }
];

// محطات المهام المصغرة بأسلوب ألغاز الكوميكس
export const TASKS = [
  { id: 'task_books', roomId: 'library', x: 260, y: 120, name: 'سلم المخطوطات', puzzleType: 'sequence', icon: '📚' },
  { id: 'task_cipher', roomId: 'library', x: 355, y: 310, name: 'فك شيفرة القصر', puzzleType: 'symbols', icon: '🔎' },
  { id: 'task_gears', roomId: 'clocktower', x: 645, y: 155, name: 'ضبط تروس الساعة', puzzleType: 'gears', icon: '⚙️' },
  { id: 'task_telescope', roomId: 'balcony', x: 1465, y: 235, name: 'فحص المنظار الليلي', puzzleType: 'sequence', icon: '🔭' },
  { id: 'task_seal', roomId: 'balcony', x: 1245, y: 125, name: 'ترميم الختم الملكي', puzzleType: 'seal', icon: '👑' },
  { id: 'task_spices', roomId: 'kitchen', x: 1445, y: 710, name: 'فرز القوارير', puzzleType: 'symbols', icon: '🧪' },
  { id: 'task_oven', roomId: 'kitchen', x: 1220, y: 890, name: 'إطفاء الموقد', puzzleType: 'flames', icon: '🔥' },
  { id: 'task_lock', roomId: 'cellar', x: 390, y: 890, name: 'فتح الخزنة القديمة', puzzleType: 'gears', icon: '🔐' }
];

// 8 مجسمات مونوبولي كرتونية بأسلوب الكوميكس الخمسيني
export const FIGURINES = [
  {
    id: 'tophat',
    name: 'اللورد قبعة',
    title: 'الأرستقراطي الأنيق',
    description: 'قبعة عالية وشارب أبيض يمشي بخطوات واثقة.',
    color: '#e9b949',
    accent: '#1a1612',
    icon: '🎩'
  },
  {
    id: 'scottie',
    name: 'المحقق باو',
    title: 'الكلب البوليسي',
    description: 'كلب ذكي يرتدي قبعة تحرٍّ ويتشمم الأدلة.',
    color: '#c84632',
    accent: '#f3ebd4',
    icon: '🐕'
  },
  {
    id: 'roadster',
    name: 'البارون بنز',
    title: 'السيارة الكلاسيكية',
    description: 'سيارة رودستر عتيقة تنزلق فوق سجاد القصر.',
    color: '#4f7b96',
    accent: '#f0c659',
    icon: '🚗'
  },
  {
    id: 'pocketwatch',
    name: 'السيد تك-تاك',
    title: 'ساعة الجيب الحية',
    description: 'ساعة ذهبية بأقدام تقيس كل ثانية قبل الفجر.',
    color: '#d49b35',
    accent: '#84598e',
    icon: '⏱️'
  },
  {
    id: 'battleship',
    name: 'القبطان سفينة',
    title: 'البارجة الملكية',
    description: 'مجسم سفينة فولاذية تشق الممرات المظلمة.',
    color: '#446b6a',
    accent: '#f3ebd4',
    icon: '🚢'
  },
  {
    id: 'thimble',
    name: 'الفارس درع',
    title: 'خوذة الحرس القديم',
    description: 'كشتبان معدني مدرّع لا يهاب العاصفة.',
    color: '#84598e',
    accent: '#e9b949',
    icon: '🛡️'
  },
  {
    id: 'candelabra',
    name: 'الشمعدان الحي',
    title: 'حامل النور',
    description: 'شمعدان ذهبي يرقص لهبه في كل زاوية.',
    color: '#d96b38',
    accent: '#f0c659',
    icon: '🕯️'
  },
  {
    id: 'vault',
    name: 'الخزنة السرية',
    title: 'حافظة الكنوز',
    description: 'خزنة صغيرة تتحرك بغموض وتخفي نواياها.',
    color: '#6b757d',
    accent: '#e9b949',
    icon: '🪙'
  }
];

export const FIGURINE_MAP = Object.fromEntries(FIGURINES.map((f) => [f.id, f]));

export const QUICK_EMOTES = [
  { id: 'innocent', text: 'أنا في مهمة بريئة! 😇' },
  { id: 'watching', text: 'أراقبك عن قرب... 👀' },
  { id: 'vented', text: 'خرج من الفتحة! 🕳️' },
  { id: 'lights', text: 'أصلحوا الشموع! 💡' },
  { id: 'sus', text: 'تحركاتك مريبة! 🤨' },
  { id: 'discord', text: 'لنجتمع على ديسكورد! 🎙️' }
];
