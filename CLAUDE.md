# CLAUDE.md — Elastic Guitar

Context for future Claude Code sessions. The full original brief is in
`docs/kickoff-prompt.md`; this file is the condensed, authoritative summary.

## What it is

Single-page web app (USF graduate cloud course final project) that turns a
webcam into an air guitar:

- Mirrored webcam view with hand landmarks drawn on a canvas.
- **Pinch** (thumb + index) to create a string: pinch start = endpoint A, drag
  shows a dashed preview, release = endpoint B.
- Each string gets a natural note (A2…G4) from its **length** (shorter = higher),
  labelled at its midpoint.
- **Strum**: index fingertip crossing a string plucks it (Tone.js). Faster swipe =
  louder; the string vibrates and settles.
- **Voice commands** via Amazon Transcribe streaming: clear, undo, save layout,
  load layout, mute/unmute. Every command also has a button.
- Logged-in users (Cognito: email/password + Google) save/load layouts and keep
  play-session history in PostgreSQL.

## Hard constraints — never violate

- **No PaaS/turnkey platforms**: no Amplify (hosting _or_ JS libs), Firebase,
  Vercel, Netlify, etc. GitHub Actions is CI only.
- Frontend = static files in **S3 static website hosting**, behind **Cloudflare**
  (DNS, CDN, HTTPS-only, WAF, DDoS, **Turnstile**).
- Auth = **Cognito** user pool, email/password + Google (OIDC), hosted login,
  auth-code + PKCE via `oidc-client-ts` (or hand-written redirects).
- API = **API Gateway REST API** (not HTTP API, not GraphQL) + **Lambda**, Cognito
  authorizer on every route.
- DB = **RDS PostgreSQL** via **RDS Proxy**, creds in **Secrets Manager**. No DynamoDB.
- ML = **Amazon Transcribe** streaming (required AWS ML integration).
- Hand tracking = **MediaPipe Hand Landmarker** in the browser; the `.task` model
  and WASM are **self-hosted** in our static assets, never loaded from a CDN.
- **No IaC.** AWS is set up by hand in the console (shown in the demo); we write
  the runbook `docs/aws-setup.md` instead.
- **Never commit secrets.** `.env.local` is git-ignored; `.env.example` is committed.
- Ask before major architecture changes or adding any paid AWS service not listed.

## Repo layout

npm workspaces monorepo:

- `frontend/` — Vite + React + TypeScript (strict). `src/engine/` is
  framework-free; `src/ui/` is React.
- `backend/` — Node 20 + TypeScript Lambdas, bundled by esbuild (one zip per function).
- `db/` — plain SQL migrations (`migrations/NNN_*.sql`) + `seed.sql`.
- `docs/` — `architecture.md`, `aws-setup.md`, `decisions.md`, `kickoff-prompt.md`.
- `docker-compose.yml` — local Postgres 16.

## Commands (run from repo root)

| Command                           | What                                                       |
| --------------------------------- | ---------------------------------------------------------- |
| `npm install`                     | Install all workspaces                                     |
| `npm run dev`                     | Frontend dev server (same as `npm run dev` in `frontend/`) |
| `npm run lint`                    | ESLint over all workspaces                                 |
| `npm run format` / `format:check` | Prettier write / check                                     |
| `npm run typecheck`               | `tsc --noEmit` in every workspace                          |
| `npm test`                        | Vitest in every workspace                                  |
| `npm run check`                   | lint + typecheck + test (what CI runs)                     |

## Engine modules (frontend/src/engine)

- `Engine.ts`: owns the rAF loop and the start/dispose lifecycle and reports status via callbacks.
- `camera.ts`: getUserMedia into a hidden `<video>`, typed `CameraError` kinds.
- `handTracker.ts`: MediaPipe wrapper (GPU then CPU fallback; skips unchanged video frames).
- `hands.ts`: raw landmarks to canvas-space `TrackedHand`, per-hand One Euro filters.
- `geometry.ts`: `Point`, `dist`, cover-fit rect, mirrored landmark mapping.
- `smoothing.ts`: One Euro filter. `fps.ts`: FPS meter. `renderer.ts`: all canvas drawing.
- `audio.ts`: Tone.js (M1: audio unlock only). `tuning.ts`: every tunable number.
- MediaPipe assets: `frontend/scripts/fetch-assets.mjs` (postinstall) fills the
  git-ignored `public/wasm/` and `public/models/`. CI sets `SKIP_MODEL_DOWNLOAD=1`.

## Architecture rules

- The 60 fps loop (camera → detection → gestures → canvas → audio) is **plain
  TypeScript outside React state**, owned by `engine/Engine.ts`. React only
  mounts/unmounts the engine and renders surrounding UI (toolbar, panels, login).
  Engine → UI communication goes through callbacks/events, never per-frame setState.
- **All tunable numbers live in `frontend/src/engine/tuning.ts`.**
- Geometry is done in **canvas pixel space** after mirroring x (`x = 1 - x`).
  Persisted string endpoints are **normalized 0..1**.
- Audio context starts only after the user clicks Start.
- Data Lambdas run in the VPC (RDS Proxy); the voice presign Lambda runs outside it.
- Local dev auth bypass (`DEV_AUTH_BYPASS`) is off by default and must be
  impossible to enable inside Lambda.
- API errors use `{ error: { code, message } }`; CORS restricted to the frontend origin.

## Key algorithm numbers (see brief §5 for detail)

- Landmarks: wrist 0, thumb tip 4, index tip 8, middle knuckle 9.
- One Euro filter: `minCutoff ≈ 1.0`, `beta ≈ 0.02`.
- Pinch ratio = dist(thumb, index) / dist(wrist, middleKnuckle); start `< 0.25`
  for 2 frames, end `> 0.35` for 2 frames.
- String min length ≈ 8% of canvas diagonal, max (for note mapping) ≈ 70%, cap 12 strings.
- Note index = `round((1 - t) * (notes.length - 1))`.
- Strum cooldown ≈ 120 ms per string; velocity → volume 0.2–1.0.
- Vibration: `amp = k * velocity`, quadratic curve offset `amp * sin(ωt)`, `amp *= 0.9`/frame.

## Conventions

- TypeScript strict everywhere; ESLint (flat config) + Prettier (single quotes,
  semicolons, 100 cols).
- Prefer simple, readable code — the author must explain it live in a demo.
  Comment the non-obvious math (pinch ratio, segment intersection, One Euro, note mapping).
- Unit tests (Vitest) for pure logic: notes, strum, gestures, smoothing, voice
  command parser, backend validation.
- Add one line to `docs/decisions.md` for every significant design choice.
- Check official docs for browser/AWS SDK details rather than guessing.

## Workflow

Build milestone by milestone (brief §9) and stop after each for manual testing.
At the end of every milestone: run `npm run check`, update README/CLAUDE.md,
make small well-described commits, and give a manual test checklist.

## Progress

- [x] M0 Scaffold
- [x] M1 Camera + hand tracking
- [ ] M2 Pinch to create strings
- [ ] M3 Strum and sound (minimum working app)
- [ ] M4 Polish and UX
- [ ] M5 Backend (local)
- [ ] M6 AWS integration + runbook
- [ ] M7 Voice commands (Transcribe)
- [ ] M8 Observability and resilience
- [ ] M9 Presentation support
