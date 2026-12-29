/**
 * ثوابت لعبة "مأدبة الظلال / سر القصر"
 * جميع الغرف، الشخصيات، البطاقات، الأحداث، والتعبيرات السريعة.
 */

export const ROOMS = [
  {
    id: 'grand_hall',
    name: 'القاعة الكبرى',
    wing: 'south',
    description: 'قلب القصر ونقطة انطلاق المأدبة',
    icon: '🕯️',
    x: 50,
    y: 52,
    neighbors: ['library', 'balcony', 'kitchen', 'cellar'],
    sealSpawnable: false
  },
  {
    id: 'library',
    name: 'المكتبة',
    wing: 'north',
    description: 'رفوف شاهقة وممرات قديمة مظلمة',
    icon: '📚',
    x: 20,
    y: 34,
    neighbors: ['grand_hall', 'clocktower'],
    sealSpawnable: true
  },
  {
    id: 'clocktower',
    name: 'برج الساعة',
    wing: 'north',
    description: 'تروس عملاقة تطل على أسوار القصر',
    icon: '🕰️',
    x: 26,
    y: 16,
    neighbors: ['library', 'balcony'],
    sealSpawnable: false
  },
  {
    id: 'balcony',
    name: 'الشرفة السرية',
    wing: 'north',
    description: 'بوابة الهروب عبر الهاوية المظلمة',
    icon: '🌙',
    x: 68,
    y: 18,
    neighbors: ['grand_hall', 'clocktower', 'kitchen'],
    sealSpawnable: false,
    isEscape: true
  },
  {
    id: 'kitchen',
    name: 'المطبخ',
    wing: 'south',
    description: 'مواقد خافتة وأبواب خدم ضيقة',
    icon: '🍷',
    x: 80,
    y: 52,
    neighbors: ['grand_hall', 'balcony', 'cellar'],
    sealSpawnable: true
  },
  {
    id: 'cellar',
    name: 'القبو',
    wing: 'south',
    description: 'دهاليز باردة تخفي أسرار النبلاء',
    icon: '🗝️',
    x: 56,
    y: 82,
    neighbors: ['grand_hall', 'kitchen'],
    sealSpawnable: true
  }
];

export const ROOM_MAP = Object.fromEntries(ROOMS.map((r) => [r.id, r]));

export const CHARACTERS = [
  {
    id: 'sebastian',
    name: 'اللورد سيباستيان كين',
    title: 'سيد المرايا والأوراق',
    ability: 'يبدأ اللعبة بـ 5 أوراق بدلاً من 4.',
    color: '#d4af37',
    icon: '👑'
  },
  {
    id: 'arthur',
    name: 'جاكس ويكر',
    title: 'ظل البوابة الحديدي',
    ability: 'لا يتأثر بأوراق "إغلاق باب" ويمر من الأبواب المغلقة بحرية.',
    color: '#5b9bd5',
    icon: '🕶️'
  },
  {
    id: 'salim',
    name: 'جيكو الضاحك',
    title: 'سيد الفوضى والخداع',
    ability: 'عندما يلعب ورقة بنفسجية (خداع)، يسحب ورقة بديلة فوراً.',
    color: '#a864e8',
    icon: '🃏'
  },
  {
    id: 'lucas',
    name: 'برنارد بلانك',
    title: 'المحقق الأسطوري',
    ability: 'إذا أُدين بريء خطأً، تقل عقوبة عداد الفجر من جولتين إلى جولة واحدة (مرة باللعبة).',
    color: '#4ecdc4',
    icon: '🕵️'
  },
  {
    id: 'nathan',
    name: 'ناثان دريكر',
    title: 'مقتحم الممرات',
    ability: 'مرة كل جولتين، يمكنه التحرك في خطوته المجانية إلى أي غرفة.',
    color: '#f4a261',
    icon: '🧭'
  },
  {
    id: 'bruno',
    name: 'الكونت فيكتور ليكت',
    title: 'ذوّاق المآدب الغامضة',
    ability: 'أول مرة يدخل المطبخ أو القبو، يعرف سراً إن مرّ اللص به أم لا.',
    color: '#e76f51',
    icon: '🍷'
  },
  {
    id: 'rami',
    name: 'الدون فيتوريو كوريلي',
    title: 'العرّاب الكبير',
    ability: 'صوته في تصويت "الاتهام الملكي" يُحسب بصوتين.',
    color: '#e63946',
    icon: '🌹'
  },
  {
    id: 'damon',
    name: 'داميان غراي',
    title: 'حافظ أسرار الظلال',
    ability: 'في بداية الجولة 1، يعرف سراً اسم غرفة واحدة خالية من الختم.',
    color: '#8ecae6',
    icon: '🗝️'
  }
];

export const CHARACTER_MAP = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));

