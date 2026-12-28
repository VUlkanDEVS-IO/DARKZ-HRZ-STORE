# DARKZBLOX Backend map

The current deployed account API remains `darkz-hrz-store-auth` (`darkzblox/backend/worker.js`). The dedicated authoritative room runtime remains `darkz-game-runtime` (`backend/game-runtime/`). Both use the existing D1 database; the game runtime owns Durable Object room instances.

`darkzblox/backend/migrations/0002_avatar_assets.sql` adds persistent avatar loadouts and a reviewed asset catalog. It is additive and must be applied once after migration 0001. The auth Worker exposes the existing account/profile/friends APIs and the new appearance/assets routes.

`darkzblox/backend/wrangler.example.jsonc` is a reference configuration. R2 is intentionally not bound in the example configuration until the product is enabled and a bucket is created. Do not deploy an R2 binding before that step. No secrets are stored in this repository.
