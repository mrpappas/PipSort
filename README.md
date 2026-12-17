# PipSort

See each card's mana, ink or energy color right in your TCGplayer orders.

Works with Magic, Lorcana, Pokémon (English and Japanese), One Piece, Digimon, Star Wars Unlimited,
Riftbound, Dragon Ball, Gundam and Union Arena. Hover over the dots for color names and, for Magic, the full
mana cost. A `?` means no color is on file.

## Install from this repo (Chrome, Edge, Brave)
1. Click **Code > Download ZIP** and unzip it somewhere permanent.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension` folder.

## Staying up to date
A GitHub job rebuilds the card list every day and PipSort downloads it when it changes. Nothing to do.
Magic cards that aren't in the list yet are looked up on Scryfall.

## How it works
- `extension/content.js` finds product links, reads the product ID and draws the dots. Colors and labels are in `PALETTE`.
- `extension/background.js` looks IDs up and downloads the newest card list.
- `extension/magic.js` decides which colors a Magic card counts as.
- `tools/update-data.mjs` builds the card list. `.github/workflows/update-cards.yml` runs it daily.

## Privacy
PipSort runs only on store.tcgplayer.com and sellerportal.tcgplayer.com. It downloads the card list from GitHub,
and sends Scryfall the product ID of any Magic card it doesn't recognize. Order and buyer information is never
collected or sent anywhere.

Card data: Scryfall, TCGCSV, pokemon-tcg-data. Not affiliated with TCGplayer or any game publisher.
