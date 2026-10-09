import { createContext, useContext, useEffect, type ReactNode } from 'react';

const en = {
  appName: 'Ustadh',
  tagline: 'Your patient AI tutor',
  skip: 'Skip to main content',
  nav: { dashboard: 'Dashboard', learn: 'Learn', exam: 'Exam', revision: 'Revision', progress: 'Progress', history: 'History', documents: 'My materials', settings: 'Settings', admin: 'Admin', logout: 'Sign out' },
  auth: {
    login: 'Sign in', register: 'Create account', email: 'Email', password: 'Password', passwordHint: 'At least 10 characters',
    ageGroup: 'Age group', guardianEmail: "Parent or guardian's email", guardianConsent: 'My parent or guardian agrees that I can use this tutor.',
    noAccount: 'New here? Create an account', haveAccount: 'Already have an account? Sign in',
    privacyNote: 'We only ask for what we need. Your learning data is never used to train AI models.',
  },
  age: { under13: 'Under 13', '13to17': '13–17', adult: '18 or older' },
  levels: { foundation: 'Foundation', beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced', expert: 'Expert' },
  levelDesc: {
    foundation: 'Simple words, basic ideas, lots of guidance',
    beginner: 'Step by step with frequent practice',
    intermediate: 'Solve problems more independently',
    advanced: 'Complex, multi-step problems',
    expert: 'Challenging scenarios and projects',
  },
  modes: { learn: 'Learn', practice: 'Practice', socratic: 'Socratic', homework: 'Homework help', exam: 'Exam', revision: 'Revision', challenge: 'Challenge', visual: 'Visual', language: 'Language' },
  modeDesc: {
    learn: 'New concepts, one step at a time', practice: 'Exercises with feedback', socratic: 'Discover answers through questions',
    homework: 'Understand your assignment without being handed answers', exam: 'Timed test with a report', revision: 'Review what you learned',
    challenge: 'Hard, real-world problems', visual: 'Diagrams, tables and graphs', language: 'Vocabulary, grammar, reading, conversation',
  },
  styles: { step_by_step: 'Step by step', visual: 'Visual', examples_first: 'Examples first', socratic: 'Guided questions', concise: 'Short and direct' },
  subjects: {
    mathematics: 'Mathematics', physics: 'Physics', chemistry: 'Chemistry', biology: 'Biology', english: 'English', arabic: 'Arabic', languages: 'Other languages',
    computer_science: 'Computer science & programming', engineering: 'Engineering', business: 'Business', economics: 'Economics', general_knowledge: 'General knowledge', custom: 'Custom subject',
  },
  bands: { not_started: 'Not started', emerging: 'Emerging', developing: 'Developing', secure: 'Secure', strong: 'Strong' },
  bandNote: 'Bands are rough estimates from your answers, not exact scores.',
  onboarding: {
    title: "Let's set up your learning", step: 'Step {n} of {total}', name: 'What should I call you? (optional)', language: 'Teach me in',
    style: 'How do you like to learn?', minutes: 'Session length (minutes)', subject: 'Subject', customSubject: 'Subject name', topic: 'Topic',
    topicPlaceholder: 'e.g. Fractions, Newton’s laws, Recursion', level: 'Your current level (a short diagnostic will check it)', goals: 'Your goal (optional)',
    goalsPlaceholder: 'e.g. Pass my end-of-term exam', next: 'Next', back: 'Back', finish: 'Start learning', samplesTitle: 'Demo lessons available without an AI key:',
  },
  dash: {
    hello: 'Welcome back', helloName: 'Welcome back, {name}', subjects: 'Your subjects', addSubject: 'Add a subject', noSubjects: 'No subjects yet.',
    recommended: 'Recommended next', due: '{n} flashcards due', start: 'Start', chooseMode: 'Choose a mode', remove: 'Remove', level: 'Level',
    changeLevel: 'Change level', why: 'Why?', continue: 'Continue', review: 'Review',
  },
  tutor: {
    plan: 'Lesson plan', difficulty: 'Difficulty', level: 'Level', mode: 'Mode', provider: 'AI provider', concept: 'Current concept',
    hint: 'Hint', explainDifferently: 'Explain differently', anotherExample: 'Another example', checkWork: 'Check my work', harder: 'Harder question',
    easier: 'Easier', next: 'Next concept', quiz: 'Quiz me', summary: 'Summary', showSolution: 'Show solution', submit: 'Check answer',
    typeMessage: 'Ask a question or reply…', send: 'Send', thinking: 'Your tutor is thinking…', workspace: 'Workspace',
    workspaceHelp: 'Write your working step by step, then press “Check my work”.', confidence: 'How sure are you?', optional: '(optional)',
    sources: 'From your materials', bookmark: 'Save', saved: 'Saved', retry: 'Retry', switchProvider: 'Switch provider', newSession: 'New session',
    endSession: 'End session', diagnostic: 'Diagnostic', correct: 'Correct', partial: 'Partly correct', incorrect: 'Not yet', careless: 'Small slip', ambiguous: 'Unclear question',
    checkedBy: { rule: 'checked automatically', ai: 'checked by AI', 'rule+ai': 'checked automatically + AI' },
    hintN: 'Hint {n}', solution: 'Solution', yourAnswer: 'Your answer', mathPreview: 'Preview', blockedForce: 'Continue anyway',
    workingPrefix: 'Please check my working:', notices: 'Why things changed', solved: 'Answered', noQuestion: 'No open question right now.',
    acceptLevel: 'Switch to {level}', demoNote: 'Demo tutor: only the three sample lessons are available until an AI provider is connected.',
    statusOpen: 'Open', statusAnswered: 'Answered', statusRevealed: 'Solution shown',
  },
  exam: {
    title: 'Exam simulation', setup: 'Set up your exam', questions: 'Number of questions', duration: 'Time limit (minutes)', start: 'Start exam',
    timeLeft: 'Time left', submit: 'Submit exam', confirmSubmit: 'Submit now? You cannot change answers afterwards.', report: 'Performance report',
    score: 'Score', time: 'Time taken', strengths: 'Strengths', weaknesses: 'To review', previous: 'Previous exams', generating: 'Preparing your exam…',
    timeUp: 'Time is up — submitting your answers.', unanswered: 'unanswered',
  },
  revision: { title: 'Revision', due: 'Due now', none: 'Nothing due — great work! Come back later.', show: 'Show answer', again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy', all: 'All cards', startSession: 'Start a revision session', add: 'Add card', front: 'Front', back: 'Back', nextIn: 'Next review in {d}' },
  progress: {
    title: 'Your progress', attempts: 'Questions answered', accuracy: 'Accuracy', hints: 'Hints used', minutes: 'Active minutes', concepts: 'Concepts',
    misconceptions: 'Things to watch', events: 'Recent adaptations', accuracyChart: 'Daily accuracy', noData: 'Answer a few questions to see your progress.',
  },
  history: { title: 'Learning history', sessions: 'Sessions', bookmarks: 'Saved items', open: 'Open', none: 'Nothing here yet.' },
  docs: {
    title: 'My learning materials', help: 'Upload notes, worksheets or textbook chapters (PDF, TXT, Markdown). The tutor will prioritise them and cite them as [S1], [S2]…',
    upload: 'Upload', subject: 'Subject (optional)', none: 'No materials uploaded.', chunks: '{n} sections', privacy: 'Only extracted text is stored, and only you can use it.',
  },
  settings: {
    title: 'Settings', profile: 'Profile', save: 'Save', saved: 'Saved ✓', uiLanguage: 'Interface language', provider: 'Preferred AI provider', model: 'Model',
    privacy: 'Privacy & data', export: 'Download my data', delete: 'Delete my account', deleteConfirm: 'This permanently deletes your account and all learning history. Enter your password to confirm.',
    providerNote: 'Your progress is kept no matter which AI provider you use.', thirdParty: 'When you use a cloud AI provider, your messages are sent to that provider to generate replies.',
  },
  admin: {
    title: 'Administration', providers: 'AI providers', enabled: 'Enabled', configured: 'Configured', notConfigured: 'Not configured — set its API key or URL in the server environment.',
    defaultModel: 'Default model', models: 'Models (comma-separated)', test: 'Test connection', discover: 'Discover models', users: 'Users', role: 'Role', stats: 'Usage', save: 'Save',
  },
  common: { loading: 'Loading…', error: 'Something went wrong', cancel: 'Cancel', delete: 'Delete', close: 'Close', yes: 'Yes', no: 'No', language: 'العربية' },
};

type Dict = typeof en;

const ar: Dict = {
  appName: 'أستاذ',
  tagline: 'معلّمك الذكي الصبور',
  skip: 'انتقل إلى المحتوى الرئيسي',
  nav: { dashboard: 'الرئيسية', learn: 'تعلّم', exam: 'اختبار', revision: 'مراجعة', progress: 'التقدّم', history: 'السجل', documents: 'موادي', settings: 'الإعدادات', admin: 'الإدارة', logout: 'تسجيل الخروج' },
  auth: {
    login: 'تسجيل الدخول', register: 'إنشاء حساب', email: 'البريد الإلكتروني', password: 'كلمة المرور', passwordHint: '10 أحرف على الأقل',
    ageGroup: 'الفئة العمرية', guardianEmail: 'بريد ولي الأمر', guardianConsent: 'يوافق ولي أمري على استخدامي لهذا المعلّم.',
    noAccount: 'جديد هنا؟ أنشئ حساباً', haveAccount: 'لديك حساب؟ سجّل الدخول',
    privacyNote: 'نطلب فقط ما نحتاجه. لا تُستخدم بيانات تعلّمك أبداً لتدريب نماذج الذكاء الاصطناعي.',
  },
  age: { under13: 'أقل من 13', '13to17': '13–17', adult: '18 فأكثر' },
  levels: { foundation: 'تأسيسي', beginner: 'مبتدئ', intermediate: 'متوسط', advanced: 'متقدّم', expert: 'خبير' },
  levelDesc: {
    foundation: 'كلمات بسيطة وأفكار أساسية وتوجيه كثير',
    beginner: 'خطوة بخطوة مع تدريب متكرر',
    intermediate: 'حلّ المسائل باستقلالية أكبر',
    advanced: 'مسائل معقّدة متعددة الخطوات',
    expert: 'سيناريوهات صعبة ومشاريع',
  },
  modes: { learn: 'تعلّم', practice: 'تدريب', socratic: 'سقراطي', homework: 'مساعدة في الواجب', exam: 'اختبار', revision: 'مراجعة', challenge: 'تحدٍّ', visual: 'بصري', language: 'لغات' },
  modeDesc: {
    learn: 'مفاهيم جديدة خطوة بخطوة', practice: 'تمارين مع تغذية راجعة', socratic: 'اكتشف الإجابات من خلال الأسئلة',
    homework: 'افهم واجبك دون أن تُعطى الإجابات جاهزة', exam: 'اختبار موقوت مع تقرير', revision: 'راجع ما تعلّمته',
    challenge: 'مسائل صعبة من الواقع', visual: 'رسوم وجداول ومخططات', language: 'مفردات وقواعد وقراءة ومحادثة',
  },
  styles: { step_by_step: 'خطوة بخطوة', visual: 'بصري', examples_first: 'الأمثلة أولاً', socratic: 'أسئلة موجِّهة', concise: 'مختصر ومباشر' },
  subjects: {
    mathematics: 'الرياضيات', physics: 'الفيزياء', chemistry: 'الكيمياء', biology: 'الأحياء', english: 'اللغة الإنجليزية', arabic: 'اللغة العربية', languages: 'لغات أخرى',
    computer_science: 'علوم الحاسوب والبرمجة', engineering: 'الهندسة', business: 'إدارة الأعمال', economics: 'الاقتصاد', general_knowledge: 'معلومات عامة', custom: 'مادة مخصّصة',
  },
  bands: { not_started: 'لم يبدأ', emerging: 'ناشئ', developing: 'قيد التطور', secure: 'متمكّن', strong: 'قوي' },
  bandNote: 'المستويات تقديرات تقريبية من إجاباتك وليست درجات دقيقة.',
  onboarding: {
    title: 'لنُعِدّ رحلة تعلّمك', step: 'الخطوة {n} من {total}', name: 'بماذا أناديك؟ (اختياري)', language: 'علّمني باللغة',
    style: 'كيف تحب أن تتعلّم؟', minutes: 'مدة الجلسة (دقائق)', subject: 'المادة', customSubject: 'اسم المادة', topic: 'الموضوع',
    topicPlaceholder: 'مثلاً: الكسور، قوانين نيوتن، العودية', level: 'مستواك الحالي (سيتحقق منه اختبار تشخيصي قصير)', goals: 'هدفك (اختياري)',
    goalsPlaceholder: 'مثلاً: النجاح في اختبار نهاية الفصل', next: 'التالي', back: 'رجوع', finish: 'ابدأ التعلّم', samplesTitle: 'دروس تجريبية متاحة دون مفتاح ذكاء اصطناعي:',
  },
  dash: {
    hello: 'مرحباً بعودتك', helloName: 'مرحباً بعودتك يا {name}', subjects: 'موادك', addSubject: 'أضف مادة', noSubjects: 'لا توجد مواد بعد.',
    recommended: 'المقترح التالي', due: '{n} بطاقات مستحقة', start: 'ابدأ', chooseMode: 'اختر الوضع', remove: 'حذف', level: 'المستوى',
    changeLevel: 'غيّر المستوى', why: 'لماذا؟', continue: 'تابع', review: 'راجع',
  },
  tutor: {
    plan: 'خطة الدرس', difficulty: 'الصعوبة', level: 'المستوى', mode: 'الوضع', provider: 'مزوّد الذكاء الاصطناعي', concept: 'المفهوم الحالي',
    hint: 'تلميح', explainDifferently: 'اشرح بطريقة أخرى', anotherExample: 'مثال آخر', checkWork: 'تحقّق من حلّي', harder: 'سؤال أصعب',
    easier: 'أسهل', next: 'المفهوم التالي', quiz: 'اختبرني', summary: 'ملخّص', showSolution: 'أظهر الحل', submit: 'تحقّق من الإجابة',
    typeMessage: 'اطرح سؤالاً أو اكتب ردّك…', send: 'إرسال', thinking: 'المعلّم يفكّر…', workspace: 'مساحة الحل',
    workspaceHelp: 'اكتب خطوات حلّك واحدة تلو الأخرى، ثم اضغط «تحقّق من حلّي».', confidence: 'ما مدى ثقتك؟', optional: '(اختياري)',
    sources: 'من موادك', bookmark: 'حفظ', saved: 'محفوظ', retry: 'إعادة المحاولة', switchProvider: 'تغيير المزوّد', newSession: 'جلسة جديدة',
    endSession: 'إنهاء الجلسة', diagnostic: 'تشخيص', correct: 'صحيح', partial: 'صحيح جزئياً', incorrect: 'ليس بعد', careless: 'خطأ بسيط', ambiguous: 'سؤال غير واضح',
    checkedBy: { rule: 'تحقق آلي', ai: 'تحقق بالذكاء الاصطناعي', 'rule+ai': 'تحقق آلي + ذكاء اصطناعي' },
    hintN: 'تلميح {n}', solution: 'الحل', yourAnswer: 'إجابتك', mathPreview: 'معاينة', blockedForce: 'تابع على أي حال',
    workingPrefix: 'من فضلك تحقّق من خطوات حلّي:', notices: 'لماذا تغيّرت الأمور', solved: 'تمت الإجابة', noQuestion: 'لا يوجد سؤال مفتوح الآن.',
    acceptLevel: 'انتقل إلى {level}', demoNote: 'المعلّم التجريبي: تتوفر الدروس النموذجية الثلاثة فقط حتى يتم ربط مزوّد ذكاء اصطناعي.',
    statusOpen: 'مفتوح', statusAnswered: 'تمت الإجابة', statusRevealed: 'عُرض الحل',
  },
  exam: {
    title: 'محاكاة الاختبار', setup: 'إعداد الاختبار', questions: 'عدد الأسئلة', duration: 'المدة (دقائق)', start: 'ابدأ الاختبار',
    timeLeft: 'الوقت المتبقي', submit: 'سلّم الاختبار', confirmSubmit: 'هل تريد التسليم الآن؟ لا يمكنك تعديل الإجابات بعد ذلك.', report: 'تقرير الأداء',
    score: 'الدرجة', time: 'الوقت المستغرق', strengths: 'نقاط القوة', weaknesses: 'للمراجعة', previous: 'اختبارات سابقة', generating: 'جارٍ إعداد اختبارك…',
    timeUp: 'انتهى الوقت — جارٍ تسليم إجاباتك.', unanswered: 'بلا إجابة',
  },
  revision: { title: 'المراجعة', due: 'مستحقة الآن', none: 'لا شيء مستحق — عمل رائع! عد لاحقاً.', show: 'أظهر الإجابة', again: 'مرة أخرى', hard: 'صعب', good: 'جيد', easy: 'سهل', all: 'كل البطاقات', startSession: 'ابدأ جلسة مراجعة', add: 'أضف بطاقة', front: 'الوجه', back: 'الخلف', nextIn: 'المراجعة التالية بعد {d}' },
  progress: {
    title: 'تقدّمك', attempts: 'أسئلة مُجابة', accuracy: 'الدقة', hints: 'التلميحات المستخدمة', minutes: 'دقائق نشطة', concepts: 'المفاهيم',
    misconceptions: 'أمور تحتاج انتباهاً', events: 'آخر التعديلات', accuracyChart: 'الدقة اليومية', noData: 'أجب عن بعض الأسئلة لترى تقدّمك.',
  },
  history: { title: 'سجل التعلّم', sessions: 'الجلسات', bookmarks: 'العناصر المحفوظة', open: 'فتح', none: 'لا شيء هنا بعد.' },
  docs: {
    title: 'مواد التعلّم الخاصة بي', help: 'ارفع ملاحظاتك أو أوراق العمل أو فصول الكتب (PDF أو TXT أو Markdown). سيعطيها المعلّم الأولوية ويشير إليها بـ [S1] و[S2]…',
    upload: 'رفع', subject: 'المادة (اختياري)', none: 'لم تُرفع أي مواد.', chunks: '{n} أقسام', privacy: 'يُحفظ النص المستخرج فقط، ولا يستخدمه أحد غيرك.',
  },
  settings: {
    title: 'الإعدادات', profile: 'الملف الشخصي', save: 'حفظ', saved: 'تم الحفظ ✓', uiLanguage: 'لغة الواجهة', provider: 'مزوّد الذكاء الاصطناعي المفضّل', model: 'النموذج',
    privacy: 'الخصوصية والبيانات', export: 'تنزيل بياناتي', delete: 'حذف حسابي', deleteConfirm: 'سيؤدي هذا إلى حذف حسابك وكل سجل تعلّمك نهائياً. أدخل كلمة المرور للتأكيد.',
    providerNote: 'يُحفظ تقدّمك أياً كان مزوّد الذكاء الاصطناعي الذي تستخدمه.', thirdParty: 'عند استخدام مزوّد سحابي، تُرسل رسائلك إليه لتوليد الردود.',
  },
  admin: {
    title: 'الإدارة', providers: 'مزوّدو الذكاء الاصطناعي', enabled: 'مفعّل', configured: 'مُهيّأ', notConfigured: 'غير مُهيّأ — أضف مفتاح API أو العنوان في بيئة الخادم.',
    defaultModel: 'النموذج الافتراضي', models: 'النماذج (مفصولة بفواصل)', test: 'اختبار الاتصال', discover: 'اكتشاف النماذج', users: 'المستخدمون', role: 'الدور', stats: 'الاستخدام', save: 'حفظ',
  },
  common: { loading: 'جارٍ التحميل…', error: 'حدث خطأ ما', cancel: 'إلغاء', delete: 'حذف', close: 'إغلاق', yes: 'نعم', no: 'لا', language: 'English' },
};

export const dictionaries = { en, ar };
export type Lang = keyof typeof dictionaries;

const I18nCtx = createContext<{ lang: Lang; t: Dict }>({ lang: 'en', t: en });

export function I18nProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);
  return <I18nCtx.Provider value={{ lang, t: dictionaries[lang] }}>{children}</I18nCtx.Provider>;
}

export const useI18n = () => useContext(I18nCtx);

/** Replaces {name} placeholders. */
export const fmt = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
