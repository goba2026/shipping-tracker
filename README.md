# Parcel Tracker

A free, ad-free, personal list of your packages that works like an app on your phone.

Paste a tracking number from an email or text, optionally give it a nickname
("Headphones"), and the app works out which carrier it belongs to (UPS, FedEx,
USPS, DHL, Amazon, OnTrac, Evri, Royal Mail, Canada Post and others). Each
package has a button that opens the carrier's own official tracking page.

> **Where things stand:** this first version is the list only. It does **not**
> show live delivery status yet. See the Roadmap below.

## Privacy

- Saving your list and detecting the carrier happen **only on your device**
  (your list is kept in your browser's local storage).
- The app itself sends nothing anywhere: no account, no server, no analytics,
  no ads, no trackers, and no outside fonts or scripts.
- **Tapping "Open official tracking page" sends that tracking number to the
  carrier's website.** For carriers we can't link to directly, the link reads
  "Search Google (shares this number with Google)" and sends the number to Google.
  Nothing is sent unless you tap one of these links.
- If your browser can't save (for example some private modes), the app shows a
  warning that your list will be lost when you close the page.
- To remove your saved list, clear this site's data in your browser (or
  uninstall the app from your home screen). That deletes the list for good.

## Install it on your phone

The app has to be hosted somewhere first (for example on Cloudflare Pages, which
is free; see "Putting it online" below). Then open its web address on your phone:

- **iPhone (Safari):** tap the Share button, then **Add to Home Screen**. Leave
  the **Open as Web App** toggle in that sheet switched on, so it opens full-screen
  like an app. (Your list is kept separately for the Home Screen app and for Safari.)
- **Android (Chrome):** tap the ⋮ menu, then **Install app** (or **Add to Home screen**).

After the first visit it also opens without an internet connection.

## Run it on a computer

You need [Node.js](https://nodejs.org) version 22 or newer. Then, in a terminal
inside this folder:

```
npm install        # one time: downloads the tools
npm run dev        # starts the app at the address it prints (usually http://localhost:5173)
```

To try the offline behaviour on your own computer, the offline files only exist
in the finished app, not in `npm run dev`:

```
npm run build      # creates the finished app in the dist folder
npm run preview    # serves it; open the address it prints, then go offline
```

Other useful commands:

| Command             | What it does                                           |
| ------------------- | ------------------------------------------------------ |
| `npm test`          | runs the automated tests                               |
| `npm run typecheck` | checks the code for mistakes                           |
| `npm run build`     | creates the finished app in the `dist` folder          |
| `npm run preview`   | serves the finished `dist` folder so you can try it    |
| `npm run icons`     | re-creates the app icons in `public/` (rarely needed)  |

## Putting it online (Cloudflare Pages)

Connect this repository to Cloudflare Pages with build command `npm run build`
and output folder `dist`. The app uses relative links, so it also works if it
is placed in a sub-folder of a website.

## Roadmap

Later versions (not built yet):

1. **Live status from free sources**, through a small Cloudflare Worker: the
   official DHL API and the Ship24 free tier.
2. **Status read from shipping emails**, by a Google Apps Script that posts
   what it finds to the Worker.
3. **"Action required" flags**, e.g. duties to pay, signature needed, or a
   package waiting for pickup.

The saved data already has room for all of this, so your list will carry over.

## For developers

Vite + TypeScript (strict), no UI framework, Vitest. Carrier detection lives in
`src/carriers/` (pure functions), data and storage in `src/model/`, the screen
in `src/ui/`. Tests use only made-up tracking numbers.
