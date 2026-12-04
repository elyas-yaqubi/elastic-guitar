# Design decisions

One line per significant choice and why. These feed the "design decisions" slides.

| #   | Decision                                              | Why                                                                                                             |
| --- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 1   | npm workspaces monorepo (`frontend`, `backend`)       | One repo, one install, one CI job; no extra tooling (Nx/Turbo) to explain.                                      |
| 2   | Vite + React + TypeScript strict                      | Fast dev server, static `dist/` output that drops straight into S3; strict TS catches geometry/unit bugs early. |
| 3   | Real-time loop in plain TS outside React state        | 60 fps updates through React re-renders would be slow; React only renders menus/panels.                         |
| 4   | ESLint flat config + Prettier at the root             | One config for both workspaces; Prettier ends formatting debates.                                               |
| 5   | GitHub Actions for CI only (lint, typecheck, test)    | Catches regressions on every push; it never hosts anything, so it respects the no-PaaS rule.                    |
| 6   | Docker Compose Postgres 16 for local dev              | Same engine family as RDS PostgreSQL; migrations auto-apply on first start.                                     |
| 7   | Hand-built AWS via console + written runbook (no IaC) | Assignment requires showing console screens in the demo.                                                        |
