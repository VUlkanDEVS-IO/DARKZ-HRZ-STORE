# DARKZBLOX — Backblaze B2 package storage

This is the binary-storage adapter for creator .DZXP packages. DARK LOGIN, sessions, profiles, catalog metadata and multiplayer remain on the existing Cloudflare Worker + D1 + Durable Objects.

## Worker secrets / variables

Configure these on the existing darkz-hrz-store-auth Worker. Never place credentials in darkzblox/config.js, HTML, JavaScript delivered to browsers, GitHub commits, or chat messages.

Required encrypted Worker secrets:
- B2_KEY_ID: Backblaze application key ID.
- B2_APP_KEY: Backblaze application key secret.

Worker variables:
- B2_BUCKET: private bucket name.
- B2_ENDPOINT: HTTPS S3 endpoint root, e.g. https://s3.us-west-004.backblazeb2.com. Use the endpoint shown for the bucket in Backblaze.
- B2_REGION: bucket region, e.g. us-west-004.

Create a private bucket and an application key scoped only to that bucket, with read/write access. Do not use the master application key if a bucket-scoped key is available.

## Object layout

packages/<user-id>/<project-id>/<version>-<timestamp>.dzxp

The Worker signs S3-compatible requests with AWS Signature Version 4. The browser never receives the key ID or secret. Uploads and downloads continue through the existing authenticated DARK LOGIN API, so the project owner is checked before private uploads/downloads and only published catalog entries can be downloaded publicly.

## Endpoints retained
- POST /api/studio/projects/:id/package — authenticated ZIP upload, 4 bytes to 64 MiB.
- GET /api/studio/projects/:id/package — authenticated owner download.
- GET /api/catalog/:slug/package — public download only for listed, playable projects.
- POST /api/studio/projects/:id/publish — still requires an uploaded package.

## Migration / rollback

The adapter prefers B2 when any B2 setting is present. If no B2 settings are present, it preserves the existing R2 binding fallback for compatibility. A partially configured B2 environment fails closed with a configuration error rather than silently writing to a different store.

Existing package_key values are storage object keys and remain valid without a D1 migration. Existing R2 objects are not copied or deleted automatically. New B2 uploads write new keys; if older package keys point to R2, they remain downloadable only while the R2 binding remains available. A future migration job can copy those objects when credentials and inventory are available.

## Operational limits

The Worker still accepts uploads up to 64 MiB and currently buffers each ZIP in memory before sending it to B2. Validate upload behavior and Worker CPU limits with a small package first, then a representative large package. Do not mark a project playable until the uploaded package can be downloaded and verified.