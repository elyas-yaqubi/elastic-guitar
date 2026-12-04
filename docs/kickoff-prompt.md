# Elastic Guitar — Claude Code kickoff prompt

You are helping me build **Elastic Guitar**, my final project for a USF graduate cloud course. The GitHub repo is empty. Set up the project and build it milestone by milestone, in the order below. **The first priority is a working app running locally. AWS wiring comes after that.**

Before writing code, read this whole prompt. Then create `CLAUDE.md` at the repo root that summarizes the project, its constraints, and its conventions, so future sessions keep the same context. Finally, show me your plan for Milestone 0 and start.

---

## 1. What the app does

Elastic Guitar is a single-page web app that turns a webcam into an air guitar.

- The app shows a **mirrored webcam view** with the user's detected hand landmarks drawn on top.
- **Pinch to create a string:** pinching thumb and index finger sets endpoint A, dragging while pinched shows a live preview string, and releasing sets endpoint B and places the string.
- **Each string has a note (A–G)** chosen from its length: shorter strings are higher, like real string physics. The note name is drawn as a label at the string's midpoint.
- **Strum to play:** moving an index fingertip through a string plays its note with a plucked-string sound. A faster swipe plays louder, and the string visibly vibrates and settles.
- **Voice commands** (Amazon Transcribe) for hands-free control: "clear," "undo," "save layout," "load layout," "mute." Every command also has a button.
- **Logged-in users** (Cognito: email/password + Google) can save and load string layouts and keep a history of play sessions (note events with timestamps), stored in PostgreSQL.

---

## 2. Hard constraints (from the assignment — do not violate)

- **No PaaS or turnkey deployment platforms:** no AWS Amplify (neither Amplify hosting nor the Amplify JS libraries), Firebase, Vercel, Netlify, or similar scaffolds.
- **Frontend:** static files hosted in an **S3 bucket** with static website hosting.
- **Edge:** **Cloudflare** in front for DNS on a custom domain, CDN caching, HTTPS-only, WAF and DDoS protection, and **Turnstile** bot checks.
- **Auth:** **Amazon Cognito** user pool with email/password **and Google** as an OIDC provider. Use the hosted login page with the authorization-code flow and PKCE, through `oidc-client-ts` or hand-written redirects.
- **API:** **API Gateway REST API** (not HTTP API, not GraphQL) + **AWS Lambda**, with a Cognito authorizer.
- **Database:** **Amazon RDS PostgreSQL** (relational only, no DynamoDB), accessed through **RDS Proxy**. Credentials go in **Secrets Manager**.
- **ML API:** **Amazon Transcribe** (streaming speech-to-text) is the required AWS ML integration.
- **Hand tracking:** **MediaPipe Hand Landmarker** (`@mediapipe/tasks-vision`) runs in the browser. Self-host the `.task` model file and WASM files in the app's own static assets, not a CDN.
- **No Infrastructure-as-Code is required.** I set up AWS by hand in the console, because the console screens get shown in the demo. Instead of IaC, write a step-by-step runbook in `docs/aws-setup.md` (see Milestone 6).
- **Never commit secrets.** Use `.env.local` (git-ignored) plus a committed `.env.example`.

---

## 3. Tech stack

**Frontend (`/frontend`)**
- **Tooling:** Vite + React + **TypeScript** (strict mode).
- **Hand tracking:** `@mediapipe/tasks-vision`. Use `HandLandmarker` with `runningMode: "VIDEO"`, `numHands: 2`, and `delegate: "GPU"`, falling back to CPU.
- **Drawing:** HTML Canvas 2D for the strings, labels, landmarks and vibration animation.
- **Audio:** **Tone.js** (`PluckSynth`, or a small pool of them so notes can overlap). Start the audio context only after a user click ("Start" button), because browsers block audio until the user interacts.
- **Auth:** `oidc-client-ts` against the Cognito hosted login page.
- **Voice:** Amazon Transcribe streaming over a WebSocket. The browser opens a **presigned URL** from my Lambda and encodes audio with `@smithy/eventstream-codec`. Capture microphone audio as 16 kHz mono PCM through an `AudioWorklet`. AWS's sample app *amazon-transcribe-websocket-static* shows the same pattern.
- **Testing:** Vitest for the pure logic modules.
- **Important:** the 60 fps loop (camera → detection → gestures → canvas → audio) must be **plain TypeScript outside React state.** React only renders the surrounding UI (menus, panels, login). Keep the loop in a class or module that React mounts and unmounts.

