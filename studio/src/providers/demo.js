// Offline demo provider: no API key, no cost to you. Produces an SVG placeholder
// so the whole create → queue → gallery flow can be tried before adding FAL_KEY.

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function wrap(text, width = 38, maxLines = 4) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > width) {
      lines.push(line.trim());
      line = w;
      if (lines.length === maxLines) break;
    } else line += ' ' + w;
  }
  if (lines.length < maxLines && line.trim()) lines.push(line.trim());
  return lines;
}

export function demoSvg({ kind, prompt, aspect = '16:9', label, index = 0 }) {
  const [aw, ah] = (aspect || '16:9').split(':').map(Number);
  const w = 960;
  const h = Math.round((w * (ah || 9)) / (aw || 16));
  const hue = (prompt.length * 37 + index * 70) % 360;
  const lines = wrap(prompt);
  const anim =
    kind === 'video'
      ? `<animateTransform attributeName="transform" type="scale" values="1;1.25;1" dur="6s" repeatCount="indefinite" additive="sum"/>`
      : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="hsl(${hue},70%,22%)"/>
      <stop offset="1" stop-color="hsl(${(hue + 80) % 360},70%,10%)"/>
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <g transform="translate(${w / 2} ${h / 2})">
    <g>${anim}
      <circle r="${Math.min(w, h) * 0.28}" fill="none" stroke="hsl(${hue},90%,70%)" stroke-opacity=".35" stroke-width="2"/>
      <circle r="${Math.min(w, h) * 0.18}" fill="hsl(${hue},90%,60%)" fill-opacity=".18"/>
    </g>
  </g>
  <text x="32" y="48" fill="#fff" fill-opacity=".7" font-family="system-ui,sans-serif" font-size="22" font-weight="600">DEMO · ${esc(label)}</text>
  ${lines
    .map(
      (l, i) =>
        `<text x="${w / 2}" y="${h / 2 - (lines.length - 1) * 18 + i * 36}" text-anchor="middle" fill="#fff" font-family="system-ui,sans-serif" font-size="28">${esc(l)}</text>`,
    )
    .join('\n  ')}
  <text x="32" y="${h - 32}" fill="#fff" fill-opacity=".55" font-family="system-ui,sans-serif" font-size="18">Add FAL_KEY to .env to generate real ${kind === 'video' ? 'videos' : 'images'}</text>
</svg>`;
}
