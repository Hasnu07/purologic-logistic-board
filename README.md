# PuroLogic · Logistic Board

Watch shipment portal. Admins run the board; clients sign in and follow their own watches.

## Run it

```
npm install
npm start          # http://localhost:3000 — your real board
npm run demo       # http://localhost:3100 — sample data, kept separately in ./data-demo
```

The first time you open the real board it asks you to create the owner admin account.
Demo sign-ins are listed at the top of `scripts/seed.js`.

Needs Node.js 22.13 or newer. No separate database to install.

## How it works

| Role    | Can do |
|---------|--------|
| Admin   | Everything: shipments, costs, users, wallet top-ups, settings |
| Staff   | Create and edit shipments, post tracking updates, add photos and documents, print |
| Courier | View the board and post tracking updates |
| Client  | See only their own watches: tracking, watch info, costs, wallet, documents |

- **Adding a client:** Clients → Add client needs only a name. The client gets a unique number (`CL-0001`) and can be
  put on watches straight away; the name can be changed any time. They have no sign-in until you type their email on
  their page, which shows you a temporary password once. (Users → Add a user makes a client with a sign-in in one step.)
- **Several clients on one shipment:** a watch can belong to another client than the shipment's. Each client sees only
  their own watches. On the Costs tab, open a shipment to see its stock by client and to move watches between clients.
- **One client at a time:** Clients → press a name. You see only that client's shipments, watches, files and money.
- **Home:** What to do now (most urgent first, one button each), where the watches are and what they are worth, the money, the open shipments, and who is waiting.
- **Client Home:** large pictures of their watches, one sentence that says where they are, and the route as a line.
- **Tell a client on WhatsApp:** on a shipment or a client's page. The message is written for you; WhatsApp opens and you press send. Type their number with the country code on their page and it opens their chat.
- **Add an invoice:** a button on Home and on Costs. Press the shipment, then take a picture of the paper or choose the PDF.
- **What you made:** each month, your best clients, and what each route costs for one watch. Admins only.
- **On a phone:** My account shows how to put the board on the home screen, where it opens like an app.
- **Costs:** what every shipment cost you. Press a shipment to see each cost, attach its invoice, mark it as paid or add
  another. Search by client name or by any number (shipment, stock, watch, serial, invoice). Admins only.
- **Client payments:** what each client owes and has paid, and which shipments have no price yet.
- **Files:** drop a PDF or picture on any attach box, or press it. A file can be marked for the team only.
- **How to use it:** numbered steps with small examples for each role, then short answers, in the menu. `/app` puts the board on a phone: a code to scan and the steps, also from **Get the phone app** in the menu. `/guide` is the client version: anyone with the link can read it, so keep it free of anything private.
- **New shipment:** three short steps; everything else is optional and folded away. It issues a unique watch number (`WT-00001`) and shipment number (`SH-0001`). Numbers are never reused.
- **Tracking:** each update posted on a shipment or in Post an update is visible to the client immediately, with the time spent at every stage.
- **What a client pays:** set by an admin on the shipment, under Price and costs. Prices marked "Paid from: Wallet" are deducted from the client's wallet.
- **Collection requests:** a client can ask for a collection from My shipments; it appears on the admin overview, where you turn it into a shipment.
- **Post an update:** a phone-sized page for couriers and staff to find a watch by number and post its next status.
- **Reports:** time at each stage, by courier, and shipments per day. The shipments list exports to CSV.
- **Print:** one A4 page per shipment — address label on top, watch sheet below.
- **Multi login:** an account can be signed in on several devices; admins can end any session in Users.

## Your data

Everything lives in the `data` folder: `purologic.db` (the database) and `uploads` (photos and documents).
**Back up that folder regularly** — copy it somewhere safe while the app is stopped.

## Live site

Hosted on Fly.io as app `purologic-board` (Frankfurt): https://purologic-board.fly.dev
The code lives in a GitHub repository. Every change pushed to the `main` branch is published to the live site
automatically (see `.github/workflows/deploy.yml`); data on the server is kept. To publish by hand: `fly deploy --ha=false`.
Settings are in `fly.toml`. It must stay on a single machine, because the database is one file on the `data` volume.

## Putting it online elsewhere

Clients can only reach the board once it runs on a server with a public address.
Run it behind HTTPS (a reverse proxy such as Caddy or nginx, or a host that provides HTTPS) and set:

- `PORT` — port to listen on
- `DATA_DIR` — where to keep the database and uploads (must be on a persistent disk)
- `TRUST_PROXY=1` — when behind an HTTPS proxy, so sign-in cookies are marked secure
