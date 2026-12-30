# PuroLogic Logistic Board

Watch shipment portal: admins run the board, clients follow their own watches. See README.md for roles and features.

## Stack

- Node.js 22.13+ with Express 5, EJS templates, and the built-in `node:sqlite` database. No build step, no ORM.
- `server.js` wires the app. `src/db.js` holds the schema and shared queries, `src/routes/` the pages, `src/format.js` the helpers every view can call.
- `views/partials/top.ejs`, `mid.ejs`, `bottom.ejs` are the page frame: left content, then the right-hand aside. Shared pieces: `costs.ejs` (the cost list), `filerow.ejs`, `moneytabs.ejs`, `guide.ejs` (What to do now), `trip.ejs` (the route line, from `F.journey()`), `picrow.ejs` (small pictures in a list), `tell.ejs` (a message ready for WhatsApp).
- All styling is in `public/app.css` (design tokens at the top). The typeface is Geist, self-hosted in `public/fonts`; the icons in `src/format.js` are Lucide shapes; the colours come from Radix Colors. Credits and licences are in `THIRD-PARTY.md`.
- One colour means one thing everywhere: violet = coming, amber = being checked or still to pay, pink = waits for the client, cyan = packing, blue = on the way, green = delivered or paid, coral = a problem. Add `c-violet`, `c-amber`, … to an element, and take the class from `chipClass()`, `stageTone()`, `placeTone()` or `areaTone()` in `src/format.js`, never by hand for a status. Brand red is only for the one main button on a page; other saves are `btn-dark`. Words need a contrast of 4.5 to 1 in dark and in light.

## Run and check

- `npm run demo` starts on http://localhost:3100 with sample data in `./data-demo`. Demo sign-ins are at the top of `scripts/seed.js`.
- `npm start` runs against real local data in `./data` on port 3000.
- `npm run check` signs in to a throwaway copy with sample data as every role, in a real Chrome (Playwright), and opens every kind of page on a computer and a phone. Run it after a change, and look at the pages you touched.

## Rules that matter

