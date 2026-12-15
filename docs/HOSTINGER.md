# Deploying on Hostinger (Node.js web app + MySQL)

The Docker deploy (Postgres, `npm run docker-start`) is unchanged. This is the second way to run the app, on a Hostinger
Node.js web app with a Hostinger MySQL database.

## What is different

| | Docker | Hostinger |
|---|---|---|
| Database | Postgres, `prisma/postgres/schema.prisma` | MySQL, `prisma/mysql/schema.prisma` |
| Build | `npm run build` | `npm run build:hostinger` |
| Start | `npm run docker-start` | `node server.js` (the entry file) |

Hostinger publishes `server.js` and the build output only, not the rest of the repository, so `server.js` imports nothing from the repo except `./build`. After every `npm run build`, `scripts/hostinger-postbuild.mjs` (npm's `postbuild` hook) copies `prisma/mysql` into `build/prisma-mysql`, and `server.js` finds the MySQL schema and migrations there.

`server.js` makes the database ready at start-up: it builds `DATABASE_URL` from the `DB_*` settings when `DATABASE_URL` is not
set, runs `prisma generate` and `prisma migrate deploy` for the MySQL schema, then starts the app on the `PORT` Hostinger sets.
If a step fails the app stops with the error in its runtime log, so nothing runs half-set-up.

## Build settings (Mini RenVer or hPanel)

- App type: `react-router`
- Node.js: 22
- Build script: `build` (or `build:hostinger`, which also generates the MySQL client first)
- Output directory: `build`
- Entry file: `server.js`

## Environment variables

- `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`, `SHOPIFY_APP_URL`, `SCOPES`
- `NODE_ENV=production`
- The database: `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` (Mini RenVer adds these when it creates the database), or one `DATABASE_URL`.
- Optional: `SKIP_DB_SETUP=1` skips the two Prisma steps at start-up.
- Optional: `FORCE_DB_SETUP=1` runs them even when this version is already set up. Use it once after restoring the database from a backup, then remove it.

## Slow first load after a quiet spell

Hostinger's Node.js runner stops an app that has had no request for 300 seconds (the runtime log says
`lsnode: no request in 300 seconds, exit.`). The next request has to wait for the app to start again, and Shopify's admin shows
a blank page meanwhile. Measured on the live app, a restart took 7.5 to 14.7 seconds.

Two things keep that short:

1. **Start-up skips the Prisma steps when it can.** `prisma generate` (3 to 8 s) and `prisma migrate deploy` (2.5 to 4 s) found nothing
   to do on a restart, so `server.js` saves a fingerprint of the schema, the migrations and the Prisma version in `build/.db-ready`
   after a successful set-up, and skips both steps while the fingerprint and the generated client are unchanged. A deploy (new `build/`),
   a new migration, a missing client or `FORCE_DB_SETUP=1` runs them again. The log says
   `[boot] database already set up for this version` when it skipped.
2. **Keep the app warm.** Hostinger cannot change the 300 seconds, so ping `https://<your domain>/healthz` from a monitor every 4 minutes
   or faster (a 5-minute interval is too slow). The app then never goes idle, and visitors, Shopify's admin and webhooks never wait for a restart.

## Keeping the schemas in step

`prisma/schema.prisma` (SQLite), `prisma/postgres/schema.prisma` and `prisma/mysql/schema.prisma` must have the same models.
MySQL differences: long text columns use `@db.Text`, and a TEXT column cannot have a default, so the code sets `byOffer` and
`lines` itself. A change to a model needs a new migration in both `prisma/postgres/migrations` and `prisma/mysql/migrations`.
