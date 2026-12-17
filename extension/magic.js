// Turns a Scryfall card object into "Black,Red|{3}{B}{R}" (colors | mana cost).
// Shared by the updater (tools/update-data.mjs) and the live lookup (background.js).
const NAMES = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };
const ORDER = 'WUBRG';

export function magicValue(card) {
  // Split cards and Rooms are one card with two halves: count both.
  // Everything else with two faces (transform, MDFC, adventure) is filed by its front.
  const front = card.layout === 'split' || !card.card_faces ? card : { ...card, ...card.card_faces[0] };
  const cost = front.mana_cost || '';
  const type = front.type_line || card.type_line || '';

  // Symbols printed in the cost come first (so Devoid cards file under what you pay),
  // then the card's stated color, for things like Pact of Negation or tokens.
  let letters = [...ORDER].filter((c) => [...cost.matchAll(/\{([^}]+)\}/g)].some((m) => m[1].split('/').includes(c)));
  if (!letters.length) letters = [...ORDER].filter((c) => (front.colors || card.colors || []).includes(c));

  const names = [];
  if (!letters.length && /\bLand\b/.test(type)) {
    names.push('Land');
    letters = [...ORDER].filter((c) => (card.color_identity || []).includes(c));
  }
  names.push(...letters.map((c) => NAMES[c]));
  if (!names.length) names.push('Colorless');
  return cost ? `${names.join(',')}|${cost}` : names.join(',');
}
