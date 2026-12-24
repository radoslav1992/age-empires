# Design notes and assumptions

## Layout of the code
- `src/game/` rules (no DOM or WebGL in `Game`, `CityGrid`, `RoadGraph`, `BuildingManager`, `ResourceManager`, `EraManager`, `TechTree`, `CampaignMap`, `HexBattleEngine`, `QuestManager`) plus the 3D runtime (`Engine`, `IsoCamera`, `CityView`, `BattleView`, `Particles`, input).
- All balance numbers live in `src/game/data.ts`.
- `src/assets/` builds every mesh and texture in code. Menu pictures are renders of the same models.
- Rules publish events on `EventBus`; views and UI subscribe.

## Assumptions
- **Era unlocks:** entering an era unlocks its house, workshop, barracks and first unit at once. The rest of that era's buildings are unlocked by technologies.
- **Production repeats** the chosen timer until changed. Each building banks up to 20 finished cycles, online or offline, then waits to be harvested. This is what caps offline income.
- **Roads:** a building must touch a road that leads to the Town Hall. Touching the hall itself does not count. 1x1 decorations and the Golden Garden need no road. Cutting a road pauses production and keeps its progress.
- **Happiness** = culture points / total population. Reaching 120% gives +20% gold and supplies. Low happiness has no penalty.
- **Research points** regenerate one per minute up to 10. Points from quests and battles may exceed 10.
- **Land:** the 20x20 valley is 25 plots of 4x4, nine unlocked at the start. Expansions need to border the city and cost a free token, gold and supplies (rising), or 60 diamonds.
- **Unit counters** form a cycle: Clubmen > Archers > Spearmen > Heavy Infantry > Clubmen. Lost units are gone, survivors heal. A battle past 40 rounds goes to the defender.
- **Fonts** are system fonts, in keeping with zero external assets.
- **Starting diamonds:** 60, so the diamond features can be tried without the store.
- Registering moves the guest city into the new account. Signing in leaves the guest city on the device.

## Connecting real services
- **Accounts:** implement `AuthService` with Supabase Auth and swap it in `src/main.ts`. Local accounts hash passwords with PBKDF2 but exist only on the device; they are a stand-in, not security.
- **Saves:** implement `SaveBackend` (`read`, `write`, `remove`) over a table with one JSON row per user. For `pagehide`, use `fetch` with `keepalive`.
- **Payments:** implement `PaymentProvider.pay` to open Stripe or Lemon Squeezy checkout. The webhook must verify the signature and credit diamonds on the server, keyed by order id. `StoreService.fulfil` already ignores repeated order ids within a session.
- The client is trusted today. Before charging money, move at least the diamond balance and spending to the server.

## Performance
- Terrain tiles, roads, trees, rocks, signs, hexes and particles are instanced. Each building is one to three draw calls with shared materials.
- The shadow map only re-renders on frames where something moved. Pixel ratio is capped at 2.

## Deploying to Cloudflare
`npm run deploy` builds and runs `wrangler deploy` using `wrangler.jsonc` (Workers static assets). For Pages, use build command `npm run build` and output directory `dist`.
