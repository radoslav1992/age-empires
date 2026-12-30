# Design notes and assumptions

## Layout of the code
- `src/game/` rules (no DOM or WebGL in `Game`, `CityGrid`, `RoadGraph`, `BuildingManager`, `ResourceManager`, `EraManager`, `TechTree`, `CampaignMap`, `HexBattleEngine`, `QuestManager`, `Orders`, `Chronicle`, `Guide`) plus the 3D runtime (`Engine`, `IsoCamera`, `CityView`, `BattleView`, `Particles`, input).
- All balance numbers live in `src/game/data.ts`.
- `src/assets/` builds every mesh and texture in code. Menu pictures are renders of the same models.
- Rules publish events on `EventBus`; views and UI subscribe.

## How the look is made
- **Surfaces:** `surfaces.ts` paints 20 materials (thatch, tile, slate, masonry, plaster, bark, grass and so on) into one texture array at start-up. Each vertex names its layer, so a whole building is still one to three draw calls. `registerSurfaces` maps a palette colour to its material: pick a colour from the palette in `parts.ts` and the material follows.
- **Buildings:** `MeshKit` cuts large faces up and bakes soft contact shading into the vertices. Homes come in three variants, chosen by building number.
- **Ground:** grass, dirt, sand, rock and roads are blended in the shader. A small plan of the city tells it where people walk, so the grass wears away around buildings and roads.
- **The valley** (`src/game/Landscape.ts`) grows from noise with fixed seeds, so it is the same for everyone: woods that thin out into bushes, flower meadows, reeds along the river, and hard rock that breaks slopes into ledges. The land has finer triangles near the city than far away. Plants on the city's own land are placed again whenever something is built; the rest only when the season changes.
- **The harbour** (`src/game/HarbourView.ts`, models in `src/assets/harbour.ts` and `ships.ts`) lies in a straight bay cut into the coast, which trees and plants keep clear of. A ship's place depends only on the clock, so it is right after any absence and the same for visitors. It is in sight for 32 seconds after leaving and before coming home. Under way it carries a painted shadow and a painted wake; only in port does it cast a real shadow, because the shadow map is not drawn again for things that move. With reduced motion ships are simply there or away.
- **Animals** (`src/game/Wildlife.ts`) are decoration too: deer, sheep from the Bronze Age on, ducks, gulls and now and then a flock overhead. All of them together take less than a tenth of a millisecond per frame. With reduced motion they stand still and nothing flies.
- **People** on the roads are decoration. They never touch the rules or the saved city, and stay away when the device asks for reduced motion.
- **Interface:** `theme.ts` builds panels and buttons from the same surfaces, one material per age: timber, painted plaster, ironstone, claret velvet. Text on all four was checked for contrast.
- **Turned buildings** show their back walls, so those have windows too.
- **Music** is composed while it plays (`src/audio/Music.ts`): short motifs that repeat and vary, with instruments that change by age, and a march for battles. Pieces are separated by 9 to 23 seconds of quiet. It has its own switch next to the one for sounds and stops while the page is hidden. Pitch, rhythm and loudness were measured on recordings, but nobody has judged it by ear yet.
- **Campaign maps** are painted once, when a map is first opened (`atlas.ts`).

