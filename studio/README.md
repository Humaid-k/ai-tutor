# AI Studio

A local, Higgsfield-style studio for AI video and images. Write a prompt or upload a photo, pick a **camera move**
(Dolly In, Crash Zoom, Orbit, FPV Drone, Bullet Time…) and a **style**, choose a model, and get the result in your
gallery. Generations run on [fal.ai](https://fal.ai), so one API key gives you Kling, Seedance, Hailuo, Veo 3,
FLUX, Imagen and more.

## What it does

| | |
|---|---|
| **Video** | Text → video, image → video (start frame), and **Start + End**: give a first and a last frame and the model animates between them. 20 camera-motion presets, style presets, aspect ratio, duration, negative prompt, seed. |
| **Image** | Text → image (1–4 per run) with style presets, plus **Edit image** (FLUX Kontext: "make it night, add neon signs"). |
| **Prompt AI** | **✨ Improve** rewrites a rough idea ("cat on roof night") into a detailed cinematic prompt. **🖼 Describe image / Prompt from frame** writes a prompt from your uploaded image. **🎲 Surprise me** fills in a ready-made idea with a matching camera move or style. **↶ Undo** brings back your text. Runs on Claude or fal.ai (1 credit per call), or free offline rules. |
| **Upscale** | One click on any result makes a sharper ×2 version (Clarity upscaler for images, video upscaler for videos). |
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

### Prompt AI with Claude (optional)

Create a key at [console.anthropic.com](https://console.anthropic.com/settings/keys) and set `ANTHROPIC_API_KEY=...` in
`studio/.env`. With `PROMPT_AI=auto` the studio then uses Claude for **Improve** and **Describe image**. Without it, it
uses fal.ai's LLM through your `FAL_KEY`, and with neither key it falls back to simple offline rules. Claude calls use
low effort (fast and cheap) and the API's built-in fallback, so if one model declines, another finishes the request.

### Getting a fal.ai key

1. Sign up at [fal.ai](https://fal.ai) and add billing credit.
2. Create a key at **fal.ai/dashboard/keys**.
3. Put it in `studio/.env` as `FAL_KEY=...` and restart `npm start`.

Your real bill is on fal.ai. The credit numbers here are estimates for your local cap. Edit the prices in
`src/models.js` if fal's prices change.

## Put it online (use it from your phone)

`localhost` only works on the computer running the studio. To get a real link, deploy it to Render:

1. Go to [dashboard.render.com](https://dashboard.render.com) → **New** → **Blueprint**, and connect the `ai-tutor` repository.
2. Set **Blueprint Path** to `studio/render.yaml` (this keeps it separate from the tutor app).
3. Fill in when asked:
   - `ADMIN_EMAIL`: **your** email. Only this email can create the first (admin) account, so strangers can't take over your studio.
   - `FAL_KEY`: your fal.ai key (leave empty to start in demo mode).
   - `ANTHROPIC_API_KEY`: optional, for Claude prompt writing.
4. Click **Apply**. After a few minutes Render shows your link, like `https://ai-studio-xxxx.onrender.com`.
5. Open it on your phone, sign up with the email from step 3, and use **Add to Home screen** in your browser to get an app icon.

Cost: the Render file uses the **free** plan, so no card is needed. The catch: a free server sleeps after ~15 minutes
without use, and because free servers have no disk, **everything is erased when it wakes up** (account, credits,
gallery). You sign up again, and should download results you want to keep. The app shows a yellow banner as a reminder.

To keep your data, change `plan: free` to `plan: starter` in `studio/render.yaml`, add a disk
(`disk: {name: studio-data, mountPath: /var/data, sizeGB: 5}`), set `DATA_DIR=/var/data` and remove
`EPHEMERAL_STORAGE` (about $8–9/month on Render).

## Settings (`studio/.env`)

| Variable | Default | Meaning |
|---|---|---|
| `FAL_KEY` | empty | fal.ai API key. Empty = demo mode. |
| `ANTHROPIC_API_KEY` | empty | Claude key for Prompt AI (best quality). Optional. |
| `CLAUDE_MODEL` | `claude-opus-5-5` | Claude model used for Prompt AI. |
| `PROMPT_AI` | `auto` | `auto` (Claude, else fal.ai, else offline), `claude`, `fal` or `off`. The admin can change it on the Admin page. |
| `FAL_LLM_MODEL` | fal's default | Model for fal's `any-llm` endpoint when Prompt AI uses fal.ai. |
| `STUDIO_DEMO` | empty | `1` forces demo mode even with a key. |
| `STARTING_CREDITS` | `2000` | Credits for the first (admin) account. |
| `NEW_USER_CREDITS` | `100` | Credits for later accounts. |
| `ALLOW_SIGNUP` | `false` | Let other people create accounts. |
| `PORT` / `HOST` | `4100` / `127.0.0.1` | `HOST=0.0.0.0` opens it to your home network (e.g. your phone). |
| `DATA_DIR` | `data` | Where the database, uploads and generated files go. |
| `ADMIN_EMAIL` | empty | If set, only this email can create the first (admin) account. Always set it when the studio is online. |
| `TRUST_PROXY` / `SECURE_COOKIES` | `false` | Set both to `true` when hosted behind HTTPS (the Render file does this). |

## Models

| Model | Type | Est. credits |
|---|---|---|
| Kling 2.1 Master | text/image → video, 5 or 10 s | 28 / second |
| Kling 2.1 Pro | image → video and **start + end frame**, 5 or 10 s | 10 / second |
| Seedance 1.0 Pro | text/image → video, 1080p | 13 / second |
| Hailuo 02 Standard | text/image → video, 6 or 10 s | 5 / second |
| Veo 3 Fast | text/image → video with audio, 8 s (start + end frame uses Veo 3.1) | 25 / second |
| FLUX.1 [dev] | text → image | 3 / image |
| FLUX1.1 [pro] Ultra | text → image | 6 / image |
| Imagen 4 | text → image | 5 / image |
| FLUX.1 Kontext [pro] | edit an image | 4 / image |
| Clarity upscaler | image ×2 | 5 / image |
| Video upscaler | video ×2 | 3 / second (min 10) |
| Prompt AI | Claude or fal.ai LLM | 1 per call |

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
