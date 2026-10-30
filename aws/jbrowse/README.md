# JBrowse frontend

The complete setup and operating procedure is in
[../../docs/guide.md](../../docs/guide.md).

This directory contains the deployed frontend files:

- `config.json` — JBrowse assemblies, tracks, and plugins
- `server.js` — static-file server and range-request route
- `proxy.js` — optional standalone range proxy
- `ecosystem.config.cjs` — PM2 process definition
- `plugins/` — project-specific JBrowse behaviour

The services require `DATA_CLOUDFRONT_HOST` to be set before starting.
