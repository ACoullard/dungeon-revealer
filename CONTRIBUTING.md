# Contributing

This document covers setting up the project for development. To run dungeon-revealer, use the Docker image (see the [README](README.md)).

[AGENTS.md](AGENTS.md) describes the code layout, conventions and test setup in more detail.

## Required Software

- Node.js 24 (see `.nvmrc`; verify with `node --version`)

## Setting up the project

```bash
npm ci
npm run setup  # generated files: server/version.ts, .env, public/monaco-editor, src/**/__generated__
```

Rerun `npm run relay-compiler` after changing graphql`` tags.

## Running in development mode

The server restarts and the frontend reloads when the code changes.

```bash
npm run start:server:dev    # backend on :3000, data in ./data (set DATA_DIRECTORY to change it)
npm run start:frontend:dev  # frontend on :4000
```

Visit `http://localhost:4000/dm` (DM) and `http://localhost:4000` (players).

To change the ports or data directory, create a `.env.local` (gitignored):

```bash
PORT=3010            # backend
FRONTEND_PORT=4010   # frontend, proxies to PORT
E2E_PORT=3110        # e2e servers use E2E_PORT and E2E_PORT + 1
DATA_DIRECTORY=../data-worktree2
```

This lets several checkouts (e.g. git worktrees) run their servers and e2e tests at the same time.

## Building

```bash
npm run build  # frontend into build/, server into server-build/
npm start      # serves the build on :3000
```

`docker build .` builds the production image.

## Checks

Run these before committing (a pre-commit hook runs ESLint and Prettier on staged files):

```bash
npx tsc --noEmit -p .        # frontend types
npx tsc --noEmit -p server   # server types
npm run lint
npm test                     # unit and server route tests
npm run test:e2e             # Playwright end-to-end tests (builds the frontend first; run `npx playwright install chromium` once)
```

After changing the GraphQL schema on the server, run `npm run write-schema` and `npm run relay-compiler`.
