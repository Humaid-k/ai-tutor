// Hand-drawn SVG: Hudhud the hoopoe, the garden, and the four game signs.

export const hudhud = `<svg viewBox="0 0 220 220" class="hudhud" aria-hidden="true">
<g class="crest"><g fill="#f08a3c"><path d="M112 66C78 56 58 34 52 10c26 6 50 24 64 50Z"/><path d="M116 62C96 42 90 22 94 0c20 14 32 34 32 60Z"/><path d="M122 62c-4-24 2-42 16-58 10 20 8 42-4 60Z"/><path d="M126 66c6-22 18-34 38-42 0 20-10 38-28 48Z"/></g>
<g fill="#3b1f3f"><path d="M52 10c10 2 19 6 27 11-4 5-9 8-15 10-5-6-10-13-12-21Z"/><path d="M94 0c8 6 15 12 20 20-6 4-13 5-21 4-1-8 0-16 1-24Z"/><path d="M138 4c4 8 6 16 6 24-7 0-13-2-18-6 3-7 7-13 12-18Z"/><path d="M164 24c0 8-2 15-5 21-6-1-11-5-14-10 5-4 12-8 19-11Z"/></g></g>
<path d="M40 150 6 196l22-4 6 18 40-36Z" fill="#3b1f3f"/><path d="m22 184 12 14" stroke="#fff" stroke-width="7"/>
<path d="M160 86c14 2 38 8 52 28-20-8-38-9-54-8Z" fill="#5b3a55"/>
<path d="M126 54c26 0 42 18 42 40 0 14-4 22-6 34-4 38-32 62-68 62-34 0-58-20-58-46 0-30 30-34 46-54 8-20 20-36 44-36Z" fill="#f5a35c"/>
<path d="M162 128c-4 38-32 62-68 62-18 0-33-6-43-15 40 6 84-8 111-47Z" fill="#e0823a" opacity=".55"/>
<g class="wing"><path d="M38 142c10-28 44-34 72-22 8 30-14 54-44 54-20 0-32-14-28-32Z" fill="#3b1f3f"/><path d="M60 122c-2 18 2 36 14 51M82 117c0 18 2 34 10 46" stroke="#fff" stroke-width="9" fill="none"/></g>
<circle cx="138" cy="88" r="12" fill="#fff"/><circle cx="141" cy="88" r="7.5" fill="#2a1230"/><circle cx="144" cy="85" r="2.6" fill="#fff"/>
<circle cx="128" cy="110" r="8" fill="#ef6b52" opacity=".5"/>
<path d="M86 188v20m-10 0h22M112 186v22m-10 0h22" stroke="#5b3a55" stroke-width="7" stroke-linecap="round"/></svg>`;

