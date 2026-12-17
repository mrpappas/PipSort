// Rebuilds extension/data/cards.json:  node tools/update-data.mjs
// GitHub runs this daily (.github/workflows/update-cards.yml). Needs Node 18+. Takes a few minutes. Sources: Scryfall (Magic), TCGCSV (everything else),
// pokemon-tcg-data (two Pokemon sets TCGplayer left blank).
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { magicValue } from '../extension/magic.js';

const OUT = new URL('../extension/data/cards.json', import.meta.url);
const HEADERS = { 'User-Agent': 'PipSort/0.2 (+https://github.com/mrpappas/PipSort)', Accept: 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// TCGplayer category id -> which palette to use and which field holds the color
const GAMES = [
  { cat: 71, name: 'Lorcana', game: 'lorcana', field: 'InkType' },
  { cat: 3, name: 'Pokemon', game: 'pokemon', field: 'Card Type' },
  { cat: 85, name: 'Pokemon Japan', game: 'pokemon', field: 'CardType' },
  { cat: 79, name: 'Star Wars Unlimited', game: 'starwars', field: 'Aspect' },
  { cat: 89, name: 'Riftbound', game: 'riftbound', field: 'Domain' },
  { cat: 68, name: 'One Piece', game: 'other', field: 'Color' },
  { cat: 63, name: 'Digimon', game: 'other', field: 'Color' },
  { cat: 27, name: 'Dragon Ball Super', game: 'other', field: 'Color' },
  { cat: 80, name: 'DBS Fusion World', game: 'other', field: 'Color' },
  { cat: 86, name: 'Gundam', game: 'other', field: 'Color' },
  { cat: 81, name: 'Union Arena', game: 'other', field: 'ActivationEnergy' },
];
const VALID = {
  lorcana: 'Amber Amethyst Emerald Ruby Sapphire Steel',
  pokemon: 'Grass Fire Water Lightning Psychic Fighting Darkness Metal Fairy Dragon Colorless Trainer Energy',
  starwars: 'Command Aggression Cunning Vigilance Heroism Villainy',
  riftbound: 'Fury Calm Mind Body Chaos Order Colorless',
  other: 'Red Blue Green Yellow Purple Black White Colorless',
};
for (const k in VALID) VALID[k] = new Set(VALID[k].split(' '));

async function get(url) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(120_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r;
    } catch (e) {
      if (i === 4) throw new Error(`${url}: ${e.message}`);
      await sleep(2000 * i);
    }
  }
}
const tcgcsv = async (path) => {
  await sleep(100); // TCGCSV asks for this
  return (await (await get(`https://tcgcsv.com/tcgplayer/${path}`)).json()).results;
};

// A product is a single card if it has a number or a rarity; that drops boxes, sleeves, etc.
async function singles(cat) {
  const cards = [];
  for (const { groupId, name: set } of await tcgcsv(`${cat}/groups`))
    for (const p of await tcgcsv(`${cat}/${groupId}/products`)) {
      const data = Object.fromEntries((p.extendedData ?? []).map((e) => [e.name, e.value]));
      if (data.Number || data.Rarity) cards.push({ id: p.productId, name: p.name, set, data });
    }
  return cards;
}

