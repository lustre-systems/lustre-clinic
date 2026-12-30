<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="packages/app/assets/brand/lustre-clinics-reverse.svg?v=2">
    <img src="packages/app/assets/brand/lustre-clinics-colour.svg?v=2" alt="Lustre Clinics" width="214">
  </picture>
</p>

<p align="center">
  The appointment book, patient records and takings for a dental practice.<br>
  Each clinic runs it on a computer it owns, reached over its own private network.
</p>

<p align="center">
  <a href="https://github.com/lustre-systems/lustre-clinic/actions/workflows/ci.yml"><img src="https://github.com/lustre-systems/lustre-clinic/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/github/v/tag/lustre-systems/lustre-clinic?filter=v*&label=release&color=14110F" alt="Release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-source--available-55504A" alt="License: source-available"></a>
</p>

<p align="center">
  <a href="https://github.com/lustre-systems/lustre-clinic/wiki">Wiki</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="PRODUCT.md">Product</a> ·
  <a href="infra/README.md">Server setup</a> ·
  <a href="infra/RELEASING.md">Releasing</a> ·
  <a href="https://app.notion.com/p/3b7541c6b44181d8a6aee73ec9b34dcc">PRD and spec</a>
</p>

<p align="center">
  <img src=".github/assets/screenshots/day.png" alt="The day: at the desk, in the chair, waiting, next" width="200">
  <img src=".github/assets/screenshots/record.png" alt="A patient's visits and balance" width="200">
  <img src=".github/assets/screenshots/money.png" alt="Charged, collected and due for the month" width="200">
  <img src=".github/assets/screenshots/patients.png" alt="The patient register" width="200">
</p>

## What it is

It replaces a paper appointment book and an unwatched WhatsApp number without
adding steps to the day.

- **No cloud.** The server and database run on a computer at the clinic,
  reachable only over its Tailscale network. There is no login on the API: being
  on that network is the authorization. The only copy that leaves is an encrypted
  nightly backup in the doctor's own Google Drive.
- **No automated messaging.** The app prepares the WhatsApp message; the
  secretary sends it from her own phone.
- **No double-bookings.** A Postgres constraint refuses them, not application
  code.

## Layout

| Package | What it is |
|---|---|
| `packages/app` | The Android app: React Native, Expo |
| `packages/server` | The API: Bun, tRPC, Postgres 17, Drizzle |
| `packages/shared` | Error codes, enums and constants both sides use |
| `packages/ops` | The operator's local dashboard ([README](packages/ops/README.md)) |

## Running it

```sh
bun install
cp .env.example .env          # set POSTGRES_PASSWORD
docker compose up -d db
bun db:migrate
bun dev                       # server on :3000
```

Then, in a second terminal, either:

- `bun app:go` and scan the QR code with Expo Go. If 8081 is taken, add
  `--port 8082`.
- `bun app` for a development build on a USB phone, needed for anything native.

[Every other script](infra/README.md#scripts), including the emulator and Waydroid.

## Checks

```sh
docker compose exec db createdb -U lustre lustre_test   # once

bun lint
bun typecheck
bun test
bun format
```

The tests truncate every table, so they use their own database and refuse any
whose name does not end in `_test`. The backup tests need version 17 of
`pg_dump` and `pg_restore` on PATH; without them they skip locally and fail in CI.
