# Pharma Godown Tycoon · India

A 3D business simulation you play in the browser. Walk around a two-floor medicine warehouse (a *godown*) and grow it from a small trader into a super stockist: buy from 20 pharma companies, sell to wholesalers, chemists, doctor clinics, hospitals, e-pharmacies and your own online portal, and keep cash, credit, GST, claims and staff under control.

**▶ Play it: https://rahulbihani.github.io/pharma-godown-tycoon/**

Your progress is saved in your browser automatically.

## What you do

- **Purchase** stock from 20 pharma companies, become their authorised distributor for better rates and credit, and pick up bargains in the trade market.
- **Sell** through six channels: wholesalers, retail chemists, MR / doctor clinics, corporate hospitals (by tender), e-pharmacies and an online B2B portal.
- **Run the order loop:** accept orders, raise GST invoices, dispatch with your vans, and collect payment.
- **Manage the business:** credit limits, customer returns, expiry exchange, company claims, GST returns, hiring staff, marketing campaigns and your own brand.
- **Follow the advisor:** a daily "What to do today" box suggests the next steps, and **Do all** carries them out for you.

## Controls

| Key | Action |
| --- | --- |
| W A S D | Walk (hold Shift to run, drag the mouse to look) |
| E | Open the department desk you are standing at |
| Tab | Department directory: jump to any desk |
| G | Show or hide the arrows to your current goal |
| T | Show or hide the daily advice box |
| N | Skip to the next day |
| Esc | Close a desk |

## Run it yourself

No build step. Serve this folder with any static web server, for example:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. It uses [three.js](https://threejs.org/) from a CDN, so it needs an internet connection.

## Note

Company names are used only as supplier references. Products are generic molecules, and all prices, schemes and events are fictional and simplified for play. This is a game, not business, tax or medical advice.