**Backend (`/backend`)**
- **Runtime:** Node.js 20 + TypeScript Lambdas, bundled with esbuild into one zip per function.
- **Database:** `pg` (node-postgres), reading credentials from Secrets Manager, cached across warm invocations.
- **Validation:** `zod` for request bodies.
- **Transcribe signing:** `@smithy/signature-v4` + `@aws-crypto/sha256-js` to presign the WebSocket URL.
- **Turnstile:** token check against Cloudflare's `siteverify` endpoint.

**Database (`/db`)**
- Plain SQL migration files (`/db/migrations/001_init.sql`, …) and a seed script.
- Local development uses **Docker Compose with Postgres 16**.

---

## 4. Repo layout to create

```
/
├── CLAUDE.md
├── README.md                  # what it is, how to run locally, architecture summary
├── .gitignore  .editorconfig  .nvmrc
├── docker-compose.yml         # local Postgres
├── frontend/
│   ├── index.html
│   ├── public/models/hand_landmarker.task   # self-hosted model (fetch script, see below)
│   ├── public/wasm/                         # MediaPipe wasm files copied from node_modules
│   ├── scripts/fetch-assets.mjs             # downloads model + copies wasm on postinstall
│   └── src/
│       ├── main.tsx  App.tsx
│       ├── engine/            # framework-free core
│       │   ├── Engine.ts          # owns the rAF loop, wires everything
│       │   ├── camera.ts          # getUserMedia, mirroring, resolution
│       │   ├── handTracker.ts     # MediaPipe wrapper → normalized landmarks
│       │   ├── smoothing.ts       # One Euro filter
│       │   ├── gestures.ts        # pinch detection (hysteresis), fingertip velocity
│       │   ├── strings.ts         # string model, create/delete/undo, note assignment
│       │   ├── strum.ts           # segment-crossing detection + per-string cooldown
│       │   ├── notes.ts           # length → note mapping, note → frequency
│       │   ├── audio.ts           # Tone.js synth pool, velocity → volume
│       │   └── renderer.ts        # canvas drawing (video, landmarks, strings, labels, vibration)
│       ├── voice/             # mic capture, Transcribe websocket, command parser
│       ├── auth/              # oidc-client-ts setup, token handling
│       ├── api/               # typed REST client
│       ├── ui/                # React components (toolbar, layouts panel, history, status)
│       └── config.ts          # reads VITE_* env vars
├── backend/
│   ├── src/
│   │   ├── shared/            # db pool, secrets, auth claims, errors, logger, turnstile
│   │   ├── layouts/handler.ts
│   │   ├── sessions/handler.ts
│   │   ├── voice/session.ts   # presigns Transcribe URL
│   │   └── voice/commands.ts  # logs recognized commands
│   ├── scripts/build.mjs      # esbuild → dist/<fn>.zip
│   └── test/
├── db/
│   ├── migrations/001_init.sql
│   └── seed.sql
└── docs/
    ├── architecture.md        # diagram (Mermaid) + request flows
    ├── aws-setup.md           # console runbook, written in Milestone 6
    └── decisions.md           # short log of design decisions and why
```

---

## 5. Core algorithms (implement exactly, keep the numbers in one `tuning.ts` config)

**Coordinates.** MediaPipe returns landmarks normalized to 0..1. Mirror x (`x = 1 - x`) to match the mirrored video. Do all geometry in **canvas pixel space**, and handle resizing.

**Landmark points used:** wrist 0, thumb tip 4, index tip 8, middle knuckle 9.

**Smoothing.** Run a One Euro filter on each landmark used (thumb tip, index tip, wrist, middle knuckle), per hand. Start with `minCutoff ≈ 1.0` and `beta ≈ 0.02`, then tune.

**Pinch detection** (per hand):
- `handSize = dist(wrist, middleKnuckle)` and `pinchRatio = dist(thumbTip, indexTip) / handSize`.
- Hysteresis: the pinch **starts** when `pinchRatio < 0.25` for 2 consecutive frames and **ends** when `pinchRatio > 0.35` for 2 consecutive frames.
- The pinch point is the midpoint of the thumb tip and index tip.

**String creation:**
- Pinch start → endpoint A. While pinched, show a dashed preview string from A to the current pinch point, with its live note label.
- Pinch release → endpoint B. Discard the string if it is shorter than `minLength`, about 8% of the canvas diagonal.
- Cap the number of strings at about 12.

**Note assignment:**
- Use the natural notes over two octaves: `A2 B2 C3 D3 E3 F3 G3 A3 B3 C4 D4 E4 F4 G4`.
- Normalize length: `t = clamp((len - minLen) / (maxLen - minLen), 0, 1)`, where `maxLen` is about 70% of the canvas diagonal.
- Pick `index = round((1 - t) * (notes.length - 1))`, so the longest string gets the lowest note.
- The label shows the letter (e.g. "E"). Show the octave (e.g. "E3") in smaller text.