## Assumptions
- **Era unlocks:** entering an era unlocks its house, workshop, barracks and first unit at once. The rest of that era's buildings are unlocked by technologies.
- **Production repeats** the chosen timer until changed. Each building banks up to 20 finished cycles, online or offline, then waits to be harvested. This is what caps offline income.
- **Roads:** a building must touch a road that leads to the Town Hall. Touching the hall itself does not count. 1x1 decorations, ornaments and the Golden Garden need no road. Cutting a road pauses production and keeps its progress.
- **Happiness** = culture points / total population. Reaching 120% gives +20% gold and supplies. Low happiness has no penalty.
- **Roads and turning:** dragging with the remove tool takes up roads. Any building can be turned while it is placed or moved. One with unequal sides then swaps width and depth.
- **Four ages:** Stone, Bronze, Iron and Renaissance. The Renaissance (save version 4) brings merchant houses, windmills, the Star Fort, the Playhouse and Musketeers, with provinces on a third map, the New World. How long each age lasts is under “How long the game lasts”.
- **Research points** regenerate one every 1, 5, 10 or 12 minutes, depending on the age, up to 10. Points from quests, orders, prizes and battles may exceed 10. They set the pace of the ages, because gold can be hurried and points cannot.
- **Land:** the 20x20 valley is 25 plots of 4x4, nine unlocked at the start. Expansions need to border the city and cost a free token, gold and supplies (rising), or 60 diamonds.
- **Unit counters** form a cycle: Clubmen > Archers > Spearmen > Heavy Infantry > Clubmen. Musketeers stand outside it: nothing counters them, but shots do less harm to units in a forest. Lost units are gone, survivors heal. A battle past 40 rounds goes to the defender.
- **After the continent:** six harder provinces across the sea open once High Citadel falls. Taking Crown Isle opens the Raider Isles, which are never conquered: raiders come back with one of three armies, growing for the first twelve wins.
- **Quests** run from the first harvest to 20 treasures, 68 in all. The first 20 introduce the game and fill the Stone Age. Then royal decrees repeat without end: harvest, train, beat the raiders. Quests that ask for something the city already has can be claimed at once; decrees always count from when they start.
- **The harbour** opens with the Bronze Age and grows once per age, to three berths with a ship each. The price of a voyage is paid at departure and the cargo is agreed then, so entering a new age meanwhile changes nothing. Cargo grows with the age (1, 4 and 12 times), research points do not. Short trips earn more by the hour and long ones suit a night away. Overnight one ship adds about a seventh to what a Bronze Age city of six villas sets aside; in the Renaissance three ships on the longest route bring about as much as ten Merchant Houses. Nothing is random or lost at sea, and voyages cannot be hurried with diamonds. "Collect all" unloads ships too, at no extra price.
- **The suggested army** favours the strongest units and weighs counters against the share of defenders they work on.
- **Fonts** are system fonts, in keeping with zero external assets.
- **Starting diamonds:** 60, so the diamond features can be tried without the store. They may all go on ornaments, so the quest before “Hurry a job” pays out five more.
- **Great Wonders** are the long-term use for gold. There are five: the Sun Obelisk (gold, supplies and happiness), the Great Library (research speed and storage), the Grand Arena (attack), the Great Lighthouse (rounds stored while away) and the Grand Cathedral (extra workers who need no homes). The cathedral needs Architecture, a Renaissance technology. The library, the arena and the lighthouse need the plans held by Cedar Pass, High Citadel and Gull Harbour. Each has ten levels. Levels 2 to 5 take between 15 minutes and 3 hours; 6 to 10 take between 5 and 24 hours, cost steeply more and also need 10 research points, which is what the store holds at least. Never ask for more than that, or a city without a library could not pay.
- **Upgrading in place:** homes, forges and decorations can become the best later version that fits the same ground and has been learnt. The price is the new building's price less half of the old one's, so it is never cheaper or dearer than selling and building again. The old building keeps working until the new one is ready. Its new workers are needed from the start.
- **While something is being raised** it cannot be sold. It can be moved, and diamonds finish it at the usual rate.
- **Daily gift:** one a day, seven steps, then the week begins again. A missed day starts it over. Days change at midnight UTC, and the first gift is ready the day after the city is founded. Amounts grow with the age.
- **Invitations:** a new player who starts from a friend's link gets 25 diamonds at once. The friend gets 25 when that player reaches the Bronze Age, for at most ten players. Waiting for the Bronze Age makes it slow work to farm with throwaway guests.
- Registering moves the guest city into the new account. Signing in keeps the guest city for when the player signs out.

## How long the game lasts

Until version 6 of the saved city, a player who followed the quests was in the Bronze Age after two minutes, in the Iron Age after 27, and had researched everything on the fourth day. Now, in a simulation that plays by the quests:

| | Bronze Age | Iron Age | Renaissance |
| --- | --- | --- | --- |
| Three visits a day of 12 minutes | first visit, 14 minutes | day 3 | day 9 |
| One visit a day | first visit, 14 minutes | day 5 | day 19 |
| Never stops | 14 minutes | 6 hours | after more than 12 hours |

After two months of daily visits all technologies are known and 20 to 24 treasures found, but the wonders stand at levels 5 to 7 of 10 and most chapters of the chronicle have a step or two to go.

- **Prices, building times and rewards** grow by about ten times from one age to the next, and what homes and workshops bring grows with them. A home of a new age is always worth more than two of the old one.
- **The Stone Age** has a Longhouse, a Pottery Kiln, two more technologies and eight more quests, so that it is an age and not a corridor.
- **Old cities** (`upgradeState`) keep everything. Their savings are multiplied by 4, 8 or 13, as prices were, and they find the quest they were at. They receive the treasures of the sectors and raiders they had already beaten.

