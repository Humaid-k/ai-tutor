// Three hand-written sample lessons at different proficiency levels. They power
// the offline "demo" provider (no API key needed) and serve as reference
// examples of the teaching cycle. Answer keys here were checked by hand and by
// the automated tests in test/content.test.ts.
import type { Level } from '../../../shared/src/types.js';
import type { QuestionSpec } from '../engine/protocol.js';

export interface SampleConcept {
  name: string;
  explain: string;
  explainAlt: string;
  example: string;
  questions: QuestionSpec[];
}

export interface SampleLesson {
  key: string;
  subject: string;
  topicPattern: RegExp;
  title: string;
  level: Level;
  language: 'en' | 'ar';
  concepts: SampleConcept[];
  summary: string;
  flashcards: { front: string; back: string }[];
}

const q = (p: Partial<QuestionSpec> & Pick<QuestionSpec, 'type' | 'prompt' | 'answer' | 'solution'>): QuestionSpec => ({
  options: null,
  correct_option: null,
  accepted_answers: [],
  numeric_value: null,
  tolerance: null,
  check_expression: null,
  hints: [],
  difficulty: 2,
  concept: null,
  ...p,
});

// ---------------------------------------------------------------------------
// 1. FOUNDATION — Mathematics: Fractions (English)
// ---------------------------------------------------------------------------
const fractionsEn: SampleLesson = {
  key: 'fractions-en',
  subject: 'mathematics',
  topicPattern: /fraction|كسور|الكسور/i,
  title: 'Fractions',
  level: 'foundation',
  language: 'en',
  concepts: [
    {
      name: 'What a fraction is',
      explain:
        'A **fraction** shows part of a whole.\n\nImagine a pizza cut into **4 equal slices**. If you eat **1** slice, you ate $\\frac{1}{4}$ of the pizza.\n\n| Part | Meaning |\n|---|---|\n| Top number (**numerator**) | how many parts we have |\n| Bottom number (**denominator**) | how many equal parts the whole is cut into |',
      explainAlt:
        'Think of a chocolate bar with **5 equal pieces**. Each piece is $\\frac{1}{5}$ of the bar. If you share **2** pieces with a friend, you gave away $\\frac{2}{5}$.\n\nThe bottom number tells you *how many pieces in total*, the top number tells you *how many pieces we are talking about*.',
      example:
        '**Worked example.** A cake is cut into 8 equal pieces. Sara eats 3 pieces.\n\n1. Total equal pieces: 8 → the denominator is 8.\n2. Pieces eaten: 3 → the numerator is 3.\n3. Sara ate $\\frac{3}{8}$ of the cake.',
      questions: [
        q({
          type: 'mcq',
          prompt: 'A pizza is cut into 4 equal slices. You eat 1 slice. What fraction of the pizza did you eat?',
          options: ['1/2', '1/4', '4/1', '3/4'],
          correct_option: 1,
          answer: '1/4',
          hints: ['How many equal slices are there in total? That is the bottom number.', 'You ate 1 slice out of 4.'],
          solution: 'There are 4 equal slices (denominator 4) and you ate 1 (numerator 1), so you ate $\\frac{1}{4}$.',
          difficulty: 1,
        }),
        q({
          type: 'short',
          prompt: 'In the fraction $\\frac{5}{7}$, what is the **denominator**?',
          answer: '7',
          accepted_answers: ['seven'],
          hints: ['The denominator is the bottom number.'],
          solution: 'The denominator is the bottom number: **7**. It tells us the whole is split into 7 equal parts.',
          difficulty: 1,
        }),
        q({
          type: 'numeric',
          prompt: 'A bag has 10 marbles. 3 are red. The fraction of red marbles is $\\frac{3}{?}$. What number goes in place of the question mark?',
          answer: '10',
          numeric_value: 10,
          check_expression: '10',
          hints: ['The bottom number is the total number of marbles.'],
          solution: 'The whole is all 10 marbles, so the fraction is $\\frac{3}{10}$ and the missing number is **10**.',
          difficulty: 2,
        }),
      ],
    },
    {
      name: 'Equivalent fractions',
      explain:
        'Some fractions look different but are the **same amount**. These are **equivalent fractions**.\n\n$\\frac{1}{2}$ of a pizza is the same as $\\frac{2}{4}$ of the same pizza.\n\n**Rule:** multiply (or divide) the top and the bottom by the **same number**:\n\n$$\\frac{1}{2} = \\frac{1\\times 2}{2\\times 2} = \\frac{2}{4}$$',
      explainAlt:
        'Fold a sheet of paper in half and colour one half: that is $\\frac{1}{2}$. Now fold it in half again. You still have the same coloured area, but now it is **2 of 4** parts: $\\frac{2}{4}$. Folding changes the number of parts, not the amount.',
      example:
        '**Worked example.** Find a fraction equivalent to $\\frac{2}{3}$ with denominator 9.\n\n1. 3 × **3** = 9, so we multiply by 3.\n2. Multiply the top by the same number: 2 × 3 = 6.\n3. $\\frac{2}{3} = \\frac{6}{9}$.',
      questions: [
        q({
          type: 'numeric',
          prompt: 'Complete: $\\frac{1}{2} = \\frac{?}{6}$',
          answer: '3',
          numeric_value: 3,
          check_expression: '6/2*1',
          hints: ['What do you multiply 2 by to get 6?', '2 × 3 = 6, so multiply the top by 3 too.'],
          solution: '2 × 3 = 6, so multiply the top by 3: 1 × 3 = **3**. $\\frac{1}{2} = \\frac{3}{6}$.',
          difficulty: 1,
        }),
        q({
          type: 'mcq',
          prompt: 'Which fraction is equivalent to $\\frac{3}{4}$?',
          options: ['3/8', '6/8', '4/3', '6/4'],
          correct_option: 1,
          answer: '6/8',
          hints: ['Multiply top and bottom by the same number.', 'Try multiplying both by 2.'],
          solution: '$\\frac{3\\times2}{4\\times2} = \\frac{6}{8}$.',
          difficulty: 2,
        }),
        q({
          type: 'numeric',
          prompt: 'Simplify $\\frac{8}{12}$ to the form $\\frac{2}{?}$. What is the missing number?',
          answer: '3',
          numeric_value: 3,
          check_expression: '12/4',
          hints: ['8 ÷ 4 = 2. Divide the bottom by the same number.'],
          solution: 'Divide top and bottom by 4: $\\frac{8\\div4}{12\\div4} = \\frac{2}{3}$, so the missing number is **3**.',
          difficulty: 3,
        }),
      ],
    },
    {
      name: 'Comparing fractions',
      explain:
        'To compare fractions with the **same denominator**, compare the numerators: $\\frac{3}{5} > \\frac{2}{5}$ because 3 parts is more than 2 parts of the same size.\n\nWith the **same numerator**, the fraction with the **smaller** denominator is bigger: $\\frac{1}{3} > \\frac{1}{4}$ (sharing with fewer people gives bigger pieces).',
      explainAlt:
        'Picture two equal chocolate bars. One is cut into 3 pieces, the other into 8. One piece of the 3-piece bar is much bigger than one piece of the 8-piece bar. So $\\frac{1}{3} > \\frac{1}{8}$.',
      example:
        '**Worked example.** Which is bigger, $\\frac{2}{3}$ or $\\frac{3}{4}$?\n\n1. Make the denominators the same: 12.\n2. $\\frac{2}{3} = \\frac{8}{12}$ and $\\frac{3}{4} = \\frac{9}{12}$.\n3. 9 > 8, so $\\frac{3}{4}$ is bigger.',
      questions: [
        q({
          type: 'mcq',
          prompt: 'Which is bigger?',
          options: ['1/3', '1/6', 'They are equal'],
          correct_option: 0,
          answer: '1/3',
          hints: ['Same numerator. Which whole is cut into fewer pieces?'],
          solution: 'Both have numerator 1. Thirds are bigger pieces than sixths, so $\\frac{1}{3}$ is bigger.',
          difficulty: 1,
        }),
        q({
          type: 'mcq',
          prompt: 'Which is bigger: $\\frac{2}{3}$ or $\\frac{5}{6}$?',
          options: ['2/3', '5/6', 'They are equal'],
          correct_option: 1,
          answer: '5/6',
          hints: ['Write 2/3 with denominator 6.'],
          solution: '$\\frac{2}{3} = \\frac{4}{6}$ and $\\frac{4}{6} < \\frac{5}{6}$, so $\\frac{5}{6}$ is bigger.',
          difficulty: 3,
        }),
      ],
    },
    {
      name: 'Adding fractions with the same denominator',
      explain:
        'When the denominators are the **same**, add the **numerators** and keep the denominator:\n\n$$\\frac{1}{5} + \\frac{2}{5} = \\frac{3}{5}$$\n\nThe pieces are the same size, so we just count how many pieces we have altogether.',
      explainAlt:
        'You have 1 slice of a pizza cut into 5, and your friend gives you 2 more slices of the same pizza. You now have 3 slices out of 5: $\\frac{3}{5}$. We never add the bottoms: the pizza is still cut into 5!',
      example:
        '**Worked example.** $\\frac{2}{7} + \\frac{4}{7}$\n\n1. Same denominator (7). ✔\n2. Add the tops: 2 + 4 = 6.\n3. Answer: $\\frac{6}{7}$.',
      questions: [
        q({
          type: 'numeric',
          prompt: '$\\frac{1}{4} + \\frac{2}{4} = \\frac{?}{4}$. What is the missing number?',
          answer: '3',
          numeric_value: 3,
          check_expression: '1+2',
          hints: ['Add the top numbers only.'],
          solution: '1 + 2 = **3**, so the answer is $\\frac{3}{4}$.',
          difficulty: 1,
        }),
        q({
          type: 'short',
          prompt: 'Calculate $\\frac{3}{8} + \\frac{4}{8}$. Write your answer as a fraction like 1/2.',
          answer: '7/8',
          accepted_answers: ['7 / 8', '0.875'],
          hints: ['The denominator stays 8.', 'Add 3 + 4.'],
          solution: '3 + 4 = 7, denominator stays 8: $\\frac{7}{8}$.',
          difficulty: 2,
        }),
      ],
    },
  ],
  summary:
    '### What we learned\n- A fraction shows **part of a whole**: numerator (top) / denominator (bottom).\n- **Equivalent fractions** are the same amount: multiply or divide top and bottom by the same number.\n- To **compare**, make the denominators the same.\n- To **add** with the same denominator, add the numerators only.\n\n**Next lesson:** adding fractions with *different* denominators.',
  flashcards: [
    { front: 'What does the denominator tell you?', back: 'How many equal parts the whole is divided into.' },
    { front: 'Is 2/4 equivalent to 1/2?', back: 'Yes: divide top and bottom by 2.' },
    { front: '1/5 + 2/5 = ?', back: '3/5 (add numerators, keep the denominator).' },
    { front: 'Which is bigger: 1/3 or 1/4?', back: '1/3 — thirds are bigger pieces than quarters.' },
  ],
};

