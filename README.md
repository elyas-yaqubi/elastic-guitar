# Elastic Guitar

Single-page web app that turns your webcam into an air guitar. Pinch your thumb
and index finger to stretch a string across the screen, then swipe a fingertip
through it to play. Shorter strings play higher notes.

USF graduate cloud course final project.

## Architecture (summary)

| Tier     | Service                                                       |
| -------- | ------------------------------------------------------------- |
| Edge     | Cloudflare (DNS, CDN, HTTPS, WAF, Turnstile)                  |
| Frontend | Vite + React + TypeScript static build in S3 website hosting  |
| Auth     | Amazon Cognito (email/password + Google), hosted UI, PKCE     |
| API      | API Gateway REST API + Lambda (Node 20), Cognito authorizer   |
| Data     | RDS PostgreSQL via RDS Proxy, credentials in Secrets Manager  |
| ML       | Amazon Transcribe streaming (voice commands)                  |
| Browser  | MediaPipe Hand Landmarker (self-hosted model + WASM), Tone.js |

Details: `docs/architecture.md` (Milestone 9) and `docs/decisions.md`.

## Repo layout

```
frontend/   Vite + React app; src/engine is the framework-free real-time core
backend/    Lambda handlers (TypeScript, bundled with esbuild)
db/         SQL migrations and seed data
docs/       architecture, AWS console runbook, design decisions
```

## Run locally

Requirements: Node 20+ (`.nvmrc`), npm 10+, Docker (for Postgres, from Milestone 5).

```bash
npm install                      # installs all workspaces
cp frontend/.env.example frontend/.env.local
npm run dev                      # http://localhost:5173
```

Optional, from Milestone 5: `docker compose up -d` starts Postgres 16 on port 5432.

## Quality checks

```bash
npm run lint          # ESLint
npm run format:check  # Prettier
npm run typecheck     # tsc --noEmit in every workspace
npm test              # Vitest in every workspace
npm run check         # all of the above (same as CI)
```

GitHub Actions runs `npm run check` on every push. It is CI only and deploys nothing.
