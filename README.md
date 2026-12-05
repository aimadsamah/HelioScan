# HelioScan — PV thermal image analysis (Next.js + Gemini)

Upload one thermal image of a PV panel, get a structured Gemini analysis, then chat about it. No database, no storage, no auth.

## Setup
```bash
npm install
cp .env.example .env.local   # set GEMINI_API_KEY (get one at https://aistudio.google.com/apikey) and GEMINI_MODEL
npm run dev                  # http://localhost:3000
```
## Scripts
`npm test` (Vitest: schema/validation), `npm run typecheck`, `npm run build`, `npm start`.

## Deploy (Vercel)
Import the repo, add `GEMINI_API_KEY`, `GEMINI_MODEL` and (recommended for public deployments) `ACCESS_CODE` as environment variables.

## Security
- The key stays server-side; routes never return it.
- `ACCESS_CODE` (optional) gates `/api/analyze` and `/api/chat` via an `x-access-code` header. Without it, anyone with the URL can spend your Gemini quota.
- Per-IP throttle (30 requests / 10 min) is in-memory, so on serverless it is best-effort only. Use Vercel deployment protection or a real rate limiter for strong abuse protection.
- Request limits: 4 MB image, PNG/JPEG/WEBP, magic-byte check, Zod validation on every request and on Gemini's output.
