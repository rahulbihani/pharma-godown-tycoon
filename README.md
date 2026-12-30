# Pharma Godown Tycoon · India

[![Play now](https://img.shields.io/badge/%E2%96%B6%20Play%20now-free%20in%20your%20browser-0a6b4e?style=for-the-badge)](https://rahulbihani.github.io/pharma-godown-tycoon/)
[![MIT licence](https://img.shields.io/github/license/rahulbihani/pharma-godown-tycoon?style=for-the-badge)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/rahulbihani/pharma-godown-tycoon?style=for-the-badge)](https://github.com/rahulbihani/pharma-godown-tycoon/stargazers)
[![Made with three.js](https://img.shields.io/badge/made%20with-three.js-14211c?style=for-the-badge)](https://threejs.org/)

A 3D business simulation you play in the browser. Walk around a two-floor medicine warehouse (a *godown*) and grow it from a small trader into a super stockist: buy from 20 pharma companies, sell to wholesalers, chemists, doctor clinics, hospitals, e-pharmacies and your own online portal, and keep cash, credit, GST, claims and staff under control.

## [▶ Play the game](https://rahulbihani.github.io/pharma-godown-tycoon/)

It runs in your browser with nothing to install, no sign-up and no ads, and your progress is saved there automatically. It works with a keyboard and mouse, and on phones and tablets with an on-screen joystick.

If you enjoy it, a ⭐ on this repo helps other players find it.

[![Start screen beside the 3D warehouse, with stocked racks and the first-floor offices](screenshots/start.webp)](https://rahulbihani.github.io/pharma-godown-tycoon/)

## Screenshots

| | |
| --- | --- |
| ![Warehouse floor with racks, a forklift, the stairs and the daily advice box](screenshots/warehouse.webp)<br>**The warehouse floor**, with your goal and daily advice on the left | ![First-floor offices with a coloured desk for each department](screenshots/offices.webp)<br>**The first-floor offices**, with eight of the 13 departments |
| ![Dispatch desk at the loading dock with three staff in hi-vis vests](screenshots/dispatch.webp)<br>**The dispatch dock**, where hired staff ship your orders | ![Purchase desk listing pharma companies, products, rates and demand](screenshots/purchase.webp)<br>**Purchase**: rates, stock and demand for each company |

![Analytics desk showing sales, share and margin for each sales channel](screenshots/analytics.webp)

**Analytics**: which sales channels earn the most, and what to do next

## What you do

- **Purchase** stock from 20 pharma companies, become their authorised distributor for better rates and credit, and pick up bargains in the trade market.
- **Sell** through six channels: wholesalers, retail chemists, MR / doctor clinics, corporate hospitals (by tender), e-pharmacies and an online B2B portal.
- **Run the order loop:** accept orders, raise GST invoices, dispatch with your vans, and collect payment.
- **Manage the business:** credit limits, customer returns, expiry exchange, company claims, GST returns, hiring staff, marketing campaigns and your own brand.
- **Follow the advisor:** a daily "What to do today" box suggests the next steps, and **Do all** carries them out for you.

## Why this game

Most tycoon games are about theme parks, railways or restaurants. This one is about the unglamorous middle of the medicine supply chain: the stockist who buys from pharma companies and keeps thousands of chemists, clinics and hospitals supplied. It is built from how the trade actually runs in India: thin margins over the price to stockist, GST invoices, credit days, expiry returns and company claims. Students of pharmacy, commerce and business management can use it to see how a distribution business makes, and loses, money.

## Controls

| Key | Action |
| --- | --- |
| W A S D | Walk (hold Shift to run, drag the mouse to look) |
| E | Open the department desk you are standing at |
| Tab | Department directory: jump to any desk |
| G | Show or hide the arrows to your current goal |
| T | Show or hide the daily advice box |
| Space | Pause or resume |
| 1 / 2 / 3 | Game speed: 1×, 2× or 4× |
| N | Skip to the next day |
| Esc | Close a desk |

On a phone or tablet, drag the joystick to walk (push past its edge to run), drag the screen to look, and tap **Use** at a desk. **Directory** jumps straight to any department.

## Run it yourself

No build step. Serve this folder with any static web server, for example:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. It uses [three.js](https://threejs.org/) from a CDN, so it needs an internet connection.

## Roadmap

Ideas the game could grow into. Each one is a good place to start contributing:

- [ ] Hindi and other Indian language versions
- [ ] Sound effects and background music
- [ ] Export and import a saved game
- [ ] Achievements for milestones like first authorisation or ₹1 crore turnover
- [ ] Seasonal demand (monsoon, flu season, festival stock-ups)
- [ ] Colour-blind friendly desk colours
- [ ] A shareable end-of-year business report card

Have another idea? [Suggest it](https://github.com/rahulbihani/pharma-godown-tycoon/issues/new/choose).

## Contributing

Bug reports, ideas, translations and pull requests are welcome. There is no build step, so you can start in a minute: see [CONTRIBUTING.md](CONTRIBUTING.md) and the [`good first issue`](https://github.com/rahulbihani/pharma-godown-tycoon/labels/good%20first%20issue) label. Changes are listed in the [changelog](CHANGELOG.md).

## Note

Company names are used only as supplier references. Products are generic molecules, and all prices, schemes and events are fictional and simplified for play. This is a game, not business, tax or medical advice.

## License

[MIT](LICENSE)
