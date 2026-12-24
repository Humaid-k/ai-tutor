// All teaching content lives here. Words carry light tashkeel so speech engines pronounce them well.

/** Letters that look alike share a group; early quiz levels never offer two from one group. */
export const LETTERS = {
  ar: [
    ['أ', 'أَلِف', 'أَسَد', '🦁', 'alif'], ['ب', 'بَاء', 'بَطَّة', '🦆', 'ba'], ['ت', 'تَاء', 'تُفَّاحَة', '🍎', 'ba'],
    ['ث', 'ثَاء', 'ثَعْلَب', '🦊', 'ba'], ['ج', 'جِيم', 'جَمَل', '🐪', 'jim'], ['ح', 'حَاء', 'حِصَان', '🐴', 'jim'],
    ['خ', 'خَاء', 'خَرُوف', '🐑', 'jim'], ['د', 'دَال', 'دُبّ', '🐻', 'dal'], ['ذ', 'ذَال', 'ذُرَة', '🌽', 'dal'],
    ['ر', 'رَاء', 'رَسَّام', '👨‍🎨', 'ra'], ['ز', 'زَاي', 'زَرَافَة', '🦒', 'ra'], ['س', 'سِين', 'سَمَكَة', '🐟', 'sin'],
    ['ش', 'شِين', 'شَمْس', '☀️', 'sin'], ['ص', 'صَاد', 'صَارُوخ', '🚀', 'sad'], ['ض', 'ضَاد', 'ضِفْدَع', '🐸', 'sad'],
    ['ط', 'طَاء', 'طَائِرَة', '✈️', 'ta'], ['ظ', 'ظَاء', 'ظَرْف', '✉️', 'ta'], ['ع', 'عَيْن', 'عِنَب', '🍇', 'ain'],
    ['غ', 'غَيْن', 'غَزَال', '🦌', 'ain'], ['ف', 'فَاء', 'فِيل', '🐘', 'fa'], ['ق', 'قَاف', 'قَمَر', '🌙', 'fa'],
    ['ك', 'كَاف', 'كَلْب', '🐶', 'kaf'], ['ل', 'لَام', 'لَيْمُون', '🍋', 'kaf'], ['م', 'مِيم', 'مَوْز', '🍌', 'mim'],
    ['ن', 'نُون', 'نَحْلَة', '🐝', 'ba'], ['ه', 'هَاء', 'هَدِيَّة', '🎁', 'ha'], ['و', 'وَاو', 'وَرْدَة', '🌹', 'ra'],
    ['ي', 'يَاء', 'يَد', '✋', 'ya'],
  ].map(([id, name, word, pic, group]) => ({ id, name, word, pic, group })),
  en: [
    ['A', 'Apple', '🍎', 'a'], ['B', 'Bear', '🐻', 'b'], ['C', 'Cat', '🐱', 'c'], ['D', 'Dog', '🐶', 'b'],
    ['E', 'Elephant', '🐘', 'e'], ['F', 'Fish', '🐟', 'e'], ['G', 'Grapes', '🍇', 'c'], ['H', 'Horse', '🐴', 'h'],
    ['I', 'Ice cream', '🍦', 'i'], ['J', 'Jeans', '👖', 'i'], ['K', 'Key', '🔑', 'k'], ['L', 'Lion', '🦁', 'i'],
    ['M', 'Moon', '🌙', 'm'], ['N', 'Nose', '👃', 'm'], ['O', 'Octopus', '🐙', 'c'], ['P', 'Panda', '🐼', 'b'],
    ['Q', 'Queen', '👸', 'c'], ['R', 'Rabbit', '🐰', 'b'], ['S', 'Sun', '☀️', 's'], ['T', 'Tiger', '🐯', 'i'],
    ['U', 'Umbrella', '☂️', 'u'], ['V', 'Violin', '🎻', 'u'], ['W', 'Whale', '🐳', 'm'], ['X', 'Fox', '🦊', 'k'],
    ['Y', 'Yo-yo', '🪀', 'u'], ['Z', 'Zebra', '🦓', 'm'],
  ].map(([id, word, pic, group]) => ({ id, name: id, word, pic, group })),
};