## The town square

Opens with the Bronze Age (`Orders`, `Chronicle`, `festivals.ts`, `treasures.ts`, `src/ui/SquareModal.ts`). Everything in it is worked out from the date and the city, so the browser and the server agree without storing a schedule. It needs no database migration, because all of it lives in the saved city.

- **Orders:** three a day, drawn for the day out of those the city can carry out, and counted from midnight UTC. Each pays gold, supplies and a research point.
- **Festivals** last from Monday to Sunday (UTC) and take turns, six in all. Each has a small advantage for everyone, a deed of the week in three steps, and five prizes for points. Three orders on five days and one step of the deed reach the fourth prize. **Prizes nobody collected are kept,** so a missed Sunday costs nothing.
- **Treasures:** 24 on six shelves. They come from festivals, 100 hours at sea, every tenth win over the raiders and four sectors. Nothing is found twice, and none can be bought: random contents for money would be a loot box. A full shelf helps the city for good. Once all are found, a find is worth 10 diamonds.
- **Chronicle:** 14 goals of five steps each. The first steps come in the first days and the last after months. Together they pay 1,330 diamonds.
- **Dots** on the button show what can be collected. There are no countdowns that threaten a loss, and nothing in the square costs diamonds.
- A new order needs an entry in `ORDERS` with a running total from `stats`, a new festival one in `FESTIVALS`. Adding a festival changes which one comes in which week.

## What diamonds buy

Everything is on show in the shop (`src/ui/ShopModal.ts`), at a fixed price, and nothing in it ends or runs out. **None of it shortens an age:** in the simulation above, a player who owns every comfort from the first minute reaches each age at the same time as one who owns none, because research points set the pace.

- **Looks** (`THEMES`) change the picture and nothing else. There are six groups, and the city wears one of each: Town Hall, valley, sky, roofs, roads and sails. 23 cost diamonds, from 40 to 400. What has been unlocked stays, and changing back is free. Friends see them too.
- **Trying on** (`Game.tryOn`) shows a look in the player's own city before it is paid for. It lives in the browser only and never touches the saved city. While sails are tried on, a ship lies at anchor even if all of them are at sea or none has been built.
- **Skies** (`src/assets/skies.ts`) set the light, the haze and the lamps. The clock of the game knows nothing of them, and battles keep the daylight.
- **Roofs** dye the colours of thatch, tiles and slate as a model is built (`MeshKit`). Golden buildings, wonders and the Town Hall keep their own.
- **Ornaments** (`src/assets/ornaments.ts`) are 12 decorations from 15 to 400 diamonds, for any number of places, except the Golden Spheres, of which there is one. They need no road and no age. Diamond for diamond they please people less than the Golden Garden, and they count for nothing in the rankings. Four have parts that move. Those receive no shadows, because shadows are only drawn again when the city changes, and they stand still with reduced motion.
- **Comforts** (`COMFORTS`) are bought once: ten recruits in a row instead of five, “Collect all” for nothing, and four more rounds banked while away.
- Looks and comforts ask a second time before diamonds are spent, and an ornament has to be placed. After a purchase the hand is empty, so that a stray tap does not buy a second one.
- **Old cities** need no migration: `upgradeState` fills in the plain looks.

## Showing new players around

- **The guide** (`src/game/Guide.ts`) works out the next tap during the first 20 quests; `src/ui/Pointer.ts` rings it and says why. It looks at the city and the open panels afresh every time and keeps no script, so players can wander off, spend their gold on something else or build where no road leads. It never blocks a tap.
- It covers what a quest needs but does not mention: gold and supplies that run out, missing technologies, roads that lead nowhere, a panel in the way. In the first battle it points at the move the built-in tactics would make.
- A new city opens with a short welcome that offers to show the player around or leave them alone. "Hide tips" in the quest panel does the same later. The browser remembers the choice; it is not part of the city.
- Guests are reminded once, on reaching the Bronze Age, that their city lives only in this browser, with a button to create an account.
- The pictures in the welcome are drawn one at a time after the city appears, so they do not hold up the first view.
- When a starter quest is done, its panel says in one sentence what the player has learned.
- The first quest is collecting gold, because it shows a reward after one tap. After the first battle, players finish a job with diamonds, so they know what those are for. Whatever they build away from the road gets one before the guide goes on, or it would stand idle.
- At one tap a second the first ten quests take two minutes and all 20 about a quarter of an hour. Only the last three have waits longer than two minutes. A test keeps it between 10 and 25 minutes. People who read will need longer.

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
- **Cleanup:** a cron trigger runs every hour at minute 17. At 03:17 UTC it deletes guests whose city has not changed for 90 days, plus expired sessions and email links. Every visit counts as a change. Accounts, and guests with an order that was not a test, are never deleted.
- **Playing needs a connection.** Short dropouts are bridged by retrying.

