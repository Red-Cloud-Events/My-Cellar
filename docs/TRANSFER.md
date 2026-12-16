# Moving My Cellar to your own Netlify account

Takes about 10 minutes. None of your wine data is in the old Netlify project, so nothing is lost.

## 1. Create the project
1. Sign in to **your** Netlify account at app.netlify.com.
2. Click **Add new project → Import an existing project → GitHub**.
3. Allow Netlify to see GitHub and pick **Red-Cloud-Events/My-Cellar**.
   (If you can't see it, the Netlify app needs access to the Red-Cloud-Events GitHub organization.)
4. **Branch to deploy:** `main` (or `claude/magical-maxwell-wbpvyl` if it hasn't been merged yet).
5. Leave the build settings as they are (they come from `netlify.toml`: `npm run build`, publish `dist`). Click **Deploy**.
6. Optional: **Project configuration → Change project name** to give it a nicer web address, e.g. `my-cellar-yourname`.

## 2. Switch on sign-in
1. In the project, open **Identity** and click **Enable Identity**.
2. **Registration → Invite only** (so nobody else can sign up).
3. **Identity → Invite users** and enter your email.
4. Open the invite email, click the link and choose a password.

## 3. Bring your wines over
1. Open the site and sign in.
2. Tap the **account icon** (top right on Drink next) → **Import from the old app**.
3. Pick `wine-cellar-handover.zip`.
4. Check: 2 in stock, 28 bottles drunk, 14 scores, label photos on 6 wines.

## 4. Put it on your phone
- iPhone: open the site in Safari → Share → **Add to Home Screen**.
- Android: Chrome menu → **Install app**.

## 5. Tidy up the old one
In the other Netlify account, delete the project **my-cellar-wine**
(Project configuration → General → Delete project). It holds none of your data.

## Sign-in is switched off for now

`netlify.toml` has `MC_NOLOGIN = "1"`, so the site opens straight into the app and keeps everything in that browser only (no cloud sync). To switch sign-in and syncing back on, delete the `[build.environment]` lines from `netlify.toml` and redeploy. Before you do, use **Account → Download a backup** so you can restore your cellar after signing in.