// "Smaug, Wicked Worm (Borderless) - 281/300" -> "smaug, wicked worm"
const baseName = (n) => n.replace(/\s*[([].*$/, '').replace(/\s+- .*$/, '').trim().toLowerCase();

const games = {};
function add(game, value, id) { ((games[game] ??= {})[value] ??= []).push(id); }

async function magic() {
  const bulk = (await (await get('https://api.scryfall.com/bulk-data')).json()).data.find((b) => b.type === 'default_cards');
  const body = Readable.fromWeb((await get(bulk.jsonl_download_uri)).body).pipe(createGunzip());
  const found = new Map();
  const byName = new Map();
  for await (const line of createInterface({ input: body })) {
    if (!line.trim()) continue;
    const card = JSON.parse(line);
    const value = magicValue(card);
    for (const id of [card.tcgplayer_id, card.tcgplayer_etched_id]) if (id) found.set(id, value);
    if (['art_series', 'token', 'double_faced_token', 'emblem'].includes(card.layout)) continue;
    for (const n of [card.name, card.name.split(' // ')[0]]) byName.set(n.toLowerCase(), value);
  }
  // Scryfall doesn't link every TCGplayer listing. Match the rest by card name.
  let total = 0, named = 0; const missed = [];
  for (const c of await singles(1)) {
    total++;
    if (found.has(c.id)) continue;
    const value = /\bToken\b|Art Series|Art Card/i.test(c.name) ? null : byName.get(baseName(c.name));
    if (value) { found.set(c.id, value); named++; } else missed.push(c.name);
  }
  for (const [id, value] of found) add('magic', value, id);
  report('Magic', total, total - missed.length, missed, `${named} matched by name`);
}

// TCGplayer's own spellings and abbreviations in the Pokemon type field
const POKEMON_FIXES = { Dark: 'Darkness', Normal: 'Colorless', Lighnting: 'Lightning', Special: 'Energy' };
// Sets where TCGplayer left most types blank, and their ids in the pokemon-tcg-data project
const POKEMON_BLANK_SETS = { 'Plasma Storm': 'bw8', 'Plasma Freeze': 'bw9' };
const pokemonPatches = {};
const cardNumber = (n) => String(n).split('/')[0].replace(/^0+/, '');

async function loadPokemonPatches() {
  for (const [set, id] of Object.entries(POKEMON_BLANK_SETS)) {
    const url = `https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master/cards/en/${id}.json`;
    const cards = await (await get(url)).json();
    pokemonPatches[set] = new Map(cards.map((c) => [cardNumber(c.number), c.types?.join(';') ?? c.supertype]));
  }
}

function colorsOf(g, card) {
  let raw = card.data[g.field];
  if (g.game === 'pokemon') {
    raw ||= pokemonPatches[card.set]?.get(cardNumber(card.data.Number));
    if (!raw && /\bEnergy( - |\s*\(|$)/.test(card.name)) raw = 'Energy';
    if (!raw) return null;
    if (/Trainer|Support|Stadium|Item|Tool/i.test(raw)) raw = 'Trainer';
    else if (/Energy|Special/i.test(raw)) {
      const type = [...VALID.pokemon].find((t) => new RegExp(`\\b${t} Energy`, 'i').test(card.name));
      raw = type ? `${type};Energy` : 'Energy';
    }
    raw = raw.replace(/\w+/g, (w) => POKEMON_FIXES[w] ?? w);
  }
  if (!raw) return null;
  const names = [...new Set(raw.split(/[;,/\s]+/))].filter((n) => VALID[g.game].has(n));
  return names.length ? names.join(',') : null;
}

async function other(g) {
  const cards = await singles(g.cat);
  const missed = [];
  for (const c of cards) {
    const value = colorsOf(g, c);
    if (value) add(g.game, value, c.id); else missed.push(`${c.name} [${c.data[g.field] ?? '-'}]`);
  }
  report(g.name, cards.length, cards.length - missed.length, missed);
}

function report(name, total, ok, missed, extra = '') {
  console.log(`${name}: ${ok}/${total} cards (${((100 * ok) / total).toFixed(1)}%) ${extra}`);
  if (process.env.VERBOSE) for (let i = 0; i < missed.length; i += Math.ceil(missed.length / 25)) console.log('   missing:', missed[i]);
}

await magic();
await loadPokemonPatches();
for (const g of GAMES) await other(g);

// Sort everything so the same cards always produce the same version.
const sorted = {};
let count = 0;
for (const game of Object.keys(games).sort()) {
  sorted[game] = {};
  for (const value of Object.keys(games[game]).sort()) {
    sorted[game][value] = games[game][value].sort((a, b) => a - b);
    count += sorted[game][value].length;
  }
}
const version = createHash('sha256').update(JSON.stringify(sorted)).digest('hex').slice(0, 16);

// If a source had a bad day, fail loudly instead of publishing a list with holes in it.
const previous = JSON.parse(await readFile(OUT, 'utf8'));
for (const [game, values] of Object.entries(previous.games)) {
  const size = (v) => Object.values(v ?? {}).reduce((n, ids) => n + ids.length, 0);
  if (size(sorted[game]) < size(values) * 0.97) {
    console.error(`${game} shrank from ${size(values)} to ${size(sorted[game])} cards. Not saving.`);
    process.exit(1);
  }
}

if (version === previous.version) console.log(`No changes (${count} cards).`);
else {
  await writeFile(OUT, JSON.stringify({ updated: new Date().toISOString(), version, games: sorted }));
  console.log(`Saved ${count} cards, version ${version}.`);
}