// Arabic version of the foundation lesson (same answer keys).
const fractionsAr: SampleLesson = {
  ...fractionsEn,
  key: 'fractions-ar',
  title: 'الكسور',
  language: 'ar',
  concepts: [
    {
      name: 'ما هو الكسر',
      explain:
        '**الكسر** يمثل جزءاً من كل.\n\nتخيّل بيتزا مقسّمة إلى **4 قطع متساوية**. إذا أكلت **قطعة واحدة** فقد أكلت $\\frac{1}{4}$ من البيتزا.\n\n| الجزء | المعنى |\n|---|---|\n| العدد العلوي (**البسط**) | عدد الأجزاء التي نأخذها |\n| العدد السفلي (**المقام**) | عدد الأجزاء المتساوية التي قُسِّم إليها الكل |',
      explainAlt:
        'فكّر في لوح شوكولاتة فيه **5 قطع متساوية**. كل قطعة تساوي $\\frac{1}{5}$ من اللوح. إذا أعطيت صديقك **قطعتين** فقد أعطيته $\\frac{2}{5}$.',
      example:
        '**مثال محلول.** كعكة مقسّمة إلى 8 قطع متساوية، أكلت سارة 3 قطع.\n\n1. عدد القطع الكلي: 8 ← المقام 8.\n2. القطع المأكولة: 3 ← البسط 3.\n3. أكلت سارة $\\frac{3}{8}$ من الكعكة.',
      questions: [
        q({
          type: 'mcq',
          prompt: 'بيتزا مقسّمة إلى 4 قطع متساوية، وأكلت قطعة واحدة. ما الكسر الذي أكلته من البيتزا؟',
          options: ['1/2', '1/4', '4/1', '3/4'],
          correct_option: 1,
          answer: '1/4',
          hints: ['كم عدد القطع المتساوية كلها؟ هذا هو المقام.', 'أكلت قطعة واحدة من 4.'],
          solution: 'عدد القطع 4 (المقام) وأكلت 1 (البسط)، إذن أكلت $\\frac{1}{4}$.',
          difficulty: 1,
        }),
        q({
          type: 'short',
          prompt: 'في الكسر $\\frac{5}{7}$، ما هو **المقام**؟',
          answer: '7',
          accepted_answers: ['سبعة', '٧'],
          hints: ['المقام هو العدد السفلي.'],
          solution: 'المقام هو العدد السفلي: **7**.',
          difficulty: 1,
        }),
      ],
    },
    {
      name: 'الكسور المتكافئة',
      explain:
        'بعض الكسور تبدو مختلفة لكنها **تساوي الكمية نفسها**، وتسمّى **كسوراً متكافئة**.\n\n$\\frac{1}{2}$ من البيتزا يساوي $\\frac{2}{4}$ منها.\n\n**القاعدة:** اضرب (أو اقسم) البسط والمقام في **العدد نفسه**:\n\n$$\\frac{1}{2} = \\frac{1\\times 2}{2\\times 2} = \\frac{2}{4}$$',
      explainAlt:
        'اطوِ ورقة إلى نصفين ولوّن نصفاً: هذا $\\frac{1}{2}$. اطوها مرة أخرى؛ المساحة الملوّنة لم تتغير لكنها أصبحت **2 من 4**: $\\frac{2}{4}$.',
      example:
        '**مثال محلول.** أوجد كسراً مكافئاً لـ $\\frac{2}{3}$ مقامه 9.\n\n1. 3 × **3** = 9.\n2. نضرب البسط في 3: 2 × 3 = 6.\n3. $\\frac{2}{3} = \\frac{6}{9}$.',
      questions: [
        q({
          type: 'numeric',
          prompt: 'أكمل: $\\frac{1}{2} = \\frac{?}{6}$',
          answer: '3',
          numeric_value: 3,
          check_expression: '6/2*1',
          hints: ['في أي عدد نضرب 2 لنحصل على 6؟'],
          solution: '2 × 3 = 6، إذن نضرب البسط في 3: 1 × 3 = **3**.',
          difficulty: 1,
        }),
        q({
          type: 'mcq',
          prompt: 'أي كسر يكافئ $\\frac{3}{4}$؟',
          options: ['3/8', '6/8', '4/3', '6/4'],
          correct_option: 1,
          answer: '6/8',
          hints: ['اضرب البسط والمقام في العدد نفسه.'],
          solution: '$\\frac{3\\times2}{4\\times2} = \\frac{6}{8}$.',
          difficulty: 2,
        }),
      ],
    },
  ],
  summary:
    '### ماذا تعلّمنا\n- الكسر يمثل **جزءاً من كل**: البسط (أعلى) / المقام (أسفل).\n- **الكسور المتكافئة** تساوي الكمية نفسها: نضرب أو نقسم البسط والمقام في العدد نفسه.\n\n**الدرس التالي:** مقارنة الكسور وجمعها.',
  flashcards: [
    { front: 'ماذا يخبرنا المقام؟', back: 'عدد الأجزاء المتساوية التي قُسِّم إليها الكل.' },
    { front: 'هل 2/4 تكافئ 1/2؟', back: 'نعم: نقسم البسط والمقام على 2.' },
  ],
};

