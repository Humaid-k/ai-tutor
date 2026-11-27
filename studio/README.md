# AI Studio

A local, Higgsfield-style studio for AI video and images. Write a prompt or upload a photo, pick a **camera move**
(Dolly In, Crash Zoom, Orbit, FPV Drone, Bullet Time…) and a **style**, choose a model, and get the result in your
gallery. Generations run on [fal.ai](https://fal.ai), so one API key gives you Kling, Seedance, Hailuo, Veo 3,
FLUX, Imagen and more.

## What it does

| | |
|---|---|
| **Video** | Text → video and image → video (start frame). 20 camera-motion presets, style presets, aspect ratio, duration, negative prompt, seed. |
| **Image** | Text → image (1–4 per run) with style presets, plus **Edit image** (FLUX Kontext: "make it night, add neon signs"). |
| **Chain them** | Every image in the gallery has **Animate** (sends it to image → video) and **Edit** buttons, like Higgsfield's workflow. |
| **Gallery** | All results saved on your computer, with filters (videos / images / favorites), prompt search, download, reuse settings, delete. |
| **Accounts + credits** | Sign-in, credit balance and a ledger. Credits are a **spending cap**: each run is charged up front (1 credit ≈ $0.01) and refunded automatically if it fails. The first account is admin and can top up any account. |
| **Demo mode** | With no `FAL_KEY`, everything works with placeholder results and costs nothing, so you can try it first. |

## Run it

Needs **Node.js 22.5 or newer** (it uses Node's built-in SQLite, so no database to install).

```bash
cd studio
npm install
cp .env.example .env      # then put your fal.ai key in FAL_KEY (or leave empty for demo mode)
npm start
```

Open **http://localhost:4100**, create your account (the first account becomes the admin with 2,000 credits ≈ $20),
and start generating.

### Getting a fal.ai key

1. Sign up at [fal.ai](https://fal.ai) and add billing credit.
2. Create a key at **fal.ai/dashboard/keys**.
3. Put it in `studio/.env` as `FAL_KEY=...` and restart `npm start`.

Your real bill is on fal.ai. The credit numbers here are estimates for your local cap. Edit the prices in
`src/models.js` if fal's prices change.

## Settings (`studio/.env`)

| Variable | Default | Meaning |
|---|---|---|
| `FAL_KEY` | empty | fal.ai API key. Empty = demo mode. |
| `STUDIO_DEMO` | empty | `1` forces demo mode even with a key. |
| `STARTING_CREDITS` | `2000` | Credits for the first (admin) account. |
| `NEW_USER_CREDITS` | `100` | Credits for later accounts. |
| `ALLOW_SIGNUP` | `false` | Let other people create accounts. |
| `PORT` / `HOST` | `4100` / `127.0.0.1` | `HOST=0.0.0.0` opens it to your home network (e.g. your phone). |
| `DATA_DIR` | `data` | Where the database, uploads and generated files go. |

## Models

| Model | Type | Est. credits |
|---|---|---|
| Kling 2.1 Master | text/image → video, 5 or 10 s | 28 / second |
| Seedance 1.0 Pro | text/image → video, 1080p | 13 / second |
| Hailuo 02 Standard | text/image → video, 6 or 10 s | 5 / second |
| Veo 3 Fast | text/image → video with audio, 8 s | 25 / second |
| FLUX.1 [dev] | text → image | 3 / image |
| FLUX1.1 [pro] Ultra | text → image | 6 / image |
| Imagen 4 | text → image | 5 / image |
| FLUX.1 Kontext [pro] | edit an image | 4 / image |

**Adding a model:** copy an entry in `src/models.js`, set its fal endpoint id (from the model's page on fal.ai), and
map the form fields to its inputs in `input()`. Camera moves and styles are also defined there, as plain prompt text.

## How it works

```
browser ──JSON──▶ Express API ──▶ fal.ai queue (submit)        studio/data/
                     │                                          ├─ studio.db   (users, credits, jobs)
                     └─ worker, every 3 s: poll status ─▶ download result ─▶ media/
                                                                 └─ uploads/   (your input images)
```

- Jobs are stored in SQLite, so you can close the browser or restart the server while a video renders. Polling resumes.
- Results are downloaded right away, because fal's links expire.
- Your API key stays on the server. It is only ever sent to `queue.fal.run`.

## Tests

```bash
npm test
```

Covers accounts, credits and refunds, the demo flow, and the full fal.ai submit → poll → download flow against a mocked API.
