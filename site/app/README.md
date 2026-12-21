# Saakshi, hosted version

This folder holds the files the hosted site adds to a standard TanStack Start project (React 19, server-rendered, deployed as one Cloudflare Worker):

- `src/routes`: the pages (landing, copilot, stress-test player, review, studio, results, dossier) and three small API routes that store and verify audit checkpoints.
- `src/lib/witness*.ts`, `migrations/0002_witness.sql`: the D1 tables for checkpoints and photo fingerprints. The server keeps only these, never the visit itself.
- `src/hosted`: the backend adapter that the shared UI talks to on the hosted site.
- `src/engine`, `src/ui`, `src/vision`, `src/demo`, `src/taskpacks`: links to the same folders in `web/src`, so the hosted site runs exactly the engine that the tests and the evaluation run.

The deployed copy also includes `web/public/fixtures` and `web/public/audio` under `public/`.
