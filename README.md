<p align="center">
  <img src="docs/banner.png" alt="PipSort: see a card's color before you reach for the box" width="100%">
</p>

<p align="center">
  <a href="https://github.com/mrpappas/PipSort/actions/workflows/update-cards.yml"><img src="https://github.com/mrpappas/PipSort/actions/workflows/update-cards.yml/badge.svg" alt="Daily card update status"></a>
</p>

You sort your cards by color. Your TCGplayer orders don't tell you the color. So you click, check, go back, and do it again for every card you can't place from memory.

**PipSort puts the color right next to the card name.**

<p align="center">
  <img src="docs/demo.png" alt="A demo order with colored dots before each card name: black and red for Smaug, sapphire for Carl Fredricksen" width="820">
</p>

Hover over the dots for the color names and, for Magic, the full mana cost.

## Why it helps

- **Instant.** More than 220,000 listings are stored in the extension, so there's nothing to wait for.
- **Exact.** It matches TCGplayer's product ID, not the card name. Borderless, surge foil and promo versions don't trip it up.
- **Always current.** The card list is rebuilt every day, and PipSort picks up the new one by itself.
- **Private.** It never collects or sends your orders or your buyers' details.

## Color guide

<p align="center">
  <img src="docs/legend.png" alt="Dot labels for each game" width="820">
</p>

"Everything else" is One Piece, Digimon, Dragon Ball, Gundam and Union Arena. Japanese Pokémon cards work too.

A gray `?` means there's no color on file, which is normal for tokens, art cards and code cards.

## Install

Works in Chrome, Edge and Brave. A Chrome Web Store version is planned. Until then:

1. [Download PipSort](https://github.com/mrpappas/PipSort/archive/refs/heads/main.zip) and unzip it somewhere it can stay.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the `extension` folder.
4. Open an order.

## Privacy

PipSort runs only on `store.tcgplayer.com` and `sellerportal.tcgplayer.com`. It makes two kinds of requests:

| Where | What | When |
| --- | --- | --- |
| GitHub | Downloads the card list | About once a day |
| Scryfall | Sends the product ID of a Magic card that isn't in the list | Only when you view one |

Full details are in the [privacy policy](PRIVACY.md).

<details>
<summary><b>How it works</b></summary>

<br>

```
TCGplayer link  ──►  product ID  ──►  card list  ──►  colored dots
                                          │
                                          └─ new Magic card? ask Scryfall once and remember
```

| File | Job |
| --- | --- |
| `extension/content.js` | Finds product links and draws the dots. Change colors and labels in `PALETTE`. |
| `extension/background.js` | Looks up IDs and downloads new card lists |
| `extension/magic.js` | Decides which colors a Magic card counts as |
| `tools/update-data.mjs` | Builds the card list (`node tools/update-data.mjs`, Node 18+) |
| `.github/workflows/update-cards.yml` | Runs that every day and publishes it to the `data` branch |

If a download fails or looks incomplete, PipSort keeps using the list it has.

</details>

## Credits

Card data from [Scryfall](https://scryfall.com), [TCGCSV](https://tcgcsv.com) and [pokemon-tcg-data](https://github.com/PokemonTCG/pokemon-tcg-data).

PipSort is an independent project. It is not affiliated with or endorsed by TCGplayer, Scryfall or any game publisher. Game and card names belong to their owners.
