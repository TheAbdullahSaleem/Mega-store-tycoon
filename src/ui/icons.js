// Small hand-drawn stroke icon set (24x24 grid). Replaces emoji in the interface chrome.
const P = {
  cart: '<path d="M2.5 4h3l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.4-1.1L21 8H6.6"/><circle cx="10" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/>',
  box: '<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/><path d="m7.8 5.2 8.4 4.6"/>',
  tag: '<path d="M3 12.6V4.2A1.2 1.2 0 0 1 4.2 3h8.4l8.2 8.2a1.3 1.3 0 0 1 0 1.8l-7.6 7.6a1.3 1.3 0 0 1-1.8 0z"/><circle cx="8" cy="8" r="1.6"/>',
  store: '<path d="M3 9.5 4.6 4h14.8L21 9.5"/><path d="M3 9.5c0 1.5 1.3 2.6 3 2.6s3-1.1 3-2.6c0 1.5 1.3 2.6 3 2.6s3-1.1 3-2.6c0 1.5 1.3 2.6 3 2.6s3-1.1 3-2.6"/><path d="M4.5 12v8.5h15V12M10 20.5v-5h4v5"/>',
  hammer: '<path d="m14.5 6.5 3 3M4 20l9.2-9.2"/><path d="M12.5 4.5 15 2l7 7-2.5 2.5-2-2-3 3-3-3 3-3z"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.2c3 .2 5 2.3 5 5.3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.4l2 1.2M17.8 15.4l2 1.2M4.2 16.6l2-1.2M17.8 8.6l2-1.2"/><path d="M12 6.2a5.8 5.8 0 1 0 0 11.6 5.8 5.8 0 0 0 0-11.6z"/>',
  flag: '<path d="M5 21V3.5M5 4h11.5l-2.2 4 2.2 4H5"/>',
  globe: '<circle cx="12" cy="12" r="8.8"/><path d="M3.2 12h17.6M12 3.2c2.5 2.4 3.6 5.4 3.6 8.8s-1.1 6.4-3.6 8.8c-2.5-2.4-3.6-5.4-3.6-8.8S9.5 5.6 12 3.2z"/>',
  chart: '<path d="M3.5 20.5h17"/><path d="M6.5 17v-5M11 17V7M15.5 17v-8M20 17V4.5"/>',
  pause: '<path d="M8.5 5v14M15.5 5v14"/>',
  phone: '<rect x="6" y="2.8" width="12" height="18.4" rx="2"/><path d="M10.5 18h3"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m4.5 12.5 4.5 4.5 10.5-10.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  coin: '<circle cx="12" cy="12" r="8.6"/><path d="M14.6 9.1c-.5-1-1.5-1.5-2.7-1.5-1.6 0-2.7.8-2.7 2 0 2.9 5.6 1.5 5.6 4.5 0 1.2-1.2 2.1-2.9 2.1-1.3 0-2.4-.6-2.9-1.6M12 6.2v1.4M12 16.3v1.5"/>',
  truck: '<path d="M2.5 6h11v10h-11zM13.5 9.5h4l3 3.2V16h-7"/><circle cx="6.5" cy="17.5" r="1.7"/><circle cx="17" cy="17.5" r="1.7"/>',
  alert: '<path d="M12 3.5 21.5 20h-19z"/><path d="M12 9.5v4.5M12 16.8v.2"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7v5l3.2 2"/>',
  star: '<path d="m12 3.2 2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"/>',
  megaphone: '<path d="M3.5 10v4h3l8 4.5v-13l-8 4.5z"/><path d="M6.5 14l1.2 5h2.2l-.9-4.2M18 9.5a3 3 0 0 1 0 5"/>',
  barcode: '<path d="M4 5v14M7 5v14M9.5 5v14M13 5v14M15 5v14M18 5v14M20.5 5v14"/>',
  music: '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  plant: '<path d="M7 14h10l-1.5 7h-7z"/><path d="M12 14V8M12 9c0-3 2.5-5 6-5 0 3.3-2.5 5.5-6 5M12 11c0-2.5-2-4.2-5-4.2 0 2.8 2 4.5 5 4.2"/>',
  card: '<rect x="2.8" y="5.5" width="18.4" height="13" rx="1.6"/><path d="M2.8 9.5h18.4M6 15h4"/>',
  handshake: '<path d="M2.5 11 6 7.5l3 1 3-2 4.5 1L21.5 11"/><path d="m6 13.5 4.5 4.5c.8.8 2 .8 2.8 0l4.2-4.2"/><path d="M9.5 12.5 12 15M12 11l2.6 2.6"/>',
  shoe: '<path d="M3 17.5V9l4 1.5L10 7l6.5 5.5 3.6 1.2c.9.3 1.4 1.1 1.4 2v1.8z"/><path d="M3 17.5h18.5"/>',
  bin: '<path d="M5 7h14l-1.2 13.5H6.2zM3.5 7h17M9.5 7V4h5v3"/>',
  sparkle: '<path d="M12 3c.8 4.4 2.6 6.2 7 7-4.4.8-6.2 2.6-7 7-.8-4.4-2.6-6.2-7-7 4.4-.8 6.2-2.6 7-7z"/>',
  car: '<path d="M4 16.5V12l2-5h12l2 5v4.5z"/><path d="M4 12h16"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>',
  snow: '<path d="M12 2.8v18.4M4 7.4l16 9.2M4 16.6l16-9.2"/><path d="m9.5 4.5 2.5 2 2.5-2M9.5 19.5l2.5-2 2.5 2"/>',
  door: '<path d="M5 21V3.5h11V21M3 21h18"/><circle cx="13" cy="12.5" r=".9"/>',
  cap: '<path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4c1.5 1.5 3.4 2.2 5.5 2.2s4-.7 5.5-2.2v-4M21.5 9.5v5"/>',
  thermo: '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M12 9v7"/>',
  rocket: '<path d="M14.5 4.5c2.5-1 4.6-1.2 5.8-1-.2 1.2 0 3.3-1 5.8l-6.8 6.8-4.6-4.6z"/><path d="M8.5 10.5 5 11l-2 2.5 4 .5M13.5 15.5 13 19l-2.5 2-.5-4M6 18c-1.2.3-2 1.2-2 2 .8 0 1.7-.8 2-2"/>',
  medal: '<circle cx="12" cy="15" r="5.5"/><path d="M8.5 10.8 6 3h4l2 5 2-5h4l-2.5 7.8"/><path d="m12 12.5.9 1.8 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2-1.4-1.4 2-.3z"/>',
  fire: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.1 0-3.4 2.6-5.3 3.6-8.9 1.6 1.3 2.4 2.9 2.4 4.6 1.2-.6 2-2 2.1-3.6 2.4 2 4.9 4.8 4.9 7.9 0 3.5-2.6 6.1-6.5 6.1z"/>',
  home: '<path d="M3.5 11 12 4l8.5 7M6 9v11.5h12V9"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  question: '<circle cx="12" cy="12" r="8.8"/><path d="M9.5 9.5a2.6 2.6 0 0 1 5 .8c0 1.8-2.5 2.1-2.5 3.7M12 16.8v.2"/>',
  save: '<path d="M4.5 3.5h12l3 3v14h-15z"/><path d="M8 3.5v5h7v-5M7.5 20.5v-6h9v6"/>',
  arrowUp: '<path d="M12 20V4M5.5 10.5 12 4l6.5 6.5"/>',
  bolt: '<path d="M13.5 2.5 4.5 13.5h6.5l-1 8 9-11h-6.5z"/>',
  elevator: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M12 3v18M7 9.5l1.5-2 1.5 2M17 14.5l-1.5 2-1.5-2"/>',
  dot: '<circle cx="12" cy="12" r="4" fill="currentColor"/>',
};

export function icon(name, cls = '') {
  const body = P[name] || P.dot;
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export const UPGRADE_ICONS = {
  scanner: 'barcode', marketing: 'megaphone', shelfDepth: 'box', delivery: 'truck', dock: 'box', music: 'music', decor: 'plant',
  loyalty: 'card', bulk: 'handshake', carts: 'cart', quickHands: 'bolt', shoes: 'shoe', wholesale: 'box', bins: 'bin',
  branding: 'sparkle', parking: 'car', ac: 'snow', autoOpen: 'door', training: 'cap', signage: 'star', coldChain: 'thermo',
};
export const PERK_ICONS = { profit: 'coin', cash: 'coin', flow: 'megaphone', xp: 'cap', staff: 'people', delivery: 'truck', discount: 'handshake', headstart: 'rocket' };

// Remove emoji so system notifications read as plain, hand-written copy.
const EMOJI = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|️|‍|⃣)+\s*/gu;
export function plain(text) {
  return String(text).replace(EMOJI, '').replace(/\s{2,}/g, ' ').trim();
}