export const ANIMALS = [
  ['lion', '🦁', 'أَسَد', 'lion'], ['elephant', '🐘', 'فِيل', 'elephant'], ['cat', '🐱', 'قِطَّة', 'cat'],
  ['dog', '🐶', 'كَلْب', 'dog'], ['horse', '🐴', 'حِصَان', 'horse'], ['cow', '🐮', 'بَقَرَة', 'cow'],
  ['sheep', '🐑', 'خَرُوف', 'sheep'], ['camel', '🐪', 'جَمَل', 'camel'], ['giraffe', '🦒', 'زَرَافَة', 'giraffe'],
  ['monkey', '🐵', 'قِرْد', 'monkey'], ['rabbit', '🐰', 'أَرْنَب', 'rabbit'], ['chicken', '🐔', 'دَجَاجَة', 'chicken'],
  ['fish', '🐟', 'سَمَكَة', 'fish'], ['frog', '🐸', 'ضِفْدَع', 'frog'], ['turtle', '🐢', 'سُلَحْفَاة', 'turtle'],
  ['bee', '🐝', 'نَحْلَة', 'bee'],
].map(([id, pic, ar, en]) => ({ id, pic, ar, en, group: id }));

export const NUMBERS = {
  ar: ['وَاحِد', 'اِثْنَان', 'ثَلَاثَة', 'أَرْبَعَة', 'خَمْسَة', 'سِتَّة', 'سَبْعَة', 'ثَمَانِيَة', 'تِسْعَة', 'عَشَرَة'],
  en: ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'],
};

export const COUNTABLES = [
  ['🍎', 'تُفَّاحَة', 'apples'], ['🐟', 'سَمَكَة', 'fish'], ['🌹', 'وَرْدَة', 'flowers'], ['🚗', 'سَيَّارَة', 'cars'],
  ['⭐', 'نَجْمَة', 'stars'], ['🍌', 'مَوْزَة', 'bananas'], ['⚽', 'كُرَة', 'balls'], ['🦋', 'فَرَاشَة', 'butterflies'],
].map(([pic, ar, en]) => ({ pic, ar, en }));

/** Each shape is drawn in a 100×100 box. */
export const SHAPES = [
  ['circle', 'دَائِرَة', 'circle', '<circle cx="50" cy="50" r="42"/>'],
  ['square', 'مُرَبَّع', 'square', '<rect x="11" y="11" width="78" height="78" rx="7"/>'],
  ['triangle', 'مُثَلَّث', 'triangle', '<path d="M50 11 92 86H8Z"/>'],
  ['star', 'نَجْمَة', 'star', '<path d="M50 6 63 36 96 39 71 61 79 94 50 76 21 94 29 61 4 39 37 36Z"/>'],
  ['heart', 'قَلْب', 'heart', '<path d="M50 90C16 66 6 48 8 32 11 12 38 8 50 29 62 8 89 12 92 32 94 48 84 66 50 90Z"/>'],
  ['crescent', 'هِلَال', 'crescent', '<path d="M66 8A43 43 0 1 0 92 66 36 36 0 0 1 66 8Z"/>'],
].map(([id, ar, en, svg]) => ({ id, ar, en, svg }));

export const COLORS = [
  ['red', 'أَحْمَر', 'red', '#e5383b'], ['blue', 'أَزْرَق', 'blue', '#2274d5'], ['yellow', 'أَصْفَر', 'yellow', '#ffd60a'],
  ['green', 'أَخْضَر', 'green', '#2f9e44'], ['orange', 'بُرْتُقَالِيّ', 'orange', '#ff7b00'], ['purple', 'بَنَفْسَجِيّ', 'purple', '#8338ec'],
].map(([id, ar, en, hex]) => ({ id, ar, en, hex }));

