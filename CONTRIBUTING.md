# Contributing to Pharma Godown Tycoon

Thanks for wanting to help. Bug reports, ideas, translations and code are all welcome, and you don't need to know anything about the pharma trade to contribute.

## Quick start

There is no build step and nothing to install.

```bash
git clone https://github.com/<your-username>/pharma-godown-tycoon.git
cd pharma-godown-tycoon
python3 -m http.server 8000
```

Open http://localhost:8000 and play. Edit a file, refresh the page, and you see the change. [three.js](https://threejs.org/) loads from a CDN, so you need an internet connection.

## Where things live

| File | What it holds |
| --- | --- |
| `index.html` | Page layout and all CSS |
| `js/main.js` | Start-up, keyboard input, the HUD and the game loop |
| `js/touch.js` | Joystick and Use button for touch screens |
| `js/world.js` | The 3D warehouse, people, camera and movement (three.js) |
| `js/sim.js` | The business simulation: cash, orders, stock, credit, GST, saving |
| `js/ui.js` | Every department desk and panel |
| `js/advisor.js` | The daily "What to do today" advice |
| `js/actions.js` | What the advice buttons actually do |
| `js/data.js` | Suppliers, products, customers, departments and prices |
| `js/icons.js` | Small SVG icons |

Game state lives in one object, `S`, in `js/sim.js`. It is saved to `localStorage`, so if you change its shape, make sure older saves still load.

## Good first contributions

Look for issues labelled [`good first issue`](https://github.com/rahulbihani/pharma-godown-tycoon/labels/good%20first%20issue). Some ideas that are always welcome:

- Translate the interface (Hindi, Marathi, Gujarati, Tamil and others)
- Fix a typo or an unclear sentence in a desk or in the help screen
- Add a sound effect for billing, dispatch or a new day
- Improve the game on small phone screens
- Balance tweaks: if something is far too easy or too hard, open an issue with your numbers

## Making a change

1. Fork the repo and create a branch: `git checkout -b my-change`.
2. Keep the change focused on one thing.
3. Play a few game days to check nothing else broke, on desktop and, if you can, on a phone.
4. Open a pull request that says what you changed and why. A screenshot or short clip helps a lot for anything visual.

## Style

- Plain JavaScript modules, no framework and no build tools. Please keep it that way, so anyone can open the files and play.
- Match the style of the file you are editing.
- All company, product and price data is fictional game data. Please don't add real brand names, real prices or medical advice.

## Reporting bugs

Open an issue with the **Bug report** form. Say what you did, what you expected and what happened, plus your browser and device. If the console (F12) shows a red error, paste it in.

## Code of conduct

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