**Strumming:**
- Each frame, for each hand that is **not pinching**, take the index-tip segment from its previous position to its current one.
- For each string, test whether the two segments intersect (cross-product orientation test, with collinear edge cases handled).
- On a crossing, if the string's cooldown has passed (about 120 ms), play the note.
- `velocity = segment length / Δt`, mapped to 0.2–1.0 volume.
- Ignore huge jumps (tracking glitches). If a hand disappears for a frame, reset its previous position.

**Vibration:**
- On a pluck, set `amplitude = k * velocity`.
- Draw the string as a quadratic curve whose control point is offset perpendicular to the string by `amplitude * sin(ωt)`.
- Decay with `amplitude *= 0.9` per frame.

**Undo and delete:** undo removes the most recent string. Clear removes all strings. Both are available as buttons and voice commands.

**Performance:**
- Call `detectForVideo` only when `video.currentTime` has changed.
- Show an FPS counter in debug mode (`?debug=1`, which also draws all 21 landmarks and the pinch ratios).
- If FPS drops below about 24, try a lower camera resolution first (640×480). Move detection to a Web Worker only if that's not enough.

**Write unit tests** for `notes.ts`, `strum.ts` (segment intersection, cooldown), `gestures.ts` (hysteresis) and `smoothing.ts`.

---

## 6. Data model (`db/migrations/001_init.sql`)

```sql
users          (id uuid pk default gen_random_uuid(), cognito_sub text unique not null, email text, created_at timestamptz default now())
layouts        (id uuid pk, user_id uuid fk → users, name text not null, strings jsonb not null, created_at timestamptz, updated_at timestamptz)
sessions       (id uuid pk, user_id uuid fk, layout_id uuid fk null, note_events jsonb not null, started_at timestamptz, ended_at timestamptz)
voice_commands (id uuid pk, user_id uuid fk, transcript text, command text, confidence real, created_at timestamptz)
```

Store string endpoints **normalized (0..1)** so layouts work at any screen size. `strings` holds `[{ax, ay, bx, by, note}]`.

Index `user_id` on every child table. Upsert the user row from the token's `sub` claim on the first authenticated request.

---

## 7. REST API (API Gateway REST + Cognito authorizer on every route)

| Method | Path | Notes |
|---|---|---|
| GET | `/layouts` | List the user's layouts |
| POST | `/layouts` | Create; body checked with zod |
| DELETE | `/layouts/{id}` | Only the owner can delete |
| GET | `/sessions` | Most recent first, paginated |
| POST | `/sessions` | Save a session's note events |
| POST | `/voice/session` | Return a presigned Transcribe streaming URL (lifetime 300 s, `en-US`, 16 kHz PCM); requires a Turnstile token |
| POST | `/voice/commands` | Log a recognized command |

**Response conventions:** JSON, consistent `{error: {code, message}}` errors, and CORS limited to the configured frontend origin.

**Logging and tracing:** each Lambda logs structured JSON with a request ID, and X-Ray tracing is turned on.

The **voice Lambda runs outside the VPC**: it only signs a URL and needs no database. The **data Lambdas run inside the VPC** and reach RDS through RDS Proxy.

---

## 8. Voice commands

1. The user clicks the mic button. The frontend gets a Turnstile token, calls `POST /voice/session`, and receives a presigned `wss://` URL.
2. The frontend captures microphone audio, converts it to 16 kHz mono 16-bit PCM in an AudioWorklet, wraps the chunks in AWS event-stream frames, and sends them.
3. The frontend parses `TranscriptEvent`s. On **final** results only, it matches against these commands:
   - "clear" → clear all strings
   - "undo" → remove the last string
   - "save layout" or "save" → save the current layout
   - "load layout" or "load" → open the layouts panel
   - "mute" / "unmute" → toggle sound

   Match loosely: lowercase, strip punctuation, check for the keyword.
4. Show a toast with the recognized command, then log it through `POST /voice/commands`.
5. Make it robust: auto-reconnect once when the URL expires, stop the stream when the tab is hidden, and show clear error states.

---

## 9. Milestones (do them in order; stop at the end of each for me to test)

At the end of every milestone, do these four things:
- Run lint, typecheck and tests.
- Update `README.md` and `CLAUDE.md` if anything changed.
- Make **small, well-described commits**.
- Give me a short checklist of what to test by hand.

**Milestone 0 — Scaffold**
- Monorepo layout as above, npm workspaces, TypeScript strict, ESLint + Prettier, Vitest.
- `.gitignore` covering `node_modules`, `dist`, `.env*` (except `.env.example`), and `*.zip`.
- A GitHub Actions CI job running lint + typecheck + tests on every push. GitHub Actions is CI only, not hosting, so it doesn't break the no-PaaS rule.
- **Done when:** `npm run dev` in `/frontend` serves a blank app.