const palm = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-6 0C-2-50 2-90 16-130l12 3C16-90 12-50 12 0Z" fill="#9a5b35"/><path d="M4 0c4-50 8-90 20-128l4 1C16-90 12-50 12 0Z" fill="#7a4327"/>
<g fill="#2f8f5b"><path d="M22-130C-10-160-46-150-62-116c30-14 58-14 84-14Z"/><path d="M22-130c-24-46-4-70 14-82 8 30 4 58-14 82Z"/><path d="M22-130c30-36 66-30 84 2-32-10-58-6-84-2Z"/></g><g fill="#23744a"><path d="M22-130c-34-4-60 18-60 56 20-28 40-42 60-56Z"/><path d="M22-130c34 0 58 22 56 60-18-32-38-46-56-60Z"/></g><g fill="#c8602b"><circle cx="16" cy="-120" r="7"/><circle cx="29" cy="-117" r="7"/><circle cx="22" cy="-108" r="7"/></g></g>`;

export const garden = `<svg class="scene" viewBox="0 0 1200 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#5fc7de"/><stop offset=".75" stop-color="#d3f1e6"/></linearGradient><linearGradient id="sea" x2="0" y2="1"><stop stop-color="#3fb8c0"/><stop offset="1" stop-color="#1f93a5"/></linearGradient></defs>
<rect width="1200" height="900" fill="url(#sky)"/><circle cx="860" cy="170" r="120" fill="#fff" opacity=".28"/><circle cx="860" cy="170" r="78" fill="#ffd84a"/>
<g fill="#fff"><path d="M300 210a34 34 0 0 1 10-66 54 54 0 0 1 100-8 40 40 0 0 1 28 74Z"/><path d="M620 96a22 22 0 0 1 6-42 36 36 0 0 1 66-4 26 26 0 0 1 16 46Z" opacity=".8"/></g>
<path d="M0 560c160-90 260-110 400-50 120-90 260-120 420-20 120-60 250-60 380 10v200H0Z" fill="#c9a5b4"/>
<path d="M400 510c60 30 90 80 100 190H0v-60c180 0 320-40 400-130Zm420-20c40 40 70 90 80 210H680c80-40 130-110 140-210Z" fill="#b38ba0" opacity=".6"/>
<rect y="600" width="1200" height="130" fill="url(#sea)"/><path d="M90 640h120m80 24h160m190-34h140m90 40h170" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".45"/>
<path d="M0 720c200-60 380-40 600 0s420 20 600-30v210H0Z" fill="#ffd98f"/><path d="M0 800c260-70 500-40 700 0s360 10 500-20v120H0Z" fill="#f7bd62"/>
${palm(330, 760, 1.25)}${palm(905, 770, 1.45)}</svg>`;

export const hills = `<svg class="hills" viewBox="0 0 1200 200" preserveAspectRatio="none" aria-hidden="true"><path d="M0 90C220 10 420 20 640 80s380 40 560-20v140H0Z" fill="#fff" opacity=".22"/><path d="M0 140c260-60 460-40 700 0s360 10 500-20v80H0Z" fill="#fff" opacity=".28"/></svg>`;

const box = (x, y, c, d, t, size = 44) => `<rect x="${x}" y="${y + 6}" width="62" height="62" rx="12" fill="${d}"/><rect x="${x}" y="${y}" width="62" height="62" rx="12" fill="${c}"/><text x="${x + 31}" y="${y + 46}" font-size="${size}" font-weight="800" text-anchor="middle" fill="#fff">${t}</text>`;
export const signs = {
  letters: (l) => `<svg viewBox="0 0 160 140" aria-hidden="true">${box(12, 70, '#e5383b', '#a82329', l === 'ar' ? 'ب' : 'B')}${box(86, 70, '#2274d5', '#164f96', l === 'ar' ? 'ت' : 'C')}${box(49, 4, '#8338ec', '#5a22ab', l === 'ar' ? 'أ' : 'A')}</svg>`,
  numbers: (l, d) => `<svg viewBox="0 0 160 140" aria-hidden="true">${[[30, 104], [80, 104], [130, 104]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="23" fill="#e5383b"/><path d="M${x} ${y + 23}a23 23 0 0 0 23-23c-6 12-22 16-36 14 3 6 8 9 13 9Z" fill="#a82329" opacity=".6"/><path d="M${x} ${y - 20}q1-10 7-13" stroke="#6b3b22" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M${x + 4} ${y - 25}q12-12 20-3-10 9-20 3Z" fill="#2f9e44"/>`).join('')}<g font-size="54" font-weight="800" text-anchor="middle" fill="#fff"><text x="30" y="56">${d(l === 'ar' ? 3 : 1)}</text><text x="80" y="56">${d(2)}</text><text x="130" y="56">${d(l === 'ar' ? 1 : 3)}</text></g></svg>`,
  shapes: () => `<svg viewBox="0 0 160 140" aria-hidden="true"><path d="M80 6 116 66H44Z" fill="#8338ec" stroke="#8338ec" stroke-width="8" stroke-linejoin="round"/><rect x="14" y="80" width="56" height="54" rx="9" fill="#2274d5"/><circle cx="118" cy="107" r="29" fill="#e5383b"/><path d="M118 136a29 29 0 0 0 29-29c-10 16-28 20-46 24 5 3 11 5 17 5Z" fill="#a82329" opacity=".6"/></svg>`,
  animals: () => `<svg viewBox="0 0 160 140" aria-hidden="true"><path d="M80 4l16 9 18-3 8 17 17 8-2 19 11 16-11 16 2 19-17 8-8 17-18-3-16 9-16-9-18 3-8-17-17-8 2-19-11-16 11-16-2-19 17-8 8-17 18 3Z" fill="#b8541f"/><circle cx="80" cy="72" r="45" fill="#ffc557"/><circle cx="62" cy="64" r="6" fill="#3b1f3f"/><circle cx="98" cy="64" r="6" fill="#3b1f3f"/><ellipse cx="80" cy="90" rx="21" ry="16" fill="#fff0cf"/><path d="M71 80h18l-9 10Z" fill="#3b1f3f"/><path d="M80 89c0 9-11 10-14 5m14-5c0 9 11 10 14 5" stroke="#3b1f3f" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`,
};

const line = (d) => `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true">${d}</svg>`;
export const icon = {
  home: line('<path d="M3 11.5 12 4l9 7.5M6 10v9h4.5v-5h3v5H18v-9"/>'),
  back: `<span class="flip">${line('<path d="M19 12H5m7-7-7 7 7 7"/>')}</span>`,
  next: `<span class="flip">${line('<path d="M5 12h14m-7-7 7 7-7 7"/>')}</span>`,
  ear: line('<path d="M4 9.5v5h3.5L13 19V5L7.5 9.5ZM16.5 9a4 4 0 0 1 0 6m2.5-9a8 8 0 0 1 0 12"/>'),
  pen: line('<path d="m4 20 1-5L16.5 3.5l4 4L9 19Zm10-14 4 4"/>'),
  find: line('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>'),
  cards: line('<rect x="3" y="6" width="10" height="14" rx="2"/><path d="M9 3h10a2 2 0 0 1 2 2v12"/>'),
  clear: line('<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5"/>'),
  star: line('<path d="m12 3 2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.9 6.4 20l1.3-6.2L3 9.5l6.3-.7Z"/>'),
};
export const ball = (c) => `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" fill="${c}"/><path d="M50 92a42 42 0 0 0 42-42c-12 24-42 34-68 32 7 6 16 10 26 10Z" fill="#2a1230" opacity=".22"/><ellipse cx="36" cy="30" rx="13" ry="8" fill="#fff" opacity=".6" transform="rotate(-35 36 30)"/></svg>`;
export const bucket = (c) => `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M15 32C15-4 85-4 85 32" fill="none" stroke="#5b3a55" stroke-width="5"/><path d="M10 30h80l-11 62a6 6 0 0 1-6 5H27a6 6 0 0 1-6-5Z" fill="${c}"/><path d="M90 30 79 92a6 6 0 0 1-6 5H56c12-18 16-42 17-67Z" fill="#2a1230" opacity=".18"/><ellipse cx="50" cy="31" rx="41" ry="10" fill="${c}"/><ellipse cx="50" cy="31" rx="35" ry="7" fill="#2a1230" opacity=".4"/></svg>`;
export const balloon = (c) => `<svg viewBox="0 0 100 170" aria-hidden="true"><path d="M50 112c-9 16 9 24 0 40-4 8-2 12 0 18" fill="none" stroke="#3b1f3f" stroke-width="2.5" stroke-linecap="round"/><path fill="${c}" d="M50 4C78 4 94 26 94 50 94 78 70 98 54 106l6 9H40l6-9C30 98 6 78 6 50 6 26 22 4 50 4Z"/><path d="M94 50C94 78 70 98 54 106l6 9H50l-2-10C72 92 84 70 82 28 90 34 94 42 94 50Z" fill="#2a1230" opacity=".2"/><path d="M22 46c0-14 8-24 18-28" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".7"/></svg>`;
