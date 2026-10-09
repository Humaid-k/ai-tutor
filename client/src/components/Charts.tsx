// Small dependency-free SVG charts. Inputs come from our own server (sampled
// plot data) or from the model as JSON, never as raw SVG/HTML.

interface Pt {
  x: number;
  y: number | null;
}

const W = 420;
const H = 220;
const PAD = 32;

function niceRange(values: number[]) {
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) {
    min -= 1;
    max += 1;
  }
  return [min, max];
}

export function LinePlot({ title, points, yMin, yMax, ariaLabel }: { title?: string; points: Pt[]; yMin?: number; yMax?: number; ariaLabel?: string }) {
  const ys = points.map((p) => p.y).filter((y): y is number => y !== null);
  if (!ys.length) return null;
  const [x0, x1] = niceRange(points.map((p) => p.x));
  let [y0, y1] = niceRange(ys);
  if (yMin !== undefined) y0 = yMin;
  if (yMax !== undefined) y1 = yMax;
  const sx = (x: number) => PAD + ((x - x0) / (x1 - x0)) * (W - 2 * PAD);
  const sy = (y: number) => H - PAD - ((y - y0) / (y1 - y0)) * (H - 2 * PAD);
  let d = '';
  let pen = false;
  for (const p of points) {
    if (p.y === null || p.y < y0 - (y1 - y0) || p.y > y1 + (y1 - y0)) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)} `;
    pen = true;
  }
  const zeroY = y0 < 0 && y1 > 0 ? sy(0) : null;
  const zeroX = x0 < 0 && x1 > 0 ? sx(0) : null;
  return (
    <figure className="chart" style={{ margin: '0.5rem 0', maxWidth: 520 }}>
      {title && <figcaption className="chart-title">{title}</figcaption>}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel ?? title ?? 'graph'} style={{ direction: "ltr" }}>
        <line className="axis" x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} />
        <line className="axis" x1={PAD} y1={PAD} x2={PAD} y2={H - PAD} />
        {zeroY !== null && <line className="axis" x1={PAD} y1={zeroY} x2={W - PAD} y2={zeroY} strokeDasharray="4 3" />}
        {zeroX !== null && <line className="axis" x1={zeroX} y1={PAD} x2={zeroX} y2={H - PAD} strokeDasharray="4 3" />}
        <path className="line" d={d} />
        <text x={PAD} y={H - 10}>{fmtNum(x0)}</text>
        <text x={W - PAD} y={H - 10} textAnchor="end">{fmtNum(x1)}</text>
        <text x={4} y={H - PAD}>{fmtNum(y0)}</text>
        <text x={4} y={PAD + 4}>{fmtNum(y1)}</text>
      </svg>
    </figure>
  );
}

export function BarChart({ title, labels, values, max }: { title?: string; labels: string[]; values: number[]; max?: number }) {
  const n = Math.min(labels.length, values.length);
  if (!n) return null;
  const top = max ?? Math.max(...values.slice(0, n), 1);
  const bw = (W - 2 * PAD) / n;
  return (
    <figure className="chart" style={{ margin: '0.5rem 0', maxWidth: 520 }}>
      {title && <figcaption className="chart-title">{title}</figcaption>}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title ?? 'bar chart'} style={{ direction: "ltr" }}>
        <line className="axis" x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} />
        {values.slice(0, n).map((v, i) => {
          const h = (Math.max(0, v) / top) * (H - 2 * PAD);
          return (
            <g key={i}>
              <rect className="bar" x={PAD + i * bw + bw * 0.15} y={H - PAD - h} width={bw * 0.7} height={h} rx={3}>
                <title>{`${labels[i]}: ${fmtNum(v)}`}</title>
              </rect>
              <text x={PAD + i * bw + bw / 2} y={H - 12} textAnchor="middle">
                {labels[i].length > 10 ? labels[i].slice(0, 9) + '…' : labels[i]}
              </text>
              <text x={PAD + i * bw + bw / 2} y={H - PAD - h - 4} textAnchor="middle">
                {fmtNum(v)}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

const fmtNum = (v: number) => (Math.abs(v) >= 100 || Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(2));

/** Renders fenced ```plotdata / ```chart blocks; returns null if invalid. */
export function VisualBlock({ lang, body }: { lang: string; body: string }) {
  try {
    const spec = JSON.parse(body);
    if (lang === 'plotdata' && Array.isArray(spec.points)) return <LinePlot title={spec.title} points={spec.points} />;
    if (lang === 'chart' && Array.isArray(spec.labels) && Array.isArray(spec.values)) {
      return <BarChart title={spec.title} labels={spec.labels.map(String)} values={spec.values.map(Number)} />;
    }
  } catch {
    /* fall through */
  }
  return null;
}
