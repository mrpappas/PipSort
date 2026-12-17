// Finds TCGplayer product links on the page and puts color dots in front of the card name.
const PRODUCT_LINK = /\/(?:productSearch|product(?:\/manage)?)\/(\d+)/i;

// name: [label, background, text color]. Edit these to taste.
const PALETTE = {
  magic: {
    White: ['W', '#f6efc9', '#4a4320'], Blue: ['U', '#1b6fc2', '#fff'], Black: ['B', '#221f20', '#fff'],
    Red: ['R', '#d3312a', '#fff'], Green: ['G', '#1b7f46', '#fff'],
    Colorless: ['C', '#b9bec4', '#22262b'], Land: ['Land', '#8a6a48', '#fff'],
  },
  lorcana: {
    Amber: ['Am', '#f2b01e', '#3a2900'], Amethyst: ['Ay', '#7d3c98', '#fff'], Emerald: ['Em', '#24863b', '#fff'],
    Ruby: ['Ru', '#cf1f3c', '#fff'], Sapphire: ['Sa', '#1b77b8', '#fff'], Steel: ['St', '#8c98a3', '#14181c'],
  },
  pokemon: {
    Grass: ['G', '#3d9140', '#fff'], Fire: ['R', '#e0452b', '#fff'], Water: ['W', '#2f86d6', '#fff'],
    Lightning: ['L', '#f7cf2e', '#3a3000'], Psychic: ['P', '#8e4a9e', '#fff'], Fighting: ['F', '#b3592b', '#fff'],
    Darkness: ['D', '#20333d', '#fff'], Metal: ['M', '#8d99a3', '#14181c'], Fairy: ['Y', '#de5c9d', '#fff'],
    Dragon: ['N', '#a58a1d', '#fff'], Colorless: ['C', '#e4e1d8', '#33312c'],
    Trainer: ['Trainer', '#5a6b7a', '#fff'], Energy: ['Energy', '#5a6b7a', '#fff'],
  },
  starwars: {
    Command: ['Co', '#2c8a3d', '#fff'], Aggression: ['Ag', '#cf2b2b', '#fff'], Cunning: ['Cu', '#f2c21a', '#3a2e00'],
    Vigilance: ['Vi', '#2c72c7', '#fff'], Heroism: ['He', '#f4f1e8', '#33312c'], Villainy: ['Vl', '#1f1f22', '#fff'],
  },
  riftbound: {
    Fury: ['Fu', '#cf2f2b', '#fff'], Calm: ['Ca', '#2c8a4a', '#fff'], Mind: ['Mi', '#2c78c4', '#fff'],
    Body: ['Bo', '#e07a1f', '#2b1500'], Chaos: ['Ch', '#7a3c9c', '#fff'], Order: ['Or', '#edc02a', '#3a2e00'],
    Colorless: ['C', '#b9bec4', '#22262b'],
  },
  // One Piece, Digimon, Dragon Ball, Gundam, Union Arena
  other: {
    Red: ['R', '#d3312a', '#fff'], Blue: ['Bu', '#1b6fc2', '#fff'], Green: ['G', '#1b7f46', '#fff'],
    Yellow: ['Y', '#f4cb2c', '#3a3000'], Purple: ['P', '#7a3c9c', '#fff'], Black: ['Bk', '#221f20', '#fff'],
    White: ['W', '#f5f3ec', '#33312c'], Colorless: ['C', '#b9bec4', '#22262b'],
  },
};

function pill(label, bg, fg) {
  const el = document.createElement('span');
  el.className = 'pipsort-dot';
  el.dataset.label = label; // drawn by CSS, so copying the card name doesn't pick it up
  el.style.setProperty('background-color', bg, 'important');
  el.style.setProperty('color', fg, 'important');
  return el;
}

function badge(id, result) {
  const el = document.createElement('span');
  el.className = 'pipsort';
  el.dataset.id = id;
  if (!result) {
    el.append(pill('?', 'transparent', '#767676'));
    el.title = 'No color on file for this product';
  } else {
    const [names, cost] = result[1].split('|');
    const palette = PALETTE[result[0]] || PALETTE.other;
    for (const name of names.split(',')) el.append(pill(...(palette[name] || [name, '#777', '#fff'])));
    el.title = names.split(',').join(' / ') + (cost ? `  ${cost}` : '');
  }
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', el.title);
  return el;
}

const answers = new Map(); // id -> Promise<[game, value] | null>
function ask(id, isMagic) {
  const key = `${id}:${isMagic}`;
  if (!answers.has(key)) answers.set(key, chrome.runtime.sendMessage({ type: 'lookup', id, isMagic }));
  return answers.get(key);
}

const idOf = (a) => a.href.match(PRODUCT_LINK)?.[1];

async function decorate(a) {
  const id = idOf(a);
  const old = a.querySelector(':scope > .pipsort');
  if (old && old.dataset.id === id) return;
  old?.remove();
  const text = a.textContent.trim();
  if (!id || !text) return; // image-only links are skipped
  let result;
  try {
    result = await ask(id, /^Magic\b/i.test(text));
  } catch {
    return; // extension was reloaded; refreshing the page reconnects it
  }
  // The page may have changed while we waited.
  if (idOf(a) === id && !a.querySelector(':scope > .pipsort')) a.prepend(badge(id, result));
}

function scan() {
  document.querySelectorAll('a[href*="product" i]').forEach(decorate);
}

// Seller pages load their lists after the page opens, so keep watching.
let timer;
new MutationObserver(() => {
  timer ??= setTimeout(() => { timer = undefined; scan(); }, 100);
}).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
scan();
