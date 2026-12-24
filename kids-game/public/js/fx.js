// Celebration effects, drawn on one canvas above the game. The canvas ignores touches and stops when empty.

const COLORS = ['#e5383b', '#2274d5', '#ffd60a', '#2f9e44', '#ff7b00', '#8338ec', '#ff5fa2', '#fff'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const between = (a, b) => a + Math.random() * (b - a);
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const LIMIT = 420;

const canvas = document.createElement('canvas');
canvas.className = 'fx';
canvas.setAttribute('aria-hidden', 'true');
document.body.append(canvas);
const c = canvas.getContext('2d');
let W = 0;
let H = 0;
function fit() {
  const k = Math.min(1.5, devicePixelRatio || 1);
  W = innerWidth;
  H = innerHeight;
  canvas.width = W * k;
  canvas.height = H * k;
  c.setTransform(k, 0, 0, k, 0, 0);
}
addEventListener('resize', fit);
fit();

const outline = (points) => new Path2D(`M${points.map((p) => p.join(' ')).join('L')}Z`);
const star = outline(Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 0.45 : 1;
  const a = (i * Math.PI) / 5 - Math.PI / 2;
  return [r * Math.cos(a), r * Math.sin(a)];
}));
const heart = new Path2D('M0 .95C-.8 .35-1.1-.1-1-.5-.85-1-.2-1.05 0-.5 .2-1.05 .85-1 1-.5 1.1-.1 .8 .35 0 .95Z');
const strip = outline([[-0.5, -1], [0.5, -1], [0.5, 1], [-0.5, 1]]);
const dot = new Path2D();
dot.arc(0, 0, 1, 0, 7);
const PATHS = { star, heart, strip, dot };

let bits = [];
let running = false;
let last = 0;
function frame(now) {
  const dt = Math.min(0.04, (now - last) / 1000);
  last = now;
  c.clearRect(0, 0, W, H);
  bits = bits.filter((b) => {
    b.age += dt;
    if (b.age < 0) return true;
    b.vy += b.fall * dt;
    const drag = 1 - b.drag * dt;
    b.vx *= drag;
    b.vy *= drag;
    b.x += (b.vx + (b.sway ? Math.sin(b.age * 4 + b.turn) * b.sway : 0)) * dt;
    b.y += b.vy * dt;
    if (b.age > b.life || b.y > H + 40) {
      b.end?.(b);
      return false;
    }
    c.save();
    c.globalAlpha = Math.min(1, (b.life - b.age) * 2.5);
    c.translate(b.x, b.y);
    c.rotate(b.turn + b.spin * b.age);
    const flutter = b.shape === 'strip' ? Math.cos(b.age * 9 + b.turn) : 1;
    c.scale(b.size * (Math.abs(flutter) < 0.15 ? 0.15 : flutter), b.size);
    c.fillStyle = b.color;
    c.fill(PATHS[b.shape]);
    c.restore();
    return true;
  });
  if (bits.length) requestAnimationFrame(frame);
  else {
    running = false;
    c.clearRect(0, 0, W, H);
  }
}
function add(b) {
  if (calm.matches || bits.length > LIMIT) return;
  bits.push({ age: 0, life: 1.2, vx: 0, vy: 0, fall: 500, drag: 1.2, turn: between(0, 6), spin: between(-5, 5), size: 8, shape: 'dot', color: pick(COLORS), ...b });
  if (!running) {
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }
}
export function clearFx() { bits = []; }

/** A burst of pieces from one point. */
export function burst(x, y, { n = 26, speed = 420, shapes = ['star', 'dot', 'strip'], colors = COLORS, size = [6, 13], wait = 0, fall = 600 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = between(0, Math.PI * 2);
    const v = speed * between(0.35, 1);
    add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.25, age: -wait, life: between(0.8, 1.5), size: between(...size), shape: pick(shapes), color: pick(colors), fall });
  }
}
export function burstAt(el, options) {
  const r = el?.getBoundingClientRect();
  if (r?.width) burst(r.x + r.width / 2, r.y + r.height / 2, options);
}

/* Whole-screen shows. A different one plays each time. */
const SHOWS = {
  fireworks(bang) {
    for (let k = 0; k < 9; k++) {
      const wait = k * 0.5;
      const x = between(0.12, 0.88) * W;
      const color = pick(COLORS);
      add({ x, y: H, vy: -H * between(1.15, 1.45), fall: H * 1.15, drag: 0, age: -wait, life: 0.75, size: 5, color: '#fff',
        end: (b) => {
          bang();
          for (let i = 0; i < 38; i++) {
            const a = (i / 38) * Math.PI * 2;
            const v = i % 2 ? 330 : 210;
            add({ x: b.x, y: b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, fall: 130, drag: 1.6, life: between(1, 1.6), size: i % 2 ? 8 : 5, shape: i % 2 ? 'star' : 'dot', color: i % 2 ? color : '#fff' });
          }
        } });
    }
  },
  cannons(bang) {
    for (let k = 0; k < 4; k++) {
      setTimeout(bang, k * 900);
      for (const side of [0, 1]) for (let i = 0; i < 26; i++) {
        add({ x: side * W, y: H * 0.95, vx: (side ? -1 : 1) * between(0.25, 1.1) * Math.max(W, 500), vy: -H * between(0.9, 1.7), fall: H * 1.1, drag: 0.7, age: -k * 0.9, life: 3.4, size: between(6, 11), shape: 'strip', sway: 40 });
      }
    }
  },
  stars() {
    for (let i = 0; i < 110; i++) add({ x: between(0, W), y: -20, vy: between(120, 260), fall: 40, drag: 0, age: -between(0, 3.5), life: 7, size: between(8, 20), shape: 'star', color: pick(['#ffd60a', '#fff', '#ffb703', '#ff5fa2']), sway: 50, spin: between(-2, 2) });
  },
  hearts() {
    for (let i = 0; i < 90; i++) add({ x: between(0, W), y: H + 20, vy: -between(180, 380), fall: 0, drag: 0, age: -between(0, 3.2), life: between(3, 5), size: between(9, 24), shape: pick(['heart', 'heart', 'dot']), color: pick(['#ff5fa2', '#e5383b', '#ffd60a', '#fff']), sway: 60, spin: 0, turn: 0 });
  },
};
let order = [];
export function show(bang = () => {}) {
  if (calm.matches) return;
  if (!order.length) order = Object.keys(SHOWS).sort(() => Math.random() - 0.5);
  SHOWS[order.pop()](bang);
}