// ---------------------------------------------------------------------------
// 2. INTERMEDIATE — Physics: Newton's second law
// ---------------------------------------------------------------------------
const newton: SampleLesson = {
  key: 'newton-en',
  subject: 'physics',
  topicPattern: /newton|force|second law|نيوتن|القوة/i,
  title: "Newton's second law",
  level: 'intermediate',
  language: 'en',
  concepts: [
    {
      name: 'Net force',
      explain:
        'Several forces can act on an object at once. The **net (resultant) force** is their vector sum.\n\nAlong one line, choose a positive direction, then add forces with signs:\n\n$$F_{net} = \\sum F$$\n\nIf the net force is zero, the velocity does not change (Newton\'s first law).',
      explainAlt:
        'Picture a tug-of-war. Team A pulls left with 300 N, team B pulls right with 250 N. The rope accelerates towards A because the **net** force is 50 N to the left. Only the *unbalanced* part of the forces changes motion.',
      example:
        '**Worked example.** A box is pushed right with 40 N while friction acts left with 15 N.\n\nTake right as positive: $F_{net} = 40 - 15 = 25\\,\\text{N}$ to the right.',
      questions: [
        q({
          type: 'numeric',
          prompt: 'A cart is pulled east with 120 N and west with 45 N. What is the magnitude of the net force in newtons?',
          answer: '75',
          numeric_value: 75,
          check_expression: '120-45',
          tolerance: 0.01,
          hints: ['The forces act in opposite directions, so they partly cancel.', 'Subtract the smaller force from the larger.'],
          solution: 'Take east as positive: $F_{net} = 120 - 45 = 75\\,\\text{N}$ east.',
          difficulty: 2,
        }),
        q({
          type: 'mcq',
          prompt: 'A book rests on a table. Which statement is correct?',
          options: [
            'There are no forces on the book.',
            'The forces on the book are balanced, so the net force is zero.',
            'Gravity is larger than the normal force.',
            'The net force points downwards.',
          ],
          correct_option: 1,
          answer: 'The forces on the book are balanced, so the net force is zero.',
          hints: ['Is the book accelerating?'],
          solution: 'The book is not accelerating, so gravity and the normal force are balanced: $F_{net}=0$.',
          difficulty: 2,
        }),
      ],
    },
    {
      name: 'F = ma',
      explain:
        "Newton's second law: the acceleration of an object is proportional to the net force and inversely proportional to its mass:\n\n$$F_{net} = m\\,a$$\n\nUnits: $1\\,\\text{N} = 1\\,\\text{kg·m/s}^2$. Acceleration points in the same direction as the net force.",
      explainAlt:
        'Push an empty shopping trolley and a full one with the same force. The empty one (small $m$) speeds up quickly; the full one (large $m$) barely changes speed. Doubling the force doubles the acceleration; doubling the mass halves it.',
      example:
        '**Worked example.** What net force gives a 1200 kg car an acceleration of $2.5\\,\\text{m/s}^2$?\n\n$F = ma = 1200 \\times 2.5 = 3000\\,\\text{N}$.',
      questions: [
        q({
          type: 'numeric',
          prompt: 'A 4 kg box accelerates at $3\\,\\text{m/s}^2$. What net force (in N) acts on it?',
          answer: '12',
          numeric_value: 12,
          check_expression: '4*3',
          tolerance: 0.01,
          hints: ['Use $F = ma$.'],
          solution: '$F = ma = 4 \\times 3 = 12\\,\\text{N}$.',
          difficulty: 2,
        }),
        q({
          type: 'mcq',
          prompt: 'The net force on an object is doubled and its mass is also doubled. What happens to its acceleration?',
          options: ['It doubles', 'It halves', 'It stays the same', 'It quadruples'],
          correct_option: 2,
          answer: 'It stays the same',
          hints: ['$a = F/m$. What happens to a fraction if top and bottom both double?'],
          solution: '$a = \\frac{2F}{2m} = \\frac{F}{m}$, so the acceleration is unchanged.',
          difficulty: 3,
        }),
      ],
    },
    {
      name: 'Finding acceleration',
      explain:
        'Rearrange the law to find acceleration:\n\n$$a = \\frac{F_{net}}{m}$$\n\nAlways find the **net** force first, then divide by the mass.',
      explainAlt:
        'Think of the net force as "how hard the world pushes overall" and mass as "how stubborn the object is". Acceleration = push ÷ stubbornness.',
      example:
        '**Worked example.** A 50 kg sled is pulled with 180 N while friction is 30 N.\n\n1. $F_{net} = 180 - 30 = 150\\,\\text{N}$\n2. $a = 150 / 50 = 3\\,\\text{m/s}^2$',
      questions: [
        q({
          type: 'numeric',
          prompt: 'A 2000 kg truck has a net forward force of 5000 N. What is its acceleration in $\\text{m/s}^2$?',
          answer: '2.5',
          numeric_value: 2.5,
          check_expression: '5000/2000',
          tolerance: 0.01,
          hints: ['Use $a = F/m$.'],
          solution: '$a = 5000 / 2000 = 2.5\\,\\text{m/s}^2$.',
          difficulty: 3,
        }),
        q({
          type: 'numeric',
          prompt: 'A 25 kg crate is pushed with 160 N; friction is 60 N. Find the acceleration in $\\text{m/s}^2$.',
          answer: '4',
          numeric_value: 4,
          check_expression: '(160-60)/25',
          tolerance: 0.01,
          hints: ['Find the net force first.', '$F_{net} = 160 - 60$.'],
          solution: '$F_{net} = 100\\,\\text{N}$, so $a = 100/25 = 4\\,\\text{m/s}^2$.',
          difficulty: 4,
        }),
      ],
    },
    {
      name: 'Applying the law in real situations',
      explain:
        'In real problems, draw a **free-body diagram**, list every force, choose a positive direction, find $F_{net}$, then use $F_{net}=ma$. You can also work backwards from a measured acceleration to an unknown force such as friction.',
      explainAlt:
        'Solve real problems like a detective: (1) sketch the object, (2) arrows for every force, (3) pick "positive", (4) add the arrows, (5) only then use $F = ma$.',
      example:
        '**Worked example.** A 70 kg skier accelerates down a slope at $1.5\\,\\text{m/s}^2$. The driving force along the slope is 245 N. What is the friction force?\n\n$F_{net} = ma = 70 \\times 1.5 = 105\\,\\text{N}$, so friction $= 245 - 105 = 140\\,\\text{N}$.',
      questions: [
        q({
          type: 'numeric',
          prompt: 'A 1500 kg car brakes from moving forward with a deceleration of $6\\,\\text{m/s}^2$. What is the magnitude of the braking force in N?',
          answer: '9000',
          numeric_value: 9000,
          check_expression: '1500*6',
          tolerance: 1,
          hints: ['Deceleration is just acceleration opposite to the motion. Use the size.'],
          solution: '$F = ma = 1500 \\times 6 = 9000\\,\\text{N}$ (opposite to the motion).',
          difficulty: 3,
        }),
        q({
          type: 'short',
          prompt: 'An astronaut pushes a 100 kg toolbox in space with 20 N. A student says "it won\'t move because there is no gravity." Explain what actually happens.',
          answer: 'It accelerates at 0.2 m/s^2 because F = ma does not depend on gravity; mass still resists acceleration.',
          accepted_answers: [],
          hints: ['Does $F=ma$ mention gravity?', 'Mass (inertia) exists even without weight.'],
          solution: 'Mass does not depend on gravity. $a = 20/100 = 0.2\\,\\text{m/s}^2$, so the toolbox accelerates slowly in the direction of the push.',
          difficulty: 5,
        }),
      ],
    },
  ],
  summary:
    "### Key ideas\n- The **net force** is the vector sum of all forces.\n- $F_{net} = ma$; acceleration points along the net force.\n- Find $F_{net}$ first, then $a = F_{net}/m$.\n- Mass (inertia) matters even without gravity.\n\n**Next lesson:** Newton's third law and interaction pairs.",
  flashcards: [
    { front: "State Newton's second law.", back: '$F_{net} = ma$ — acceleration is proportional to net force and inversely proportional to mass.' },
    { front: '1 newton in base units?', back: '1 kg·m/s²' },
    { front: 'Net force on an object moving at constant velocity?', back: 'Zero.' },
    { front: 'First step in a force problem?', back: 'Draw a free-body diagram and find the net force.' },
  ],
};

