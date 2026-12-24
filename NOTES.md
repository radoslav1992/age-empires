# Design notes and assumptions

## Layout of the code
- `src/game/` rules (no DOM or WebGL in `Game`, `CityGrid`, `RoadGraph`, `BuildingManager`, `ResourceManager`, `EraManager`, `TechTree`, `CampaignMap`, `HexBattleEngine`, `QuestManager`) plus the 3D runtime (`Engine`, `IsoCamera`, `CityView`, `BattleView`, `Particles`, input).
- All balance numbers live in `src/game/data.ts`.
- `src/assets/` builds every mesh and texture in code. Menu pictures are renders of the same models.
- Rules publish events on `EventBus`; views and UI subscribe.

## How the look is made
- **Surfaces:** `surfaces.ts` paints 20 materials (thatch, tile, slate, masonry, plaster, bark, grass and so on) into one texture array at start-up. Each vertex names its layer, so a whole building is still one to three draw calls. `registerSurfaces` maps a palette colour to its material: pick a colour from the palette in `parts.ts` and the material follows.
- **Buildings:** `MeshKit` cuts large faces up and bakes soft contact shading into the vertices. Homes come in three variants, chosen by building number.
- **Ground:** grass, dirt, sand, rock and roads are blended in the shader. A small plan of the city tells it where people walk, so the grass wears away around buildings and roads.
- **People** on the roads are decoration. They never touch the rules or the saved city, and stay away when the device asks for reduced motion.
- **Interface:** `theme.ts` builds panels and buttons from the same surfaces, one material per age: timber, painted plaster, ironstone. Text on all three was checked for contrast.
- **Campaign maps** are painted once, when a map is first opened (`atlas.ts`).

## Assumptions
- **Era unlocks:** entering an era unlocks its house, workshop, barracks and first unit at once. The rest of that era's buildings are unlocked by technologies.
- **Production repeats** the chosen timer until changed. Each building banks up to 20 finished cycles, online or offline, then waits to be harvested. This is what caps offline income.
- **Roads:** a building must touch a road that leads to the Town Hall. Touching the hall itself does not count. 1x1 decorations and the Golden Garden need no road. Cutting a road pauses production and keeps its progress.
- **Happiness** = culture points / total population. Reaching 120% gives +20% gold and supplies. Low happiness has no penalty.
- **Research points** regenerate one per minute up to 10. Points from quests and battles may exceed 10.
- **Land:** the 20x20 valley is 25 plots of 4x4, nine unlocked at the start. Expansions need to border the city and cost a free token, gold and supplies (rising), or 60 diamonds.
- **Unit counters** form a cycle: Clubmen > Archers > Spearmen > Heavy Infantry > Clubmen. Lost units are gone, survivors heal. A battle past 40 rounds goes to the defender.
- **After the continent:** six harder provinces across the sea open once High Citadel falls. Taking Crown Isle opens the Raider Isles, which are never conquered: raiders come back with one of three armies, growing for the first twelve wins.
- **Quests** run from the first hut to Crown Isle, 31 in all. Then royal decrees repeat without end: harvest, train, beat the raiders. Quests that ask for something the city already has can be claimed at once; decrees always count from when they start.
- **The suggested army** favours the strongest units and weighs counters against the share of defenders they work on.
- **Fonts** are system fonts, in keeping with zero external assets.
- **Starting diamonds:** 60, so the diamond features can be tried without the store.
- Registering moves the guest city into the new account. Signing in keeps the guest city for when the player signs out.

## Server
- `worker/` is the API, `migrations/` the D1 schema. Both sides run the same rules from `src/game/`.
- **Actions:** the UI changes a city only through `Game.dispatch(action)`. The browser applies the action at once, and `CityLink` sends it in small batches. The Worker loads the stored city, replays the actions and saves the result.
- **Agreement:** each batch carries a hash of the city the browser ended up with. If the server's differs, it returns its own city and the browser adopts it.
- **Time** is server time. An action can be dated at most 2 minutes back, never before the previous action and never in the future.
- **Concurrent writes:** every write checks the city's `rev`, so two requests cannot spend the same gold. When two tabs or devices play at once, the later one is shown the latest city.
- **Battles:** the server picks the seed and the browser sends back the list of turns, which the server replays. Leaving mid-battle lets Auto-Battle finish it, so closing the page never saves an army. The seed is visible to the browser, so a determined player could work out damage rolls ahead of time.
- **Accounts:** the first visit creates a guest with a cookie. Registering turns that guest into an account. Passwords use PBKDF2 with 100,000 iterations, the most Workers allow.
- **Email links:** confirmation links last 24 hours and password links 1 hour. Each works once, and only a hash is stored. An account can trigger one email of each kind every 2 minutes and five a day. The token sits after the `#` and is only used by a POST, so link scanners that just fetch the page do not use it up.
- **Unconfirmed accounts** can play normally and see a reminder in the account panel. If someone registers an address they do not own, its owner can take the account over with a password reset, which signs everyone else out and also confirms the address.
- **"Forgot your password?"** gives the same answer whether or not the address has an account. Registering does say when an address is taken.
- **Cleanup:** every day at 03:17 UTC a cron trigger deletes guests whose city has not changed for 90 days, plus expired sessions and email links. Every visit counts as a change. Accounts, and guests with an order that was not a test, are never deleted.
- **Playing needs a connection.** Short dropouts are bridged by retrying.

## Switching email on
Until `EMAIL_FROM` is set, no email is sent and the game hides everything that needs it. Once the domain uses Cloudflare DNS:
1. In the dashboard, open Compute > Email Service > Email Sending, choose Onboard Domain and wait until the domain is ready.
2. Set `EMAIL_FROM` in `wrangler.jsonc`, for example `noreply@yourdomain.com`, and deploy. Set it in the file, because a deploy overwrites values changed in the dashboard.
3. Register with your own address and follow the link.

Sending to any address needs the Workers Paid plan. Links use the address the player has open, so add the domain to the Worker first if players should see it in emails. Locally, `npx wrangler dev --var EMAIL_FROM:noreply@example.com` writes emails to files in `.wrangler/tmp/email` instead of sending them.

## Taking real payments
`CHECKOUT` in `wrangler.jsonc` is `test`: packs are credited without charging. `off` closes the store. For Stripe or Lemon Squeezy, have `checkout` in `worker/store.ts` create a pending order and return the provider's checkout URL, then call `fulfil(orderId)` from a webhook route after verifying its signature. That route must skip the `Origin` check in `worker/index.ts`. `fulfil` credits an order once, however often it is called.

## Performance
- Terrain tiles, roads, trees, rocks, signs, hexes and particles are instanced. Each building is one to three draw calls with shared materials.
- The shadow map only re-renders on frames where something moved. Villagers use a painted spot instead, so they never trigger it.
- Pixel ratio is capped at 2. If frames stay above 24 ms, `Engine` lowers the drawing resolution in steps, and undoes a step that did not help.

## Deploying to Cloudflare
- Connect the repository under Workers & Pages. The Worker name must be `age-empires`, the build command `npm run build` and the deploy command `npx wrangler deploy`. No secrets are needed.
- `0001_init.sql` and `0002_email.sql` are already applied to the `age-empires` database. The API token Cloudflare creates for builds has no D1 permission, so run `npm run db:remote` yourself for later migrations, before deploying code that needs them.
- Branch previews use the same database as production.
