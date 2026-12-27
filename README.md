# Crossdrop
Finds Roblox game mechanics worth reinventing in Fortnite. Not affiliated with Roblox or Epic Games.

- `npm start` runs it at http://localhost:4317
- `.github/workflows/record.yml` takes a reading of the Roblox charts about every half hour and keeps the history on the `data` branch
- Saved games and notes stay in each visitor's browser
- `.github/workflows/wide.yml` looks for smaller Roblox games and measures Fortnite islands every four hours, and keeps them on the `wide` branch
- AI apps can connect at `/mcp` (Streamable HTTP, no sign-in, read only).
- Island pictures and Fortnite Discover rows come from the free [Osirion Fortnite API](https://fnapi.osirion.gg). Pictures stay on Epic's image server
- Earnings are estimates. `earn.js` lists the official totals from Roblox and Epic they are built on
- `archive.js` is run by hand to collect past visit totals from the Internet Archive into `visits.json`