- **Changing the email address and deleting the account** both ask for the password. The new address counts as unconfirmed until its link is opened, and the old one gets a notice when email is on. Deleting removes the user, city, sessions, orders and email links at once.
- **Limits:** passwords and visits are limited by IP address, everything a player does in their city by player: 300 requests a minute. The game sends its actions in batches at least 0.3 seconds apart, so it stays below 200.

## Sharing and growth
- **A shared city** lives at `/c/<code>`. Visitors get buildings, land, themes, conquered sectors, the ships in the harbour without their cargo and the ruler's name, and nothing else (`publicCity`). Looking does not create a city. Switching the link off deletes its code for good.
- **Link previews:** all pages run through `worker/share.ts`, which fills in full addresses, the language and, for `/c/*`, the city's title. Shared cities are kept out of search engines.
- **Search engines** get the main address of each page from its `canonical` link, and the list of pages from `public/sitemap.xml`. Both name `https://mudtomarble.com`, so change them with the domain. `robots.txt` keeps search engines away from `/api/`, because every visit there founds a city. They therefore see the screen for a game that cannot start, which is why it says what the game is.
- **The pictures** in `public/preview` and `public/icons` are renders of this game and its own icon, not outside assets. Render them again if the look changes much.
- **Installing:** the manifest and icons let phones add the game to the home screen. There is no offline mode, because playing needs the server.
- **Security headers** are in `public/_headers`. The content security policy allows this site's own files and one outside script, the visitor counter.
- **Visitor counter:** Cloudflare Web Analytics. Cloudflare adds it to every page of the domain by itself, so there is no code for it here, only the `script-src` entry that lets it run and a paragraph on the privacy page. It reports to `/cdn-cgi/rum` on this domain. By default Cloudflare leaves out visitors from the EU, the UK and Switzerland; in the dashboard this is under Web Analytics, Manage site.

## Friends and rankings
- **Becoming friends** takes one side: whoever has a link to a city can add its owner, and starting from an invitation does it too. The other side sees a "New" mark in the list. Either side can end it while visiting the other's city. Up to 50 friends each.
- **Friends can visit each other** at `/f/<id>`, even after the link was switched off. They see what any visitor sees, plus points.
- **Helping** is once a day (UTC) per friend. The helper is paid at once; the owner receives their share and a notice when they next open the game. Each side gets 30 gold and 20 supplies times the daily scale of its own age, so helping never moves goods from one city to another. Help waits up to seven days.
- **Points** (`src/game/score.ts`) count what has been built up: residents, technologies, sectors, wonder levels and berths in the harbour. Spending gold never costs any. The server calculates them when a city is saved.
- **The world ranking** is off until a player with an account switches it on, because it shows their ruler name to everyone. It lists the best 50.
- **There is no tool to moderate names** or report players. To hide a name from the ranking, set `ranked = 0` for that user in `scores`; the player could switch it on again.
- **Without migration 0004** the game works as before, and only the friends panel shows an error.