export const CARD_DEFINITIONS = [
  // الفئة الزرقاء: الحركة والتحكم (22 ورقة)
  {
    id: 'secret_passage',
    name: 'ممر سري',
    category: 'blue',
    count: 6,
    targetType: 'room',
    icon: '🚪',
    description: 'انتقل فوراً من غرفتك الحالية إلى أي غرفة تختارها.'
  },
  {
    id: 'lock_door',
    name: 'إغلاق باب',
    category: 'blue',
    count: 5,
    targetType: 'room',
    icon: '🔒',
    description: 'أغلق غرفة حتى نهاية الجولة القادمة (لا دخول أو خروج إلا بممر سري).'
  },
  {
    id: 'summon_hall',
    name: 'استدعاء',
    category: 'blue',
    count: 4,
    targetType: 'other_player',
    icon: '📯',
    description: 'اجبر لاعباً تختاره على الانتقال فوراً إلى غرفتك الحالية.'
  },
  {
    id: 'room_sweep',
    name: 'تمشيط الغرفة',
    category: 'blue',
    count: 7,
    targetType: 'none',
    icon: '🔎',
    description: 'افحص غرفتك الحالية سراً: هل الختم هنا؟ وهل مرّ اللص آخر جولتين؟'
  },

  // الفئة الذهبية: الأدلة والاستنتاج (20 ورقة)
  {
    id: 'wing_scan',
    name: 'فحص الغرفة',
    category: 'gold',
    count: 5,
    targetType: 'room',
    icon: '📜',
    description: 'اختر غرفة: تعرف سراً عدد زوارها وهل زارها حامل الختم أم لا.'
  },
  {
    id: 'servant_testimony',
    name: 'شهادة خادم',
    category: 'gold',
    count: 5,
    targetType: 'other_player',
    icon: '👁️',
    description: 'اختر لاعباً: ترى وحدك ورقة عشوائية من يده + آخر غرفة زارها.'
  },
  {
    id: 'footprint',
    name: 'أثر حذاء',
    category: 'gold',
    count: 4,
    targetType: 'other_player',
    icon: '👣',
    description: 'يكشف للجميع آخر غرفتين زارهما اللاعب الذي تختاره.'
  },
  {
    id: 'detective_instinct',
    name: 'حدس المحقق',
    category: 'gold',
    count: 4,
    targetType: 'none',
    icon: '✨',
    description: 'اسحب ورقتين، ويكشف النظام للجميع في أي نصف من القصر يوجد الختم.'
  },
  {
    id: 'lantern_of_truth',
    name: 'مصباح الحقيقة',
    category: 'gold',
    count: 2,
    targetType: 'other_player',
    icon: '🏮',
    description: 'بطاقة نادرة! اختر لاعباً لتعرف سراً هل يحمل الختم الآن أم لا.'
  },

  // الفئة البنفسجية: الخداع والظلال (18 ورقة)
  {
    id: 'blackout',
    name: 'انطفاء الشموع',
    category: 'purple',
    count: 3,
    targetType: 'none',
    icon: '🌑',
    description: 'تظلم الطاولة لثوانٍ، وتُخلط مواقع جميع اللاعبين عشوائياً!'
  },
  {
    id: 'whisper_swap',
    name: 'تبديل الهمس',
    category: 'purple',
    count: 4,
    targetType: 'nearby_player',
    icon: '🃏',
    description: 'بدّل ورقة عشوائية من يدك مع لاعب في نفس غرفتك أو غرفة مجاورة.'
  },
  {
    id: 'false_rumor',
    name: 'إشاعة كاذبة',
    category: 'purple',
    count: 4,
    targetType: 'reaction',
    icon: '💨',
    description: 'ورقة رد فعل: تُلعب فوراً لإلغاء ورقة زرقاء أو ذهبية لعبها منافس!'
  },
  {
    id: 'shadow_confusion',
    name: 'ارتباك في الظلام',
    category: 'purple',
    count: 4,
    targetType: 'other_player',
    icon: '🌀',
    description: 'اختر لاعباً: يُمنع من الحركة المجانية في دوره القادم.'
  },
  {
    id: 'reverse_turn',
    name: 'عكس الاتجاه',
    category: 'purple',
    count: 3,
    targetType: 'none',
    icon: '🔄',
    description: 'يعكس اتجاه الأدوار، ويجبر اللاعب التالي على كشف ورقة من يده.'
  },
  {
    id: 'forge_record',
    name: 'تزوير السجل',
    category: 'purple',
    count: 3,
    targetType: 'none',
    icon: '🖋️',
    description: 'تضليل خفي: ورقة الدليل أو التحقيق التالية في المأدبة ستعطي معلومة مزيفة!'
  },

  // الفئة الحمراء: المواجهة والاتهام (6 ورقات)
  {
    id: 'royal_accusation',
    name: 'اتهام ملكي',
    category: 'red',
    count: 4,
    targetType: 'none',
    icon: '⚖️',
    description: 'يبدأ تصويتاً عاماً في الغرفة كلها (15 ثانية) لاعتقال المشتبه به!'
  },
  {
    id: 'mass_search',
    name: 'تفتيش جماعي',
    category: 'red',
    count: 2,
    targetType: 'none',
    icon: '🔦',
    description: 'يكشف كل لاعب في القصر ورقة واحدة عشوائية من يده للجميع.'
  }
];

export const CARD_MAP = Object.fromEntries(CARD_DEFINITIONS.map((c) => [c.id, c]));

export const GUEST_ALIBIS = [
  'مديون لخزينة القصر وتبحث عن صك الدين.',
  'شاهدت ظلاً يتسلل نحو الشرفة قبل انطفاء الشموع.',
  'تسللت خفية لتفقد رسائل سرية في الممرات.',
  'تخشى أن تُلفَّق لك التهمة بسبب خلاف قديم مع الحرس.',
  'سمعت وقع أقدام مسرعة قرب الجناح الشمالي.',
  'تحمل معك مفتاحاً احتياطياً لا تعرف لمن يعود.'
];

export const QUICK_EMOTES = [
  { id: 'innocent', text: 'أنا بريء تماماً! 😇' },
  { id: 'watching', text: 'أراقبك جيداً... 👀' },
  { id: 'suspicious', text: 'تصرفاتك مريبة! 🤨' },
  { id: 'trap', text: 'احذروا، هذا فخ! ⚠️' },
  { id: 'laugh', text: 'يا للمكر! 😈' },
  { id: 'hurry', text: 'الفجر يقترب! ⏳' }
];
