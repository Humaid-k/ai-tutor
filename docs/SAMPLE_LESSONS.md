# Sample lessons (three proficiency levels)

These transcripts were **recorded from the running application** (production build, PostgreSQL 16) using the
built-in offline demo tutor, by a script calling the HTTP API: register → add subject → start a *Learn* session →
answer the 3 diagnostic questions → practise → use a hint → answer wrongly → press **Next concept** →
press **Summary**. Nothing below was hand-edited except removing repeated status lines.

The demo tutor replays hand-written lesson content, so wording is fixed; with a real AI provider the
explanations are generated, but **the same platform logic** applies: answer keys stay on the server,
numeric/MCQ/expression answers are checked by the rule-based checker, mastery and difficulty adapt, the
prerequisite gate blocks moving on, and flashcards are created from the summary.

| Lesson | Starting level chosen | Diagnostic result | What it demonstrates |
|---|---|---|---|
| Fractions (mathematics) | Foundation | 3/3 → moved **up** to Beginner | Diagnostic-based level change, hint, prerequisite block |
| Newton's second law (physics) | Intermediate | 2/3 → stays Intermediate | Worked examples with LaTeX, concept progression |
| Recursion (computer science) | Advanced | 2/3 → stays Advanced | Code, complexity, multi-step reasoning |

An Arabic version of the Foundation lesson is also included (choose *Teach me in: Arabic*).

## Foundation — Mathematics: Fractions

**Tutor**:

Hello! 👋 Today we are learning **Fractions**. First, 3 quick questions so I can find the right starting point for you. Don't worry about mistakes — they help me help you.

> **Question (mcq, difficulty 1/5):** A pizza is cut into 4 equal slices. You eat 1 slice. What fraction of the pizza did you eat?
> A. 1/2
> B. 1/4
> C. 4/1
> D. 3/4

> **Learner:** B) 1/4

**Tutor** — _correct, rule_:

Thanks! Here is the next one.

> **Question (mcq, difficulty 2/5):** Which fraction is equivalent to $\frac{3}{4}$?
> A. 3/8
> B. 6/8
> C. 4/3
> D. 6/4

> **Learner:** B) 6/8

**Tutor** — _correct, rule_:

Thanks! Here is the next one.

> **Question (mcq, difficulty 3/5):** Which is bigger: $\frac{2}{3}$ or $\frac{5}{6}$?
> A. 2/3
> B. 5/6
> C. They are equal

> **Learner:** B) 5/6

**Tutor** — _correct, rule_:

Thank you! That was the last diagnostic question.

> _Platform: You answered all 3 diagnostic questions correctly, so we will start one level higher (beginner). You can change this at any time._

**Tutor**:

A **fraction** shows part of a whole.

Imagine a pizza cut into **4 equal slices**. If you eat **1** slice, you ate $\frac{1}{4}$ of the pizza.

| Part | Meaning |
|---|---|
| Top number (**numerator**) | how many parts we have |
| Bottom number (**denominator**) | how many equal parts the whole is cut into |

**Worked example.** A cake is cut into 8 equal pieces. Sara eats 3 pieces.

1. Total equal pieces: 8 → the denominator is 8.
2. Pieces eaten: 3 → the numerator is 3.
3. Sara ate $\frac{3}{8}$ of the cake.

Try this one:

> **Question (numeric, difficulty 2/5):** A bag has 10 marbles. 3 are red. The fraction of red marbles is $\frac{3}{?}$. What number goes in place of the question mark?

> **Learner:** 10

**Tutor** — _correct, rule_:

Well done, exactly right! ✅

Try this one:

> **Question (short, difficulty 1/5):** In the fraction $\frac{5}{7}$, what is the **denominator**?

> 💡 _Hint shown: The denominator is the bottom number._

> **Learner:** 999

**Tutor** — _incorrect, rule_:

Not quite yet — and that is okay.

Have another go! You can press **Hint** if you would like a clue.

**Tutor**:

Before we move on: Your answers on this concept so far (2 correct of 3) suggest it is not secure yet. The next concept builds on it, so let's practise a little more first.

Let me recap the key idea.

Think of a chocolate bar with **5 equal pieces**. Each piece is $\frac{1}{5}$ of the bar. If you share **2** pieces with a friend, you gave away $\frac{2}{5}$.

The bottom number tells you *how many pieces in total*, the top number tells you *how many pieces we are talking about*.

Try this one:

> **Question (mcq, difficulty 1/5):** A pizza is cut into 4 equal slices. You eat 1 slice. What fraction of the pizza did you eat?
> A. 1/2
> B. 1/4
> C. 4/1
> D. 3/4

> _Adaptation (prerequisite_block): Your answers on this concept so far (2 correct of 3) suggest it is not secure yet. The next concept builds on it, so let's practise a little more first._

**Tutor**:

### What we learned
- A fraction shows **part of a whole**: numerator (top) / denominator (bottom).
- **Equivalent fractions** are the same amount: multiply or divide top and bottom by the same number.
- To **compare**, make the denominators the same.
- To **add** with the same denominator, add the numerators only.

**Next lesson:** adding fractions with *different* denominators.


_Final level: beginner · working difficulty 2/5 · notices: level_suggestion, prerequisite_block_


## Intermediate — Physics: Newton's second law

**Tutor**:

Hello! 👋 Today we are learning **Newton's second law**. First, 3 quick questions so I can find the right starting point for you. Don't worry about mistakes — they help me help you.

> **Question (numeric, difficulty 2/5):** A cart is pulled east with 120 N and west with 45 N. What is the magnitude of the net force in newtons?

> **Learner:** 75

**Tutor** — _correct, rule_:

Thanks! Here is the next one.