## Bulgarian
One code base, one Worker, one database and one Stripe account serve both languages, and a city opens in either. `<html lang="bg">` is the only signal in the browser, and API calls carry it to the Worker as `x-lang: bg`.
- **A text of the game** is written in English inside `t('Text with {0}', value)`, or `tn(n, 'one {0}', 'many {0}')` for a count. The English text is the key. Its Bulgarian goes into `src/bg.ts`, a chunk that only Bulgarian players load. Tables such as `src/game/data.ts` stay English and are translated where they are shown; `later()` marks a text elsewhere that is translated later. A missing text shows in English, and `npm test` lists every text without Bulgarian, with other `{n}` holes or no longer used.
- **A text of the Worker** (emails, the statement of a withdrawal, the payment page, link previews) is in `worker/language.ts`. Error messages travel in English and the game translates them.
- **Tone:** "ти" in the game, "вие" in rules and emails, no forms that guess the player's gender, „these quotes“, `1,99 €`.
- **The pages:** `bg/page.ts` makes `dist/bg/index.html` from the built `index.html` during the build, which stops if a piece it replaces has changed. `bg/privacy.html` and `bg/terms.html` say the same as the English pages, so change them together. Links in all three are relative, so they work under `/bg/` and at the root of another address. `public/preview/bg` has the link pictures with the Bulgarian name.
- **Layout:** Bulgarian words are longer. The `:lang(bg)` rules in `src/ui/style.css` make room on phones and leave English alone. Look at 320, 360, 390 and 430 wide and at a phone on its side after changing a screen.
- **Emails that go out later** know the language from the id of the withdrawal, which ends in `_bg` for Bulgarian players. Nothing was added to the database.
- **Its address** is `https://mramor.nakilima.com`, a custom domain of the Worker that stands in `BG_SITE` in `wrangler.jsonc`. It shows the Bulgarian game at the root, `/bg` on the English address redirects there, and canonical links, `hreflang`, the sitemap and emails follow. Previews of other branches keep it at `/bg`, and so does `wrangler dev --var BG_SITE:`. To move it, add the new address in Cloudflare first. Cookies belong to one address, so guests then start a new city, and players with an account sign in again.

## Privacy and terms
`privacy.html` and `terms.html` describe what the code does today, so change them together with it. They were not written by a lawyer: have them checked before taking money. Both name the company that runs the game and the support address.

**Support mail** goes to `support@buttonfort.com`, shared by all Button Fort games. Both pages and the account panel show it. A rule under Email Routing for `buttonfort.com` has to forward it to an inbox, or Cloudflare turns the mail away. To change the address, edit `src/services/contact.ts` and the rule.

## Email
The game sends from `noreply@buttonfort.com`, set as `EMAIL_FROM` in `wrangler.jsonc` for the live site and for previews. While it is empty, no email is sent, the game hides everything that needs it, and the store cannot take real payments. To use another domain, once it uses Cloudflare DNS:
1. In the dashboard, open Compute > Email Service > Email Sending, choose Onboard Domain and wait until the domain is ready.
2. Set `EMAIL_FROM` in `wrangler.jsonc`, for example `noreply@yourdomain.com`, and deploy. Set it in the file, because a deploy overwrites values changed in the dashboard.
3. Register with your own address and follow the link.

Sending to any address needs the Workers Paid plan. Links use the address the player has open, so add the domain to the Worker first if players should see it in emails. Locally, `npx wrangler dev --var EMAIL_FROM:noreply@example.com` writes emails to files in `.wrangler/tmp/email` instead of sending them.

## Taking real payments
`CHECKOUT` in `wrangler.jsonc` is `stripe-managed` for the live game: Stripe takes the payments and is the seller. The diamond store stays closed until the Worker has both Stripe secrets, and with a test key it opens only for the accounts in `SHOP_TESTERS`. With `test` packs are credited without charging: previews and the tests use it, and `npx wrangler dev --var CHECKOUT:test` does so locally. `off` closes the store.

In the Cloudflare dashboard, open the Worker `age-empires`, then Settings > Variables and Secrets, and add these with the type Secret, because text can be read by everyone with access to the account. Values from a Stripe sandbox come first:

| Name | Value |
| --- | --- |
| `STRIPE_SECRET_KEY` | The test key, `sk_test_…`. A restricted key works too, if it may write Checkout Sessions and Refunds. |
| `STRIPE_WEBHOOK_SECRET` | The signing secret of the webhook for `https://mudtomarble.com/api/stripe`, which needs the events `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `charge.refunded`. The sandbox already has it. |
| `SHOP_TESTERS` | The email of your account in the game. Separate several with commas. |

Then sign in with that account, buy a pack with the card `4242 4242 4242 4242`, spend a few diamonds, withdraw from it in the shop, and check the refund in Stripe and the email. If the refund is missing, the Worker’s logs show what Stripe answered, including a permission the key lacks.

To sell for real, add the same webhook in live mode and replace the first two secrets with the live ones. Delete `SHOP_TESTERS` to open the store to everyone. Stripe does not allow trying it out with your own card in live mode, so the first real sale is the first real test. Deleting `STRIPE_SECRET_KEY` closes it again. While `EMAIL_FROM` is empty the store stays closed too, because a withdrawal could not be confirmed.

- **Managed Payments** means that Stripe sells in its own name and handles VAT and sales tax. A sandbox accepted the request that `openCheckout` sends, on 28 December 2026. It refuses a `custom_text`, so what the buyer has to know is in the product description. With `CHECKOUT` set to plain `stripe` the tax is yours to register, collect and pay.
- **Prices** are in euros and include tax (`src/services/packs.ts`), so players pay what the shop shows, as EU law asks. In dollars Stripe adds the tax on top, and also charges for changing the money into euros. Buyers elsewhere can still see their own currency on Stripe’s page.
- **Several games share the Stripe account,** and Stripe tells each of them about every payment. `metadata[game]` keeps them apart.
- Diamonds are credited by the webhook, or when the player returns if that comes first. An order is credited once, however often either happens.
- Only accounts can buy, because a guest city is lost with the browser's cookies.
- **A full refund takes the diamonds back,** whether it was made in the Stripe dashboard or by Stripe itself, which may refund a buyer within 60 days without asking. What was already spent is gone, because a balance never goes below zero. What the player gave back by withdrawing is not taken again. Partial refunds and disputes change nothing in the game.
- **Without migration 0006** no payment can be credited, and the withdrawal screen shows an error. The rest of the game works.

### Withdrawing from a purchase
EU law gives buyers 14 days to withdraw, and online shops have to offer it as a function: a button named “Withdraw from contract here”, then “Confirm withdrawal”, then a confirmation by email with the content, date and time (in Bulgaria article 52a of the Consumer Protection Act). EU consumer authorities hold that the right cannot be waived for game currency. The game offers it to everyone, in the shop and in the account panel (`worker/withdraw.ts`, `src/ui/WithdrawView.ts`). Keep both button names as they are. The terms and the Button Fort refund page say the same, so change them together.
- **What goes back** is the diamonds not yet spent, once per purchase, and the same share of what was paid, including tax. Diamonds from play count as spent before bought ones, which favours the player.
- **Taking the diamonds and writing down the statement** happen in one transaction. The refund and the email follow, and the hourly trigger repeats whichever failed. If Stripe refuses at first, `support@buttonfort.com` gets an email with the order. A refund made by hand in Stripe after the withdrawal counts as the refund, so nothing is paid twice.
- **A refund the bank turns down later** only shows in the Stripe dashboard, and has to be paid another way.
- **The button works for 20 days,** because the law counts whole days and moves a last day that falls on a weekend or holiday. The game only promises 14.
- **Test purchases** can be withdrawn from as well, without money. They send an email only to a confirmed address, because anyone can make them for free.
- **Open cases:** `SELECT * FROM withdrawals WHERE refunded_cents IS NULL OR (email IS NOT NULL AND mailed_at IS NULL)`.
- **Without migration 0005** the game and the store work as before, and only the withdrawal screen shows an error.

## Performance
- Terrain tiles, roads, trees, rocks, signs, hexes and particles are instanced. Each building is one to three draw calls with shared materials.
- The shadow map only re-renders on frames where something moved. Villagers use a painted spot instead, so they never trigger it.
- Pixel ratio is capped at 2. If frames stay above 24 ms, `Engine` lowers the drawing resolution in steps, and undoes a step that did not help.

## Tests
`npm test` builds the game and then runs `tests/`: the rules on their own, a newcomer who only does what the guide says, also after 60 random starts, the town square over weeks and months, and the real Worker against an empty local database with a stand-in for Stripe. GitHub runs it for pull requests and for `main`.

## Deploying to Cloudflare
- The game was called Age Empires until 26 December 2026. The Worker, both databases, the package and the `integration_identifier` for Stripe keep the old name, because the live site and its saved cities hang on them.
- Connect the repository under Workers & Pages. The Worker name must be `age-empires`, the build command `npm run build` and the deploy command `npx wrangler deploy`. Secrets are needed only for selling diamonds.
- Apply migrations before deploying code that needs them: `npm run db:remote` for the live database and `npm run db:preview` for the preview one. The API token Cloudflare creates for builds has no D1 permission, so this is a step you run yourself. 0001 to 0006 are applied to both.
- Branch previews use the `previews` part of `wrangler.jsonc` and a database of their own, `age-empires-preview`. Settings are not inherited, so a new binding has to be added in both places.