export const STICKERS = ['🚀', '🦄', '🐳', '🌈', '🍓', '🚂', '🦖', '🎈', '🐬', '🍉', '🚁', '🦋', '🏰', '🐙', '🎨', '🚜', '🐧', '🍩', '⛵', '🦜', '🎸', '🐨', '🎠', '👑'];

/** Adds "the" to a vowelled Arabic noun, doubling the first letter where speech does. */
export const al = (w) => ('تثدذرزسشصضطظلن'.includes(w[0]) ? `ال${w[0]}ّ${w.slice(1)}` : `ال${w}`);
const thisIs = (w) => `${w.endsWith('ة') || w.endsWith('اة') ? 'هَذِهِ' : 'هَذَا'} ${al(w)}`;

/** Who the voice talks to. Parents choose; the neutral form says "let's …". */
export const CHILD = ['all', 'boy', 'girl'];

// What to do, spoken after every question. Arabic: [everyone, boy, girl].
export const ACTS = {
  ar: {
    home: ['هَيَّا نَخْتَارُ لُعْبَة!', 'اِخْتَرْ لُعْبَة!', 'اِخْتَارِي لُعْبَة!'],
    pickLetter: ['هَيَّا نَلْمِسُ حَرْفًا لِنَسْمَعَه', 'اِلْمِسْ حَرْفًا لِتَسْمَعَه', 'اِلْمِسِي حَرْفًا لِتَسْمَعِيه'],
    trace: ['هَيَّا نَرْسُمُ الحَرْفَ بِالإِصْبَع', 'اُرْسُمِ الحَرْفَ بِإِصْبَعِك', 'اُرْسُمِي الحَرْفَ بِإِصْبَعِك'],
    quizletters: ['هَيَّا نَلْمِسُ الحَرْفَ الصَّحِيح', 'اِلْمِسِ الحَرْفَ الصَّحِيح', 'اِلْمِسِي الحَرْفَ الصَّحِيح'],
    quizanimals: ['هَيَّا نَلْمِسُ الصُّورَةَ الصَّحِيحَة', 'اِلْمِسِ الصُّورَةَ الصَّحِيحَة', 'اِلْمِسِي الصُّورَةَ الصَّحِيحَة'],
    count: ['هَيَّا نَلْمِسُهَا وَنَعُدُّ مَعًا', 'اِلْمِسْهَا وَعُدَّ مَعِي', 'اِلْمِسِيهَا وَعُدِّي مَعِي'],
    pickNumber: ['هَيَّا نَخْتَارُ الرَّقْمَ الصَّحِيح', 'اِخْتَرِ الرَّقْمَ الصَّحِيح', 'اِخْتَارِي الرَّقْمَ الصَّحِيح'],
    shape: ['هَيَّا نَسْحَبُ كُلَّ شَكْلٍ إِلَى مَكَانِه', 'اِسْحَبْ كُلَّ شَكْلٍ إِلَى مَكَانِه', 'اِسْحَبِي كُلَّ شَكْلٍ إِلَى مَكَانِه'],
    color: ['هَيَّا نَسْحَبُ كُلَّ كُرَةٍ إِلَى دَلْوِهَا', 'اِسْحَبْ كُلَّ كُرَةٍ إِلَى دَلْوِهَا', 'اِسْحَبِي كُلَّ كُرَةٍ إِلَى دَلْوِهَا'],
    animals: ['هَيَّا نَلْمِسُ الحَيَوَانَ لِنَسْمَعَ اِسْمَه', 'اِلْمِسِ الحَيَوَانَ لِتَسْمَعَ اِسْمَه', 'اِلْمِسِي الحَيَوَانَ لِتَسْمَعِي اِسْمَه'],
    memory: ['هَيَّا نَبْحَثُ عَنْ بِطَاقَتَيْنِ مُتَشَابِهَتَيْن', 'اِبْحَثْ عَنْ بِطَاقَتَيْنِ مُتَشَابِهَتَيْن', 'اِبْحَثِي عَنْ بِطَاقَتَيْنِ مُتَشَابِهَتَيْن'],
    tryAgain: ['لَا بَأْس! هَيَّا نُحَاوِلُ مَرَّةً أُخْرَى', 'لَا بَأْس! حَاوِلْ مَرَّةً أُخْرَى', 'لَا بَأْس! حَاوِلِي مَرَّةً أُخْرَى'],
    win: ['يَا سَلَام! أَكْمَلْنَا اللُّعْبَة! هَذَا مُلْصَقٌ جَدِيد!', 'أَحْسَنْتَ يَا بَطَل! رَبِحْتَ مُلْصَقًا جَدِيدًا!', 'أَحْسَنْتِ يَا بَطَلَة! رَبِحْتِ مُلْصَقًا جَدِيدًا!'],
  },
  en: Object.fromEntries(Object.entries({
    home: 'Pick a game!', pickLetter: 'Touch a letter to hear it', trace: 'Draw the letter with your finger',
    quizletters: 'Touch the right letter', quizanimals: 'Touch the right picture', count: 'Touch them and count with me',
    pickNumber: 'Pick the right number', shape: 'Drag each shape to its place', color: 'Drag each ball to its bucket',
    animals: 'Touch an animal to hear its name', memory: 'Find two cards that match', tryAgain: "That's okay! Try again",
    win: 'Hooray! You finished the game! You won a new sticker!',
  }).map(([k, v]) => [k, [v, v, v]])),
};

