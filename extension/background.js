// Answers "what color is product 709009?" for the content script.
// 1. card list (bundled, or a newer downloaded copy), 2. saved live lookups, 3. Scryfall, for new Magic cards only.
import { magicValue } from './magic.js';

const MISS_TTL = 24 * 60 * 60 * 1000; // re-ask about unknown cards once a day

// The card list is rebuilt daily by .github/workflows/update-cards.yml and published on the "data" branch.
const DATA_URL = 'https://raw.githubusercontent.com/mrpappas/PipSort/data';
const CHECK_EVERY = 20 * 60 * 60 * 1000;
const RETRY_AFTER = 60 * 60 * 1000;

let indexPromise;
function loadIndex() {
  indexPromise ??= buildIndex().catch((e) => { indexPromise = undefined; throw e; });
  return indexPromise;
}

async function buildIndex() {
  const bundled = await (await fetch(chrome.runtime.getURL('data/cards.json'))).json();
  const { cards: downloaded } = await chrome.storage.local.get('cards');
  const { games, version } = downloaded && downloaded.updated > bundled.updated ? downloaded : bundled;
  const ids = new Map();
  for (const [game, values] of Object.entries(games))
    for (const [value, list] of Object.entries(values)) for (const id of list) ids.set(id, [game, value]);
  return { ids, version };
}

// About once a day, download the card list if it changed. Any failure just keeps the current list.
let updating;
function updateCards() {
  updating ??= checkForUpdate()
    .catch((e) => console.warn('PipSort: card list not updated,', e.message))
    .finally(() => { updating = undefined; });
  return updating;
}

async function checkForUpdate() {
  const { nextCheck = 0 } = await chrome.storage.local.get('nextCheck');
  if (Date.now() < nextCheck) return;
  await chrome.storage.local.set({ nextCheck: Date.now() + RETRY_AFTER });
  const current = await loadIndex();
  const latest = await download('version.json');
  if (latest.version !== current.version) {
    const cards = await download('cards.json');
    // Refuse a broken file: it must parse and hold roughly as many cards as we already have.
    let count = 0;
    for (const values of Object.values(cards.games)) for (const list of Object.values(values)) count += list.length;
    if (count < current.ids.size * 0.95) throw new Error(`only ${count} cards in the new list`);
    await chrome.storage.local.set({ cards });
    indexPromise = undefined;
  }
  await chrome.storage.local.set({ nextCheck: Date.now() + CHECK_EVERY });
}

async function download(file) {
  const r = await fetch(`${DATA_URL}/${file}`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
  return r.json();
}

chrome.runtime.onInstalled.addListener(() => { updateCards(); });
chrome.runtime.onStartup.addListener(() => { updateCards(); });

// One request at a time with a gap, to stay inside Scryfall's rate limit.
let queue = Promise.resolve();
const inFlight = new Map();
function scryfall(id) {
  if (!inFlight.has(id)) {
    const job = queue.then(() => fetchCard(id));
    queue = job.catch(() => {}).then(() => new Promise((r) => setTimeout(r, 120)));
    inFlight.set(id, job.finally(() => inFlight.delete(id)));
  }
  return inFlight.get(id);
}

async function fetchCard(id) {
  const r = await fetch(`https://api.scryfall.com/cards/tcgplayer/${id}`, { headers: { Accept: 'application/json' } });
  if (r.status === 404) {
    await chrome.storage.local.set({ [id]: { miss: Date.now() } });
    return null;
  }
  if (!r.ok) throw new Error(`Scryfall ${r.status}`); // not saved, so it is retried on the next page
  const value = magicValue(await r.json());
  await chrome.storage.local.set({ [id]: { value } });
  return value;
}

async function lookup(id, isMagic) {
  const hit = (await loadIndex()).ids.get(id);
  if (hit) return hit;
  if (!isMagic) return null;
  const saved = (await chrome.storage.local.get(String(id)))[id];
  if (saved?.value) return ['magic', saved.value];
  if (saved && Date.now() - saved.miss < MISS_TTL) return null;
  const value = await scryfall(id);
  return value && ['magic', value];
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type !== 'lookup') return;
  lookup(Number(msg.id), Boolean(msg.isMagic)).then(reply, () => reply(null)).then(updateCards);
  return true; // reply is async
});
