/* Gezeichnete Porträts für Funk und Gespräche (Prompt 18): Nara (Kurierpilotin) und der Bordcomputer der Libelle.
   Reines SVG mit weichen Verläufen, 96 × 96; der Mund und die Wellen bewegen sich, solange gesprochen wird
   (Klasse „speaking“ am Elternteil, Stil in css/style.css). */
let uid = 0;

function nara() {
  const k = 'n' + (++uid);
  return `<svg viewBox="0 0 96 96" class="pt pt-nara" aria-hidden="true">
  <defs>
    <linearGradient id="${k}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#31506b"/><stop offset=".55" stop-color="#1b2f45"/><stop offset="1" stop-color="#101c2b"/></linearGradient>
    <radialGradient id="${k}rim" cx=".85" cy=".2" r=".8"><stop offset="0" stop-color="#ffb46e" stop-opacity=".55"/><stop offset="1" stop-color="#ffb46e" stop-opacity="0"/></radialGradient>
    <linearGradient id="${k}sk" x1=".1" y1="0" x2="1" y2=".9"><stop offset="0" stop-color="#8f5a3d"/><stop offset=".5" stop-color="#b97a55"/><stop offset="1" stop-color="#dc9f75"/></linearGradient>
    <linearGradient id="${k}nk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7c4a30"/><stop offset="1" stop-color="#a3694a"/></linearGradient>
    <linearGradient id="${k}hr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1a1216"/><stop offset=".6" stop-color="#33222a"/><stop offset="1" stop-color="#6b4538"/></linearGradient>
    <linearGradient id="${k}su" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3c4c5c"/><stop offset="1" stop-color="#6d8296"/></linearGradient>
    <linearGradient id="${k}sc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c2521a"/><stop offset="1" stop-color="#ff9a4d"/></linearGradient>
    <clipPath id="${k}c"><rect width="96" height="96" rx="20"/></clipPath>
    <filter id="${k}b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6"/></filter>
  </defs>
  <g clip-path="url(#${k}c)">
    <rect width="96" height="96" fill="url(#${k}bg)"/>
    <g opacity=".5"><path d="M6 0h13v96H6zM74 0h9v96h-9z" fill="#0c1622"/><path d="M8 14h9M8 20h9M8 26h9" stroke="#5fb8ff" stroke-width="1.4"/><circle cx="78.5" cy="16" r="1.6" fill="#ff9a4d"/><circle cx="78.5" cy="23" r="1.6" fill="#6be3a0"/></g>
    <path d="M28 44c-8 4-10 18-5 28 3 6 10 8 16 6l18 0c8 2 15-2 17-9 3-10 2-22-5-27z" fill="url(#${k}hr)"/>
    <path d="M8 98c1-15 11-21 26-23h28c15 2 25 9 27 23z" fill="url(#${k}su)"/>
    <path d="M17 82c3 4 5 9 5 16M79 82c-3 4-5 9-5 16" stroke="#26333f" stroke-width="1.5" fill="none"/>
    <path d="M39 62h19v13c0 6-19 6-19 0z" fill="url(#${k}nk)"/>
    <path d="M39 67c5 5 14 5 19-1v5c-5 5-14 5-19 1z" fill="#5c3423" opacity=".6" filter="url(#${k}b)"/>
    <path d="M30 77c6-6 11-5 18-4s14-2 20 3c2 5-1 9-6 11-10 4-22 3-29-1-4-2-5-6-3-9z" fill="url(#${k}sc)"/>
    <path d="M34 80c8 4 20 4 29-1M37 85c7 2 14 2 21-1" stroke="#a03d10" stroke-width="1.3" fill="none" opacity=".8"/>
    <path d="M30 40c0-15 8-23 18.5-23S67 25 67 40c0 7-1 13-4 18-3.5 6-9 11-14.5 11S37 64 34 58c-3-5-4-11-4-18z" fill="url(#${k}sk)"/>
    <path d="M30 42c1 9 3 15 7 20 3 4 7 7 11 7-6-4-10-11-11-20-1-7 0-14 2-18z" fill="#6d3f2a" opacity=".5" filter="url(#${k}b)"/>
    <path d="M58 45c4-1 7 2 7 6s-4 7-8 6z" fill="#f0a884" opacity=".35" filter="url(#${k}b)"/>
    <path d="M36.5 38.500c2.5-2 6-2.3 8.8-.8" stroke="#2a1a18" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M53 37.700c2.8-1.5 6-1.2 8.3.8" stroke="#2a1a18" stroke-width="2" stroke-linecap="round" fill="none"/>
    <g class="pt-eyes"><path d="M37 44.500c2-2.6 6-2.6 8 .3-2.2 2-5.8 2-8-.3z" fill="#fbf3ec"/><path d="M53.3 44.800c2-2.9 6-2.9 8-.3-2.2 2.3-5.8 2.3-8 .3z" fill="#fbf3ec"/>
      <circle cx="41.4" cy="44.2" r="2.1" fill="#5b3a1e"/><circle cx="57.4" cy="44.2" r="2.1" fill="#5b3a1e"/><circle cx="41.4" cy="44.2" r="1" fill="#170e0a"/><circle cx="57.4" cy="44.2" r="1" fill="#170e0a"/><circle cx="42.2" cy="43.4" r=".65" fill="#fff"/><circle cx="58.2" cy="43.4" r=".65" fill="#fff"/>
      <path d="M36.6 44.300c2.4-3 6.4-3 8.6.3M53.1 44.600c2.2-3.3 6.2-3.3 8.6-.3" stroke="#22130f" stroke-width="1.3" fill="none" stroke-linecap="round"/></g>
    <path d="M49.5 44c.5 4 2 6.5 1.9 8.3-.1 1.4-2.9 1.9-4.7.9" stroke="#8a5238" stroke-width="1.3" fill="none" stroke-linecap="round"/>
    <path d="M50.8 47.500c.4 1.7 1 2.8 1 4" stroke="#f3bd96" stroke-width="1.1" fill="none" stroke-linecap="round" opacity=".8"/>
    <g class="pt-mouth"><path d="M42.5 58.500c2.5-1 4.3-.9 6 0 1.7-.9 3.8-1 6 .1-1.9 3.2-9.7 3.5-12-.1z" fill="#a4483c"/><path d="M42.5 58.500c3.8.9 8.2.9 12 .1" stroke="#5e2320" stroke-width=".9" fill="none"/></g>
    <path d="M39 51.500l3.2 1.100M56.5 53l3.2-1.3" stroke="#a9694a" stroke-width=".8" opacity=".7"/>
    <path d="M28 46c-3-16 5-31 20-31 13 0 22 9 21 27-1 3-2 5-3 6 0-8-3-14-8-18-5 3-17 4-23 1-3 4-5 8-5 15z" fill="url(#${k}hr)"/>
    <path d="M37 20c6-4 16-4 22 1M33 27c3-4 6-6 9-7M61 25c3 3 5 7 6 11" stroke="#8a5a48" stroke-width="1" fill="none" opacity=".7"/>
    <path d="M27.5 40c-3-18 7-28 21-28s23 10 20 28" stroke="#1d262f" stroke-width="3.4" fill="none"/><path d="M29 34c0-13 8-20 19.5-20S67 21 67.2 33" stroke="#6b7d8e" stroke-width="1" fill="none" opacity=".8"/>
    <rect x="22.5" y="38" width="9.5" height="15" rx="4.7" fill="#26323d"/><rect x="24.3" y="41" width="3.6" height="9" rx="1.8" fill="#ff8a3d"/>
    <rect x="64.5" y="38" width="9" height="15" rx="4.5" fill="#3a4a59"/>
    <path d="M27 53c1 7 6 11 13 11.3" stroke="#26323d" stroke-width="1.9" fill="none" stroke-linecap="round"/><rect x="38.5" y="61.9" width="6" height="4.2" rx="2.1" fill="#1b242d"/><circle cx="42.9" cy="64" r=".9" fill="#6be3a0" class="pt-led"/>
    <rect width="96" height="96" fill="url(#${k}rim)"/>
  </g></svg>`;
}