// ---------------------------------------------------------------------------
// 3. ADVANCED — Computer science: Recursion
// ---------------------------------------------------------------------------
const recursion: SampleLesson = {
  key: 'recursion-en',
  subject: 'computer_science',
  topicPattern: /recurs|العود|الاستدعاء الذاتي/i,
  title: 'Recursion',
  level: 'advanced',
  language: 'en',
  concepts: [
    {
      name: 'Base case and recursive case',
      explain:
        'A recursive function solves a problem by calling itself on a **smaller instance**. It needs:\n\n1. a **base case** that returns directly, and\n2. a **recursive case** that makes progress towards the base case.\n\n```python\ndef factorial(n):\n    if n == 0:          # base case\n        return 1\n    return n * factorial(n - 1)  # recursive case\n```',
      explainAlt:
        'Russian dolls: to count the dolls, open one and count the rest the same way, until you reach the solid doll that cannot be opened (the base case). Without the solid doll you would open forever — that is a missing base case (stack overflow).',
      example:
        '**Worked example.** Sum of a list:\n\n```python\ndef total(xs):\n    if not xs:\n        return 0\n    return xs[0] + total(xs[1:])\n```\n`total([2, 5, 1])` = 2 + (5 + (1 + 0)) = 8.',
      questions: [
        q({
          type: 'numeric',
          prompt: 'Using the `factorial` function above, what does `factorial(5)` return?',
          answer: '120',
          numeric_value: 120,
          check_expression: '5*4*3*2*1',
          hints: ['factorial(5) = 5 × factorial(4).'],
          solution: '5 × 4 × 3 × 2 × 1 × 1 = **120**.',
          difficulty: 2,
        }),
        q({
          type: 'mcq',
          prompt: 'What happens when this runs?\n```python\ndef f(n):\n    return n + f(n - 1)\nf(3)\n```',
          options: ['Returns 6', 'Returns 3', 'RecursionError (no base case)', 'Returns 0'],
          correct_option: 2,
          answer: 'RecursionError (no base case)',
          hints: ['When does the recursion stop?'],
          solution: 'There is no base case, so calls continue until Python raises `RecursionError`.',
          difficulty: 3,
        }),
      ],
    },
    {
      name: 'Tracing the call stack',
      explain:
        'Each call gets its own **stack frame** holding its local variables. Calls are pushed until the base case, then results are returned and frames are popped in reverse order. The maximum depth determines the extra memory: $O(\\text{depth})$.',
      explainAlt:
        'Think of a stack of sticky notes: each call writes "waiting for the answer to f(n-1)" and puts a note on top. When the base case answers, notes are removed from the top one by one, each finishing its calculation.',
      example:
        '**Worked example.** `fib(4)` with `fib(n) = fib(n-1) + fib(n-2)`, `fib(0)=0`, `fib(1)=1`:\n\nfib(4) → fib(3) + fib(2) → (fib(2)+fib(1)) + (fib(1)+fib(0)) → ... = 3. Maximum stack depth is 4 frames below the first call.',
      questions: [
        q({
          type: 'numeric',
          prompt: 'How many times in total is `fib` called (including the first call) when computing `fib(4)` with the naive definition above?',
          answer: '9',
          numeric_value: 9,
          check_expression: '9',
          hints: ['Draw the call tree.', 'calls(n) = 1 + calls(n-1) + calls(n-2), calls(0)=calls(1)=1.'],
          solution: 'calls(2)=3, calls(3)=1+3+1=5, calls(4)=1+5+3=**9**.',
          difficulty: 4,
        }),
        q({
          type: 'short',
          prompt: 'Why does a recursive function to sum a list of 1,000,000 numbers fail in standard Python, even with a correct base case?',
          answer: 'It exceeds the maximum recursion depth / call stack limit (about 1000 frames by default), causing RecursionError; Python has no tail-call optimisation.',
          hints: ['Each call adds a frame. How many frames would there be?'],
          solution: 'Depth would be 1,000,000 frames, far above CPython\'s default limit (~1000) and with no tail-call optimisation, so it raises `RecursionError`. Use iteration instead.',
          difficulty: 4,
        }),
      ],
    },
    {
      name: 'Recursion vs iteration and complexity',
      explain:
        'Recursion can be elegant but may repeat work. Naive `fib` is $O(\\varphi^n)$ time because sub-problems overlap. **Memoisation** stores results so each sub-problem is solved once: $O(n)$ time and space. Any recursion can be rewritten iteratively with an explicit stack.',
      explainAlt:
        'Naive Fibonacci is like asking your whole family the same question again and again. Memoisation is writing the answer on the fridge the first time.',
      example:
        '```python\nfrom functools import lru_cache\n\n@lru_cache(None)\ndef fib(n):\n    return n if n < 2 else fib(n-1) + fib(n-2)\n```\nNow `fib(80)` returns instantly.',
      questions: [
        q({
          type: 'mcq',
          prompt: 'What is the time complexity of memoised Fibonacci `fib(n)`?',
          options: ['O(1)', 'O(log n)', 'O(n)', 'O(2^n)'],
          correct_option: 2,
          answer: 'O(n)',
          hints: ['How many distinct sub-problems are there?'],
          solution: 'There are $n+1$ distinct sub-problems, each solved once in $O(1)$: **O(n)**.',
          difficulty: 3,
        }),
        q({
          type: 'expression',
          prompt: 'A recursive function on input size $n$ makes one recursive call on size $n-1$ and does constant work. Write the number of calls $T(n)$ as an expression in $n$ if $T(0)=1$.',
          answer: 'n+1',
          hints: ['T(n) = T(n-1) + 1.'],
          solution: '$T(n) = T(n-1) + 1$, $T(0)=1$ ⇒ $T(n) = n + 1$.',
          difficulty: 4,
        }),
      ],
    },
    {
      name: 'Divide and conquer',
      explain:
        'Divide-and-conquer algorithms split a problem into independent parts, solve them recursively and combine the results. **Merge sort** splits the list in half, sorts each half, and merges in linear time:\n\n$$T(n) = 2T(n/2) + O(n) \\Rightarrow O(n \\log n)$$',
      explainAlt:
        'Sorting a huge pile of exam papers with friends: split the pile, each friend sorts their half (and may split again), then you merge two sorted piles by repeatedly taking the smaller top paper.',
      example:
        'merge_sort([5, 2, 4, 1]) → merge(sort([5,2]), sort([4,1])) → merge([2,5],[1,4]) → [1,2,4,5].',
      questions: [
        q({
          type: 'numeric',
          prompt: 'Merge sort is applied to a list of 16 elements. How many levels of splitting are there below the original list (until single elements)?',
          answer: '4',
          numeric_value: 4,
          check_expression: 'log(16)/log(2)',
          hints: ['Each level halves the size. 16 → 8 → ...'],
          solution: '16 → 8 → 4 → 2 → 1: **4** levels ($\\log_2 16$).',
          difficulty: 3,
        }),
        q({
          type: 'short',
          prompt: 'Design challenge: describe a recursive algorithm to compute $x^n$ (integer $n \\ge 0$) in $O(\\log n)$ multiplications.',
          answer: 'Exponentiation by squaring: if n == 0 return 1; compute h = pow(x, n//2); return h*h if n even else h*h*x.',
          hints: ['$x^{n} = (x^{n/2})^2$ when n is even.', 'Compute the half power once and reuse it.'],
          solution: '`pow(x,n)`: base case n=0 → 1. Let h = pow(x, n//2). Return h*h if n is even, else h*h*x. The exponent halves each call, so there are $O(\\log n)$ calls.',
          difficulty: 5,
        }),
      ],
    },
  ],
  summary:
    '### Key ideas\n- Every recursion needs a **base case** and progress towards it.\n- Each call uses a **stack frame**; depth = extra memory.\n- Overlapping sub-problems → **memoise**.\n- **Divide and conquer**: $T(n)=2T(n/2)+O(n)$ gives $O(n\\log n)$.\n\n**Next lesson:** dynamic programming (bottom-up).',
  flashcards: [
    { front: 'Two parts of every recursive function?', back: 'A base case and a recursive case that moves towards it.' },
    { front: 'Why is naive fib slow?', back: 'Overlapping sub-problems are recomputed: exponential time.' },
    { front: 'Merge sort complexity?', back: 'O(n log n) time, O(n) extra space.' },
    { front: 'Fix for deep recursion in Python?', back: 'Rewrite iteratively (explicit loop or stack).' },
  ],
};

export const SAMPLE_LESSONS: SampleLesson[] = [fractionsEn, fractionsAr, newton, recursion];

export function findSampleLesson(subject: string, topic: string, language: string): SampleLesson | null {
  const wantsArabic = /^ar|arabic|عرب/i.test(language);
  const matches = SAMPLE_LESSONS.filter((l) => l.topicPattern.test(topic) || l.topicPattern.test(subject));
  if (!matches.length) return null;
  return matches.find((l) => (l.language === 'ar') === wantsArabic) ?? matches[0];
}
