# My Cellar

A wine cellar app: what to drink next, what's in stock, and everything you've tasted with your scores. Works on the web and installs on a phone like an app.

## How it works
- **Website:** plain HTML/CSS/JS in `public/` and `src/`, bundled by `build.mjs` into `dist/`.
- **Sign-in:** Netlify Identity.
- **Your data:** stored privately per user in Netlify Blobs by two functions:
  - `netlify/functions/cellar.mts`: your cellar (one JSON document)
  - `netlify/functions/labels.mts`: label photos
- No personal wine data is kept in this repository. Bring it in with **Account → Import from the old app**.

## Setup on Netlify (once)
1. Connect this repo to a Netlify project (build command `npm run build`, publish folder `dist`; both are set in `netlify.toml`).
2. In the project, open **Identity** and click **Enable Identity**.
3. Under Identity → Registration, choose **Invite only** and invite yourself (or keep Open, sign up, then switch to Invite only).
4. Open the site, sign in, tap the account icon → **Import from the old app**, and pick the handover zip.

## Develop
```
npm install
npm run build
```