function libelle() {
  const k = 'l' + (++uid), bars = Array.from({ length: 15 }, (_, i) => { const h = 5 + 11 * Math.exp(-(((i - 7) / 3.6) ** 2)); return `<rect class="pt-bar" style="--i:${i}" x="${20.5 + i * 3.8}" y="${74 - h / 2}" width="2" height="${h.toFixed(1)}" rx="1"/>`; }).join('');
  return `<svg viewBox="0 0 96 96" class="pt pt-lib" aria-hidden="true">
  <defs>
    <radialGradient id="${k}bg" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#0f5058"/><stop offset=".6" stop-color="#0a2a36"/><stop offset="1" stop-color="#07151e"/></radialGradient>
    <linearGradient id="${k}wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8fffa"/><stop offset="1" stop-color="#27d6c6"/></linearGradient>
    <clipPath id="${k}c"><rect width="96" height="96" rx="20"/></clipPath>
    <filter id="${k}g" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4"/></filter>
  </defs>
  <g clip-path="url(#${k}c)">
    <rect width="96" height="96" fill="url(#${k}bg)"/>
    <g stroke="#2fd8c8" fill="none" opacity=".35"><circle cx="48" cy="38" r="27" stroke-width=".8"/><circle cx="48" cy="38" r="31.5" stroke-width=".8" stroke-dasharray="3 5" class="pt-spin"/><path d="M4 60h12l5 5h54l5-5h12M4 14h10M82 14h10" stroke-width="1"/></g>
    ${[['opacity=".7" filter="url(#' + k + 'g)"'], ['']].map(([a]) => `<g ${a} fill="url(#${k}wg)">
      <path d="M46.5 31C38 22 24 17 15.5 20.500c-3 1.5-2 5 1.5 6.800C26 32 38 34 46.5 33.500z" opacity=".85"/><path d="M49.5 31C58 22 72 17 80.5 20.500c3 1.5 2 5-1.5 6.800C70 32 58 34 49.5 33.500z" opacity=".85"/>
      <path d="M46.5 35.500C38 35 26 38.5 21 44c-1.8 2.3.2 4.7 3.4 4.200C33 46.8 42 41.5 46.5 37.500z" opacity=".6"/><path d="M49.5 35.500C58 35 70 38.5 75 44c1.8 2.3-.2 4.7-3.4 4.200C63 46.8 54 41.5 49.5 37.500z" opacity=".6"/>
      <ellipse cx="48" cy="24.5" rx="4.3" ry="3.7"/><path d="M45 29h6l-.6 8.500h-4.800z"/><path d="M46 39h4l-.9 21.500c-.2 1.9-2 1.9-2.2 0z"/></g>`).join('')}
    <g fill="#8ffff2">${bars}</g>
    <g opacity=".14" stroke="#bffff8" stroke-width=".6">${Array.from({ length: 24 }, (_, i) => `<path d="M0 ${i * 4 + 1}h96"/>`).join('')}</g>
  </g></svg>`;
}

export const portrait = (who) => (who === 'libelle' ? libelle() : nara());