> **Question (numeric, difficulty 2/5):** A 4 kg box accelerates at $3\,\text{m/s}^2$. What net force (in N) acts on it?

> **Learner:** 12

**Tutor** — _correct, rule_:

Thanks! Here is the next one.

> **Question (numeric, difficulty 3/5):** A 2000 kg truck has a net forward force of 5000 N. What is its acceleration in $\text{m/s}^2$?

> **Learner:** 3

**Tutor** — _incorrect, rule_:

Thank you! That was the last diagnostic question.

> _Platform: The diagnostic results fit the intermediate level, so we will start there._

**Tutor**:

Several forces can act on an object at once. The **net (resultant) force** is their vector sum.

Along one line, choose a positive direction, then add forces with signs:

$$F_{net} = \sum F$$

If the net force is zero, the velocity does not change (Newton's first law).

**Worked example.** A box is pushed right with 40 N while friction acts left with 15 N.

Take right as positive: $F_{net} = 40 - 15 = 25\,\text{N}$ to the right.

Try this one:

> **Question (mcq, difficulty 2/5):** A book rests on a table. Which statement is correct?
> A. There are no forces on the book.
> B. The forces on the book are balanced, so the net force is zero.
> C. Gravity is larger than the normal force.
> D. The net force points downwards.

> **Learner:** B) The forces on the book are balanced, so the net force is zero.

**Tutor** — _correct, rule_:

Well done, exactly right! ✅

You have shown you understand this concept. Press **Next concept** when you are ready.

**Tutor**:

### F = ma

Newton's second law: the acceleration of an object is proportional to the net force and inversely proportional to its mass:

$$F_{net} = m\,a$$

Units: $1\,\text{N} = 1\,\text{kg·m/s}^2$. Acceleration points in the same direction as the net force.

**Worked example.** What net force gives a 1200 kg car an acceleration of $2.5\,\text{m/s}^2$?

$F = ma = 1200 \times 2.5 = 3000\,\text{N}$.

Try this one:

> **Question (mcq, difficulty 3/5):** The net force on an object is doubled and its mass is also doubled. What happens to its acceleration?
> A. It doubles
> B. It halves
> C. It stays the same
> D. It quadruples


**Tutor**:

### Key ideas
- The **net force** is the vector sum of all forces.
- $F_{net} = ma$; acceleration points along the net force.
- Find $F_{net}$ first, then $a = F_{net}/m$.
- Mass (inertia) matters even without gravity.

**Next lesson:** Newton's third law and interaction pairs.


_Final level: intermediate · working difficulty 3/5 · notices: level_suggestion_


## Advanced — Computer science: Recursion

**Tutor**:

Hello! 👋 Today we are learning **Recursion**. First, 3 quick questions so I can find the right starting point for you. Don't worry about mistakes — they help me help you.

> **Question (numeric, difficulty 2/5):** Using the `factorial` function above, what does `factorial(5)` return?

> **Learner:** 120

**Tutor** — _correct, rule_:

Thanks! Here is the next one.

> **Question (numeric, difficulty 4/5):** How many times in total is `fib` called (including the first call) when computing `fib(4)` with the naive definition above?

> **Learner:** 9

**Tutor** — _correct, rule_:

Thanks! Here is the next one.

> **Question (mcq, difficulty 3/5):** What is the time complexity of memoised Fibonacci `fib(n)`?
> A. O(1)
> B. O(log n)
> C. O(n)
> D. O(2^n)

> **Learner:** A) O(1)

**Tutor** — _incorrect, rule_:

Thank you! That was the last diagnostic question.

> _Platform: The diagnostic results fit the advanced level, so we will start there._

**Tutor**:

A recursive function solves a problem by calling itself on a **smaller instance**. It needs:

1. a **base case** that returns directly, and
2. a **recursive case** that makes progress towards the base case.

```python
def factorial(n):
    if n == 0:          # base case
        return 1
    return n * factorial(n - 1)  # recursive case
```

**Worked example.** Sum of a list:

```python
def total(xs):
    if not xs:
        return 0
    return xs[0] + total(xs[1:])
```
`total([2, 5, 1])` = 2 + (5 + (1 + 0)) = 8.

Try this one:

> **Question (mcq, difficulty 3/5):** What happens when this runs?
> ```python
> def f(n):
>     return n + f(n - 1)
> f(3)
> ```
> A. Returns 6
> B. Returns 3
> C. RecursionError (no base case)
> D. Returns 0

> **Learner:** C) RecursionError (no base case)

**Tutor** — _correct, rule_:

Well done, exactly right! ✅

You have shown you understand this concept. Press **Next concept** when you are ready.

**Tutor**:

### Tracing the call stack

Each call gets its own **stack frame** holding its local variables. Calls are pushed until the base case, then results are returned and frames are popped in reverse order. The maximum depth determines the extra memory: $O(\text{depth})$.

**Worked example.** `fib(4)` with `fib(n) = fib(n-1) + fib(n-2)`, `fib(0)=0`, `fib(1)=1`:

fib(4) → fib(3) + fib(2) → (fib(2)+fib(1)) + (fib(1)+fib(0)) → ... = 3. Maximum stack depth is 4 frames below the first call.

Try this one:

> **Question (short, difficulty 4/5):** Why does a recursive function to sum a list of 1,000,000 numbers fail in standard Python, even with a correct base case?


**Tutor**:

### Key ideas
- Every recursion needs a **base case** and progress towards it.
- Each call uses a **stack frame**; depth = extra memory.
- Overlapping sub-problems → **memoise**.
- **Divide and conquer**: $T(n)=2T(n/2)+O(n)$ gives $O(n\log n)$.

**Next lesson:** dynamic programming (bottom-up).


_Final level: advanced · working difficulty 3/5 · notices: level_suggestion_