**Milestone 1 — Camera + hand tracking**
- A Start button that starts the camera and audio context.
- Mirrored video drawn on the canvas, with the landmarks of 2 hands drawn on top.
- Self-hosted model and WASM, plus an FPS counter in debug mode.
- **Done when:** both hands track smoothly at over 24 fps on a laptop.

**Milestone 2 — Pinch to create strings**
- Pinch detection with hysteresis, the preview string, and placing strings.
- Note mapping with labels, plus undo and clear buttons.
- **Done when:** I can reliably create labeled strings with either hand.

**Milestone 3 — Strum and sound** *(the minimum working app)*
- Strum crossing detection, Tone.js pluck sounds, volume from swipe speed, vibration animation, and a mute toggle.
- **Done when:** I can play a simple melody by swiping across strings, with no double triggers.

**Milestone 4 — Polish and UX**
- First-run instructions overlay and "no hand detected" hints.
- Handling of denied camera permission, a responsive layout, and a keyboard fallback (keys 1–9 pluck strings) for testing without a camera.
- Tune the numbers in `tuning.ts`.

**Milestone 5 — Backend (local)**
- Docker Postgres, migrations, and the Lambda handlers.
- A **local dev server** (a small Express adapter or `tsx` script) that calls the same handlers, so the frontend can talk to `localhost` before AWS exists.
- Locally, auth is bypassed with a fake `sub` claim behind a `DEV_AUTH_BYPASS` flag that is **off by default** and impossible to turn on in Lambda.
- Frontend panels for saving and loading layouts and viewing session history.

**Milestone 6 — AWS integration** *(I do the console steps; you write code and the runbook)*

Write `docs/aws-setup.md` as a numbered console runbook covering:
1. S3 bucket (named after the domain) with static website hosting, and a bucket policy allowing only Cloudflare's IP ranges (`aws:SourceIp`).
2. Cloudflare: proxied CNAME, SSL "Flexible" (S3 website endpoints are HTTP only), Always Use HTTPS, cache rules (hashed assets long, `index.html` short), WAF managed rules, a rate limit on `/voice/*`, and a Turnstile site and secret key.
3. Cognito user pool, Google identity provider, app client (PKCE, no secret), hosted login domain, and callback/logout URLs.
4. VPC: private subnets, security groups (Lambda → RDS Proxy → RDS), RDS PostgreSQL `db.t4g.micro`, RDS Proxy, Secrets Manager secret, and running the migrations.
5. Lambda functions: IAM roles with least privilege, and the voice role allowed only `transcribe:StartStreamTranscriptionWebSocket`. Environment variables, VPC settings for the data functions, and X-Ray.
6. API Gateway REST API, Cognito authorizer, resources and methods, CORS, deploying to a `prod` stage, and throttling.
7. CloudWatch dashboard (Lambda errors, duration, throttles, cold starts, API 4xx/5xx, RDS connections) and alarms → SNS email.
8. Deploy script `scripts/deploy-frontend.sh`: `vite build`, then `aws s3 sync` with correct cache headers and `.wasm` served as `application/wasm`. This uses the AWS CLI, not a PaaS.
9. Lambda deploy script `scripts/deploy-lambdas.sh` using `aws lambda update-function-code` with the built zips.

On the code side, switch the frontend config to the real API URL, the Cognito domain and the Turnstile site key through `VITE_*` env vars.

**Milestone 7 — Voice commands (Amazon Transcribe)**
- Presign Lambda, mic capture worklet, event-stream encoding and decoding, the command parser (with unit tests), toasts, logging, and error handling.

**Milestone 8 — Observability and resilience** *(the "Wow Factor")*
- Structured logs, X-Ray traces, and the CloudWatch dashboard.
- **Failure handling:** if the API is unreachable, the app still plays and layouts are kept in `localStorage`; if Transcribe fails, the buttons still work; database errors return friendly messages.
- A `/health` endpoint.

**Milestone 9 — Presentation support**
- `docs/architecture.md` with a Mermaid architecture diagram and request-flow diagrams (page load, login, save layout, voice command).
- A demo script listing which console screens to show for each required tier.

---

## 10. Working style

- Ask me before making major architecture changes or adding a paid AWS service that isn't listed here.
- Prefer simple, readable code over clever abstractions. This is a class project that I must be able to explain live.
- Comment the non-obvious math (pinch ratio, segment intersection, One Euro filter, note mapping).
- Keep `docs/decisions.md` updated with one line per significant choice and why it was made. These become slides for my "design decisions" section.
- When you're unsure about a browser API or AWS SDK detail, check the official docs instead of guessing.

**Start now:** create `CLAUDE.md`, show me the Milestone 0 plan, then build Milestone 0.