const cheer = ['رَائِع!', 'مُمْتَاز!', 'يَا سَلَام!', 'عَمَلٌ جَمِيل!', 'إِجَابَةٌ صَحِيحَة!', 'مُدْهِش!'];
const cheerEn = ['Great job!', 'Excellent!', 'Well done!', 'Wonderful!', 'You did it!', "That's right!"];
export const PRAISE = {
  ar: [
    cheer,
    ['أَحْسَنْتَ يَا بَطَل!', 'رَائِعٌ يَا بَطَل!', 'مُمْتَاز! أَنْتَ ذَكِيّ!', ...cheer.slice(2)],
    ['أَحْسَنْتِ يَا بَطَلَة!', 'رَائِعَةٌ يَا بَطَلَة!', 'مُمْتَاز! أَنْتِ ذَكِيَّة!', ...cheer.slice(2)],
  ],
  en: [cheerEn, cheerEn, cheerEn],
};

export const T = {
  ar: {
    title: 'حديقة هدهد', start: 'هيّا نلعب', letters: 'الحروف', numbers: 'الأرقام', shapes: 'الألوان والأشكال',
    animals: 'الحيوانات', stickers: 'ملصقاتي', parents: 'للأهل', back: 'رجوع', home: 'الرئيسية', again: 'مرّة أخرى',
    welcome: 'أَهْلًا! أَنَا هُدْهُد!', trace: 'نرسم الحرف', next: 'التالي',
    previous: 'السابق', clear: 'نمسح', find: 'أين الحرف؟',
    findLetter: (l) => `أَيْنَ حَرْفُ ${al(l.name)}؟`, thatLetter: (l) => `هَذَا حَرْفُ ${al(l.name)}`,
    findAnimalBtn: 'أين الحيوان؟', findAnimal: (a) => `أَيْنَ ${al(a.ar)}؟`,
    thatAnimal: (a) => thisIs(a.ar), memory: 'لعبة الذاكرة',
    howMany: (c) => `كَمْ ${c.ar}؟`,
    win: 'ملصق جديد!', child: 'نخاطب', childNames: ['الجميع', 'ولد', 'بنت'],
    stickersSay: 'هَذِهِ مُلْصَقَاتِي الجَمِيلَة', noStickers: 'نُكْمِلُ لُعْبَةً وَنَرْبَحُ مُلْصَقًا', hold: 'للكبار فقط: اضغط مطوّلاً ٣ ثوانٍ',
    holdHint: 'استمرّ في الضغط حتى تمتلئ الدائرة.', language: 'اللغة', digits: 'شكل الأرقام', sound: 'الصوت', on: 'يعمل', off: 'متوقّف',
    testVoice: 'تجربة النطق',
    voiceHelp: 'صوت هدهد مدمج في اللعبة ويعمل بدون إنترنت. إن لم تسمع شيئاً فارفع صوت الوسائط في الجهاز.',
    progress: 'ما تعلّمه الطفل', known: (n, t) => `${n} من ${t}`, practise: 'يحتاج إلى تدريب', none: 'لا شيء حتى الآن',
    reset: 'مسح التقدّم والملصقات', resetSure: 'اضغط مرّة أخرى للتأكيد', resetDone: 'تمّ المسح',
    privacy: 'لا إعلانات ولا حسابات. التقدّم محفوظ على هذا الجهاز فقط.', install: 'تثبيت اللعبة على الجهاز', installNow: 'تثبيت الآن',
    installIos: 'آيفون وآيباد: افتح الصفحة في Safari، ثم زرّ المشاركة، ثم «إضافة إلى الشاشة الرئيسية».',
    installAndroid: 'أندرويد: افتح الصفحة في Chrome، ثم القائمة ⋮، ثم «إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق».', close: 'إغلاق', replay: 'استماع', balloon: 'بالون',
  },
  en: {
    title: "Hudhud's Garden", start: "Let's play", letters: 'Letters', numbers: 'Numbers', shapes: 'Colours & shapes',
    animals: 'Animals', stickers: 'My stickers', parents: 'Grown-ups', back: 'Back', home: 'Home', again: 'Play again',
    welcome: "Hello! I'm Hudhud!", trace: 'Draw it', next: 'Next',
    previous: 'Previous', clear: 'Clear', find: 'Find the letter',
    findLetter: (l) => `Where is the letter ${l.name}?`, thatLetter: (l) => `That is the letter ${l.name}`,
    findAnimalBtn: 'Find the animal', findAnimal: (a) => `Where is the ${a.en}?`,
    thatAnimal: (a) => `That is the ${a.en}`, memory: 'Memory game',
    howMany: (c) => `How many ${c.en}?`,
    win: 'A new sticker!', child: 'Speak to', childNames: ['Everyone', 'Boy', 'Girl'],
    stickersSay: 'Look at my stickers', noStickers: 'Finish a game to win a sticker', hold: 'Grown-ups only: press and hold for 3 seconds',
    holdHint: 'Keep holding until the ring is full.', language: 'Language', digits: 'Digits', sound: 'Sound', on: 'On', off: 'Off',
    testVoice: 'Test the voice',
    voiceHelp: "Hudhud's voice is built in and works offline. If you hear nothing, turn up the media volume.",
    progress: 'What your child has learned', known: (n, t) => `${n} of ${t}`, practise: 'Needs practice', none: 'Nothing yet',
    reset: 'Erase progress and stickers', resetSure: 'Tap again to confirm', resetDone: 'Erased',
    privacy: 'No ads, no accounts. Progress stays on this device only.', install: 'Install the game', installNow: 'Install now',
    installIos: 'iPhone and iPad: open this page in Safari, tap Share, then "Add to Home Screen".',
    installAndroid: 'Android: open this page in Chrome, tap the ⋮ menu, then "Add to Home screen" or "Install app".', close: 'Close', replay: 'Listen', balloon: 'Balloon',
  },
};

/** Every sentence the game can say. The recordings are made from this list, and a test keeps both in step. */
export function allLines(lang) {
  const t = T[lang];
  const letters = LETTERS[lang];
  return [...new Set([
    t.welcome, t.stickersSay, t.noStickers,
    ...Object.values(ACTS[lang]).flat(), ...PRAISE[lang].flat(), ...NUMBERS[lang],
    ...letters.flatMap((l) => [l.name, l.word, t.findLetter(l), t.thatLetter(l)]),
    ...ANIMALS.flatMap((a) => [a[lang], t.findAnimal(a), t.thatAnimal(a)]),
    ...COUNTABLES.map(t.howMany), ...SHAPES.map((x) => x[lang]), ...COLORS.map((x) => x[lang]),
  ])];
}
