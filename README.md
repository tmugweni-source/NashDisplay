# Lens Ask

Ask Meta's Muse Spark model from Meta Ray-Ban Display. Unofficial personal app, not made by Meta.

## Set up

1. **API key.** Create one at https://dev.meta.ai. Usage is billed to you.
2. **Deploy to Vercel.** On a computer, run `npx vercel --prod` in this folder, or import it from a GitHub repo.
3. **Environment variables** (Vercel project settings), then redeploy:
   - `MODEL_API_KEY`: your Meta key
   - `ACCESS_CODE`: 8+ characters you make up. Longer is safer, since the URL is public.
   - `MODEL` (optional): defaults to `muse-spark-1.3`
4. **Developer Mode.** Meta AI app > Settings > App Info > tap the version number five times > Enable.
5. **Install.** Open `https://YOUR-APP.vercel.app/setup.html` on a phone or computer and scan the code with the glasses.
6. Enter the access code once on the glasses.

Meta requires glasses software v125+, Meta AI app v272+, and (since December 9, 2026) a verified developer account.

## Controls

- Select the box: speak or write a question. It sends when you finish.
- Up / down: page through the answer.
- Read: speak the answer (shown only if the glasses support it).
- New, or the back gesture: start over.

Chats are not saved by this app. It asks Meta not to store them, but Meta's own API terms apply.

## Run locally

`MODEL_API_KEY=... ACCESS_CODE=... npm start`

`public/qrcode.js` is qrcode-generator by Kazuhiko Arase (MIT).
