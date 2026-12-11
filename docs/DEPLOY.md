# Deploying BundleBee

## Environments

BundleBee uses one Shopify app per environment, so a test install can never touch real stores.

| Environment | Shopify app (Partner Dashboard) | Config file | Hosting |
| --- | --- | --- | --- |
| Development | the current dev app | `shopify.app.toml` | `shopify app dev` (a tunnel) |
| Staging | a second app, e.g. "BundleBee (staging)" | `shopify.app.staging.toml` | your host's staging service |
| Production | the listed app | `shopify.app.production.toml` | your host's production service |

Create the staging and production configs with the CLI, so the app ids are real:

```bash
shopify app config link        # choose the app; it writes a shopify.app.<name>.toml
shopify app config use staging # switch the CLI to that config
```

Copy the scopes, webhooks and `[build]` settings from `shopify.app.toml` into each, and set `application_url` and
`redirect_urls` to that environment's address.

## Settings (environment variables)

Set these on the host. See `.env.example` for what each is.

- `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`: from the app's Partner Dashboard page. Never commit them.
- `SHOPIFY_APP_URL`: the environment's public address.
- `SCOPES`: the same list as the config file.
- `SUPPORT_EMAIL`, `SHOPIFY_APP_HANDLE`: optional, for the Help page and the plan page link.

## Database

Local development uses SQLite (`prisma/schema.prisma`, no setup). Offers are **not** in the database: they are saved in Shopify
(an app metafield and on the discounts), so they are never lost with a host.

The live app uses MySQL (`prisma/mysql/schema.prisma`, migrations in `prisma/mysql/migrations`), set with `DATABASE_URL=mysql://user:password@host:3306/name`. It holds the sessions, the plan record, the fee ledger and the anonymous offer counters. `npm run docker-start` applies the migrations on every start. When you change `prisma/schema.prisma` (SQLite, local), make the same change in `prisma/mysql/schema.prisma` and add a migration to both.

## Releasing

1. CI must be green: type check, lint, the 260+ tests, the storefront scripts up to date, and the build.
2. Check the theme extension: `shopify theme check --path extensions/bundle-picker` (no offenses).
3. `shopify app config use <environment>` then `shopify app deploy`. This releases a new app version: the scopes, webhooks, the
   discount Function and the theme extension go out together.
4. Deploy the web app to the host. `npm run docker-start` runs `prisma generate`, `prisma migrate deploy` and starts the server.
5. Open `/healthz` on the host: it answers `{"ok":true}` when the app can reach its database.
6. If the scopes changed, merchants approve the new permissions the next time they open the app. Until then the pages that need them
   (theme status, order results) say so instead of failing.

## Rolling back

- **The web app:** redeploy the previous build on the host.
- **The Function, theme blocks, scopes and webhooks:** in the Partner Dashboard, open the app, then **Versions**, and **Release**
  the previous version. Merchants get it without reinstalling.
- **Offers are not affected** by either: they live in Shopify, not in the deploy. A bad deploy can be undone without merchants
  losing anything.

## Watching it

- `/healthz` for the host's health check.
- Server errors are logged with the store and the topic. Webhook failures answer 500 so Shopify retries them.
- The Dashboard shows a banner if Shopify records the discount Function failing in a store.
