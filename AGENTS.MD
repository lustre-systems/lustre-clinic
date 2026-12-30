# Lustre

Dental clinic app. Bun monorepo: `packages/app` (Expo), `packages/server` (tRPC), `packages/shared`, `packages/ops` (operator dashboard).
Full docs on Notion: https://app.notion.com/p/3b7541c6b44181d8a6aee73ec9b34dcc

Read the matching file before working in that area:
- Frontend (`packages/app`): [packages/app/FRONTEND.md](packages/app/FRONTEND.md)
- Backend (`packages/server`, `packages/shared`): [packages/server/BACKEND.md](packages/server/BACKEND.md)
- Releasing an APK or OTA update: [infra/RELEASING.md](infra/RELEASING.md)
- Server, deploy, Tailscale, backups: [infra/README.md](infra/README.md)
- Product: [PRODUCT.md](PRODUCT.md)

## Always

- Use `bun` only. Never npm, yarn or pnpm.
- Before calling a task done, run `bun lint`, `bun typecheck`, `bun test` and `bun format`, and make sure they all pass.
- Add a line under `## [Unreleased]` in CHANGELOG.md for anything the clinic would notice. Skip docs, tests and refactors.
- Then run `bun fallow`. It won't pass clean, and that's expected. Look at what it reports in the files you touched. Fix cheap, clear wins now: duplicated code, dead code you created. Leave big refactors (splitting files, breaking import cycles) for later, and mention them in your report.
- Money is integer piastres everywhere: no floats, no decimal types. Parse at the boundary, format at display.
- Never log patient data: no names, phones, notes or amounts. IDs and error codes only. This applies to pino, Discord alerts and GlitchTip (allow-list, never strip).
- No `any` unless strictly needed.
- Comment sparingly. Write a comment only for what the code can't say: a non-obvious constraint, a spec reference, or why the obvious approach was rejected. Default to none.

## Stack

Decided. Do not swap, add a competing library, or drop one of these without asking first.

`packages/ops`, the operator's local dashboard (`bun ops`):
- Server: Bun + tRPC on `127.0.0.1` only, no login. Run it on the operator's PC, never on a public host.
- UI: React + Vite, TanStack Query and Router, Tailwind
- Look: Topr's colors and Geist, light and dark through `light-dark()` tokens in `web/styles.css`
- Storage: `bun:sqlite`, in `~/.local/share/lustre-ops`
- Clinic list: `infra/ansible/inventory.yml`. Rows are keyed by its host name.
- Clinic access: HTTP for polling. SSH only on a click, because each login posts to Discord.
- Dependencies: Renovate's issue and pull requests through `gh`, and `bun audit`
- Advice: the local `claude` CLI with web tools only. It weighs updates against `packages/ops/PLANS.txt`: update that file when what is coming up changes.
- Upgrade agent: `t3 thread start`, one agent and worktree for the whole batch
- Deploy tab: runs `scripts/ship.ts` as its own process, logging to `~/.local/share/lustre-ops/deploys`
- Walkthrough video: Metro and `screenrecord` on Waydroid, showing `packages/app/src/screens/dev/WalkthroughPreview.tsx`

## Releasing

- Releases go out with one command, `bun ship`, and the user runs it. Never run `bun ship` or `bun play` yourself, and never press Deploy in the ops dashboard or call its `deploy.start`. When asked to ship, read [infra/RELEASING.md](infra/RELEASING.md) and give the user the one command from its table.

## Git

- Work on the branch that is already checked out. Never `git checkout -b`. Commit, push, and open the PR against `main`.
- Once the PR is open, comment `@coderabbitai review` (it doesn't review on its own) and wait for it. Fix what genuinely needs fixing, then report back. The user does the final review.
