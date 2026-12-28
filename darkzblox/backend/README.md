# DARK LOGIN Worker — platform extension

The existing Worker remains the authentication and profile authority. The platform foundation adds:

- `GET /api/assets/catalog`: only reviewed assets (`review_status='approved'`).
- `GET /api/profile/appearance`: authenticated, validated avatar loadout.
- `PUT /api/profile/appearance`: authenticated loadout persistence with approved asset IDs, bounded JSON size, and per-slot color validation.

## Local development

```sh
cp wrangler.example.jsonc wrangler.jsonc
cp .dev.vars.example .dev.vars
npx wrangler dev --local
```

## Apply the additive schema

```sh
npx wrangler d1 migrations apply darkz-hrz-store-auth --remote
```

## Deploy only after the code review and D1 migration

```sh
npx wrangler deploy
```

The `r2_buckets` binding is intentionally omitted from the base configuration until R2 is enabled and a bucket exists. When enabled, add:

```jsonc
"r2_buckets": [{ "binding": "GAMES_BUCKET", "bucket_name": "darkzblox-games" }]
```

Do not place API tokens or application keys in `.dev.vars.example`, source code, or the frontend. Use `wrangler secret put NAME` for real secrets.