- A client must only ever see their own shipments, photos and documents. Every client route filters by `req.user.id`; `src/routes/files.js` checks ownership.
- One shipment can carry watches of several clients: `watches.client_id` names another owner, empty means the shipment's own client. `D.clientSees()` in `src/db.js` is the one rule: a client sees a watch only if it is theirs, and anything that belongs to the whole shipment (its documents) only if every watch on it is theirs.
- Everything a client is shown or billed comes from their part of a shipment: `D.clientShipments()` / `D.partOf()` in `src/db.js`. On a shipment shared by several clients each one is billed their own watches' prices, the line for the whole box goes to the client the shipment is opened for, the tracking shows steps and times only, and nobody approves in the portal: the admin records each client's answer.
- A price is a draft until an admin locks the shipment (`shipments.locked`, `F.priceHeld()`): the client does not see it and does not owe it. Unlocked, they see only their own watches and the steps with their times; locked, also the charge, our notes and the papers in `F.CLIENT_DOCS`. Never, in either case: what we pay ("Actual"), the route, a place, a courier, a tracking number or an address. Client pages read shipments through `D.asShown()`, which takes all that out, and `npm run check` looks for it. Sending a price for approval locks; changing whose watches are on a shipment unlocks. A locked or approved price cannot be edited (`F.priceFixed()`).
- A client knows a shipment only by their own number, `D.clientNo()` ("Shipment 1" is their first; table `client_numbers`, never reused). `D.clientShipments()` returns that number as `shipment_no`; a team page puts ours back with `D.realNumbers()`.
- `shipments.markup` (a percentage, empty = prices typed by hand) makes each watch's price its cost plus that part of its value. `D.reprice()` runs after every admin save and only touches unlocked shipments whose price was not approved. Couriers never see what a client pays, also not in tracking notes (`F.courierNote()`).
- Pictures on client pages come from `D.withClientPictures()`: only their own watches, and only once our check is done (`F.seesInspection()`). Lists for the team use `shipPictures()` in `src/routes/admin.js`.
- A WhatsApp message (`tellText()` in `src/routes/admin.js`) is written from the client's own part of a shipment and never carries a price, a cost or a place typed on an update. The board only opens WhatsApp; a person presses send. Couriers do not get it.
- Home (`views/admin/dashboard.ejs`): New shipment first, then the money, then how many shipments stand where, costs beside What to do now, and the rest. It lays itself out by the width of its own column (`.home`, container queries at the end of `public/app.css`). Each total is said once.
- Paid or not: a delivered shipment shows Delivered - Paid, Partially paid or Not paid. Worked out by `D.payStates()` from payments and top-ups, never stored and never a status of its own; print it with `sayPaid`/`chipPaid`. Clients see plain Delivered.
- A discount belongs to one client on one shipment (table `discounts`, `D.setDiscount()`) and is taken off inside `shares()`: `part.gross` is the price before it, `part.cost` and `shipments.cost` are always after it. It works on a locked price too. The client sees the amount with the price, never the reason (`discount_note`).
- A client's terms (what we add to our cost, another rate from a value up, their discount; each % or amount) are `users.t_*` and are copied to `shipment_terms` when a shipment is made (`D.applyTerms()`). Changing them never touches a shipment that exists unless the admin ticks it, and never a final price. Order: `shipments.markup`, then the client's terms, then the default. A typed price switches a client's rate off on that shipment (`D.typePrices()`). A discount given on the shipment replaces the one from the terms. The limit is measured on `value`, exactly on it counts as above.
- One client's money for the team is `D.clientMoney()` (client page and Clients list): every price counts, locked or not. Home, What you made and the client's own account count only what is owed (`F.isBillable()`).
- What we pay for a watch beside what its client pays is `views/partials/bothcosts.ejs`. The broker commission is shown on its own tab of a shipment and on `/admin/commission`, not on a client's page.
- What you made (`/admin/money`) counts only shipments a client owes for (`F.isBillable()`); its figures must equal Home and the Costs page. The two chart colours are `--ch-cost` and `--ch-made`.
- The app can be put on a phone (`public/app.webmanifest`, icons in `public/icons`). How to get it is `views/partials/getapp.ejs`: a panel from the menu, and the open page `/app`, which the code (`src/qr.js`, drawn here) leads to. There is no service worker on purpose: private pages must not be kept on a device.
- On a phone (the last part of `public/app.css`, and the bar in `views/partials/top.ejs`): the bar on top shows the way back, taken from the last link in `.crumbs`, or the logo, and the page's `h1` once it has scrolled away; search opens from a button; the menu comes up from below. A page under another page therefore needs its `.crumbs`. Boxes people type in stay at 16px or more on a phone: below that an iPhone zooms the whole page in.
- Pictures in lists ask for `/files/photo/:id?w=200` or `?w=640`: small copies made by `src/thumbs.js` (sharp) into `DATA_DIR/thumbs`, which can be deleted at any time. Styles and scripts are linked as `/static/x?v=<%= ASSET_V %>`.
- What a shipment cost us is worked out in one place, `D.shipmentCosts(id)` in `src/db.js`. Every page and export uses it; never add costs up again in a view or route. The Costs page reads the same figures by shipment, by client (`/admin/spend?by=client`) and for one client (`?client=ID`, only their part of a shared box). Files on a cost live in `cost_files`, paid marks in `cost_marks`. One euro rate (`fx_eur_to_usd`) serves the whole board.
- The broker commission is what we pay the broker: counted as a cost, for admins only. A watch worth less than `C.BROKER_LINE` (40,000) costs a fixed amount (`shipments.commission_small`, or `watches.commission_fixed` when it differs); from there up it is a percentage of its value, 0.1 to 1 on a slider (`shipments.commission_rate`, empty follows the setting, or `watches.commission_rate`). While no fixed amount was typed, the cheaper watches are counted by the percentage, so an upgrade never moves a cost. It has nothing to do with what a client pays us.
- What we made on a shipment is what the clients pay less what it cost us: `D.shipmentMoney(id, { expenses: true }).profit`. Admins only.
- Client pages are written in English and translated on their way out (`src/i18n.js`, the words in `src/lang.js`, one sentence a line in five languages). After changing or adding a sentence a client reads, in a view, a flash message, an email or `public/ui.js` (inside `T('…')`), change it there too. The team's pages stay English.
- Emails (`src/mail.js`) are off until `SMTP_URL` and `MAIL_FROM` are set and an admin switches them on. They say what `src/tell.js` says: the client's own watches, never a price. Never put those two values in the code.
- An invoice for a client (`src/bills.js`, table `bills`) is a snapshot of their own part of a shipment and never changes; a new one cancels the one before. Not to be confused with `invoices`, which are what others charge us.
- `src/backup.js` makes the nightly copy (`DATA_DIR/backups`, 14 kept) and the download, which leaves out sign-ins and reset links.
- The code on a printed label is `/s/NUMBER`: signed-out people sign in first, and a client gets the same Not found for a number that is not theirs as for one that does not exist. A courier's printed sheet has no price on it.
- The app is called PuroLogic (`APP_NAME` in `src/format.js`). The company name in the settings is only the sender printed on labels.
- `/admin/clients/:id` shows one client only. Pages opened from it carry `?client=ID` and must keep showing only that client's part, also after a save.
- A document marked internal (`docs.internal`) and everything in `cost_files` is for the team: clients never see or download it.
- The people using this are not technical. Plain words, one clear next step per page, optional fields folded away, buttons that look like buttons. When a feature changes, change its steps in `views/help.ejs` and `views/partials/howto.ejs` (the numbered guide, also shown to anyone at `/guide`) too.
- A start of the server must never change a price. Upgrades of old rows run once, keyed on `PRAGMA user_version` in `src/db.js`.
- A client added by name only has status `nologin` and a made-up `@clients.invalid` email. They can never sign in, and that email is never shown.
- Unique numbers (client, watch, shipment) come from `nextNumber()` in `src/db.js` and are never reused or edited.
- Only admins set costs and manage users. Couriers can only view and post tracking updates.
- Schema changes must be additive (`CREATE TABLE IF NOT EXISTS`, new columns with defaults): the live database is upgraded in place on start.

## Live site

- Hosted on Fly.io as `purologic-board`: https://purologic-board.fly.dev. Pushing to `main` publishes it automatically through GitHub Actions, so work on a branch and merge only what is ready.
- It must stay on one machine: the database is a single file on the `data` volume. Never delete or recreate that volume.
- `data/`, `data-demo/` and `test-accounts.txt` are never committed.
