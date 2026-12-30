# ReleaseLens

![ReleaseLens Demo](./demo.gif)

Deployment readiness and configuration drift detection for teams that maintain Development, Staging and Production environments.

## The problem

Teams keep three or more environments per service. Their configuration drifts apart through manual edits, forgotten updates and missing variables. Nobody notices until a release fails in production, and then the debugging happens with the release already half-shipped.

## The solution

ReleaseLens stores configuration snapshots, compares them, classifies the drift, scores release readiness and tracks approvals.

- **Compare** two snapshots and see exactly which keys were added, removed, modified or left unchanged.
- **Classify** every difference as Critical, Warning, Informational or Expected, using a per-project policy.
- **Score** release readiness from the findings and a checklist, with every deduction shown.
- **Approve** releases only when Critical findings are gone and the checklist is complete.
- **Travel back** through snapshot history and restore an older configuration as a new version.

ReleaseLens records and reviews releases. It does not deploy infrastructure and never touches real environments.

## Features

- Projects, environments and immutable configuration snapshots.
- JSON editor and key-value editor with a type selector, so `true`, `100` and `null` are stored as real types.
- Sensitive keys are fingerprinted with HMAC-SHA256 and never stored in plain text. They display as `••••••` everywhere.
- Deterministic comparison: object key order ignored, arrays compared as whole values, results sorted by path.
- Drift rules driven by an editable per-project policy, with validation rules that also fire on unchanged values.
- Readiness score with a visible breakdown of every deduction and a cap at 49 while any Critical finding exists.
- Deployment checklist with server-enforced status transitions, approval, override reasons and stale-snapshot detection.
- Time machine: preview a rollback, then create a new snapshot version with the old values. History is never edited.
- Dashboard, drift matrix, reports with CSV export and print-to-PDF, activity log, search, notifications.
- Automatic database initialization: the app creates its own collections and indexes. You never create them by hand.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 8, JavaScript, Tailwind CSS 4, React Router 7, Axios, React Hook Form, Recharts, Lucide React |
| Backend | Node.js, Express 5, Mongoose 9, Zod 4, JWT (jsonwebtoken), bcryptjs, helmet, express-rate-limit |
| Database | Local MongoDB Community Server only. No Atlas, no cloud database. |
| Tests | Vitest, React Testing Library, Supertest |

## Architecture

```
Browser (React SPA, Vite dev server on :5173)
  │  Axios with credentials; /api/* proxied to :5000 in development
  │  JWT kept in an httpOnly SameSite=Lax cookie, never in localStorage
  ▼
Express app (app.js builds it, server.js only starts it, so tests import app.js)
  ├─ middleware: cookie auth, origin check on state-changing requests,
  │              helmet, rate limit on auth routes, 503 when the database is down
  ├─ routes → controllers → services → models
  └─ services are pure functions with no database or HTTP code
                ▼
      Local MongoDB  127.0.0.1:27017/releaselens_db
```

The comparison, drift rules and scoring live in `server/src/services/` as pure functions. They take plain objects and return plain objects, which is why they are unit tested without a database.

### Folder structure

```
releaselens/
├── client/src/
│   ├── components/common, components/drift
│   ├── context (Auth, Project, Toast)
│   ├── layouts/AppLayout.jsx
│   ├── pages (15 pages)
│   ├── services/api.js
│   ├── styles/index.css
│   └── utils/format.js
├── server/src/
│   ├── config (env, database, initializeDatabase)
│   ├── controllers, middleware, models, routes, services, validators, utils
│   ├── scripts (initDatabase, seedDatabase, resetDatabase)
│   ├── tests
│   ├── app.js and server.js
├── server/.env.example
├── .gitignore
└── README.md
```

## Data model

| Collection | Fields | Indexes |
|---|---|---|
| `users` | name, email (lowercase, unique), passwordHash (never returned), role (server-set) | unique email |
| `projects` | name, nameKey, description, projectType, repositoryUrl, owner, policy, seedKey | unique owner+nameKey, owner+createdAt, unique sparse seedKey |
| `environments` | project, name, nameKey, type, description, status | unique project+nameKey, project+createdAt |
| `configurationsnapshots` | project, environment, version, description, configuration, createdBy, createdAt | unique environment+version, project+createdAt, project+environment |
| `driftreports` | project, sourceSnapshot, targetSnapshot, differences, severitySummary, riskScore, recommendations | project+createdAt, sourceSnapshot, targetSnapshot |
| `deployments` | project, sourceEnvironment, targetEnvironment, snapshot, driftReport, readinessScore, scoreBreakdown, status, checklist, overrideReason, notes, approvedBy, stale | project+createdAt, project+status, status |
| `activitylogs` | user, project, action, entityType, entityId, description, timestamp | project+timestamp, user, timestamp |

Snapshots are never edited. A rollback creates a new version. Deleting a parent deletes children first, so a failed delete can be retried. A snapshot used by a deployment cannot be deleted (409).

## Installing MongoDB locally

ReleaseLens needs a local MongoDB Community Server. MongoDB Compass is only a viewer and cannot store data without the server.

**Windows**

1. Download MongoDB Community Server and install it.
2. Keep "Install MongoDB as a Service" ticked during setup.
3. Verify in PowerShell:

```powershell
Get-Service MongoDB
```

The status should be `Running`.

**macOS**

```bash
brew tap mongodb/brew
brew install mongodb-community
brew services start mongodb-community
```

**Linux (systemd)**

```bash
sudo systemctl start mongod
sudo systemctl status mongod
```

**Check it is reachable**

```bash
mongosh mongodb://127.0.0.1:27017
```

In Compass, connect to `mongodb://127.0.0.1:27017`. Do not create a database or any collection by hand. ReleaseLens creates them.

## Environment setup

```bash
cd server
cp .env.example .env
```

Edit `server/.env` and replace every placeholder:

| Variable | Purpose |
|---|---|
| `PORT` | API port. Default 5000. |
| `NODE_ENV` | `development`, `test` or `production`. |
| `MONGODB_URI` | Local database. Default `mongodb://127.0.0.1:27017/releaselens_db`. |
| `MONGODB_URI_TEST` | Test database. Must end in `_test`. |
| `JWT_SECRET` | Your own random secret, at least 32 characters. |
| `SNAPSHOT_HMAC_KEY` | A different random secret, used to fingerprint sensitive keys. |
| `CLIENT_URL` | Frontend origin. Default `http://localhost:5173`. |
| `SEED_DEMO_PASSWORD` | Development only. Password for the demo account. |

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Never commit `.env`.

## Commands

### Backend

```bash
cd server
npm install
npm run db:init     # create collections and indexes, then exit
npm run db:seed     # create the demo data (development only)
npm run dev         # start the API with watch mode
```

### Frontend

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`.

### All server scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts the API with `node --watch`. |
| `npm start` | Starts the API. |
| `npm run db:init` | Connects, creates collections and indexes, verifies them, exits. Never deletes. |
| `npm run db:seed` | Creates the demo account and sample project. Re-running creates no duplicates. Refuses in production. |
| `npm run db:reset` | Deletes every collection. Requires `--confirm <database-name>`. Refuses in production. |
| `npm test` | Runs the server test suite. |

### Resetting the database

```bash
npm run db:reset -- --confirm releaselens_db
```

Without the `--confirm` flag that matches your database name, the script refuses to run.

## Automatic database initialization

A connection string alone does not create a MongoDB database. The database is created when data is first written. ReleaseLens handles this on every start:

1. Load and validate environment variables with Zod. A bad variable stops startup with a message naming it.
2. Connect with a 3-second server selection timeout and log the active database name.
3. For each model, call `createCollection()`. Error code 48 (`NamespaceExists`) counts as success.
4. Call `createIndexes()` for each model. `autoIndex` and `autoCreate` are disabled on every model, so this service is the only place it happens.
5. Verify by listing collections and indexes. Only then does the server listen.

Running initialization many times changes nothing. Nothing is ever dropped and `syncIndexes()` is never called.

If an index cannot be built because existing data conflicts with it, startup stops with a clear message and exits non-zero.

If MongoDB is unreachable, the app says the local service must be running, shows how to start it, and exits with a non-zero code. It never falls back to mock data. If the database drops while running, API requests return 503.

## Demo login

```bash
cd server
npm run db:seed
```

Sign in with:

- Email: `demo@releaselens.local`
- Password: the value of `SEED_DEMO_PASSWORD` in your `server/.env`

The seed creates the project **Payment Gateway Service** with Development, Staging and Production environments, snapshots, drift reports, deployments and activity. It uses `seedKey` and upserts, so running it twice creates no duplicates.

## The seeded scenario

Staging → Production produces exactly:

- 1 added, 2 removed, 4 modified, 3 unchanged keys
- 1 Critical, 4 Warning, 1 Informational, 1 Expected

`RATE_LIMIT` is missing from Production, which is the Critical finding. With 6 of 8 checklist items done, readiness is **49** (Not Ready). After adding `RATE_LIMIT=100` to Production and comparing again, readiness is **75** (Needs Review). Both are automated tests.

## Tests

```bash
cd server
npm test
```

The test setup refuses to run unless the active database name ends in `_test`, so tests never touch your development database.

Covered:

- Authentication: registration, duplicate email, invalid login, missing session, client-supplied role ignored, password hashing.
- Database: connection, initialization, repeat initialization, every declared index, no duplicate data.
- Projects, environments and snapshots: create, update, delete, duplicate names, cross-user access returns 404, delete parent removes children, snapshot in use returns 409.
- Snapshots: valid and invalid JSON, nested values, real types preserved, sensitive values never stored in plain text.
- Comparison: every change type, arrays, null versus missing, `100` versus `"100"`, key order ignored, deterministic sort.
- Drift: every severity, validation on unchanged values, production rules not applied to staging.
- Scoring: warning cap, checklist deduction, clamping, the 49 cap, both seed scenarios.
- Deployments: checklist completion, allowed and rejected transitions, approval blocked by Critical findings, override reason required with warnings.

Client tests:

```bash
cd client
npm test
```

## API

All endpoints are under `/api`. Lists are paginated with `?page=1&limit=20`. Errors use one shape:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "RATE_LIMIT is required" } }
```

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create an account. |
| POST | `/api/auth/login` | Sign in. Sets the httpOnly cookie. |
| POST | `/api/auth/logout` | Clear the cookie. |
| GET | `/api/auth/me` | Current user. Never includes passwordHash. |
| PUT | `/api/auth/me` | Update name or password. |
| POST / GET | `/api/projects` | Create or list projects. |
| GET / PUT / DELETE | `/api/projects/:id` | Read, update or delete a project. |
| PUT | `/api/projects/:id/policy` | Update the drift policy. |
| POST | `/api/environments` | Create an environment. |
| GET | `/api/environments/:projectId` | List a project's environments. |
| GET / PUT / DELETE | `/api/environments/:id`, `/detail/:id` | Read, update or delete one environment. |
| POST | `/api/snapshots` | Save a snapshot. Validates and masks. |
| GET | `/api/snapshots/:environmentId`, `/detail/:id` | List or read snapshots. |
| DELETE | `/api/snapshots/:id` | Delete a snapshot. 409 if a deployment uses it. |
| POST | `/api/comparisons` | Compare two snapshots and save a drift report. |
| GET | `/api/comparisons/:id` | Read a report. |
| GET | `/api/drift/:projectId`, `/report/:id` | List or read drift reports. |
| POST | `/api/deployments` | Start a release. Builds the checklist and score. |
| GET / PUT | `/api/deployments/:projectId`, `/detail/:id`, `/:id` | List, read or update a deployment. |
| POST | `/api/deployments/rollback/preview` | Preview a rollback. |
| POST | `/api/deployments/rollback` | Create a rollback snapshot. |
| GET | `/api/dashboard/overview`, `/activity`, `/analytics` | Dashboard data. |
| GET | `/api/reports/:projectId`, `/detail/:id` | Reports. `?type=` and `?format=csv`. |
| GET | `/api/health` | API is up. |
| GET | `/api/health/database` | Pings the database. 503 if down. |

CSV export escapes any cell starting with `=`, `+`, `-` or `@` to block spreadsheet formula injection.

## Known limitations

- The project owner is the only approver. There are no shared projects or team roles yet.
- A local standalone MongoDB cannot run multi-document transactions, so a parent delete removes children first and can be retried if it fails part-way.
- PDF export is a print stylesheet, not a generated PDF file.
- Charts show a plain sentence when there is too little data to be meaningful.
- ReleaseLens records deployments. It does not deploy anything.

## Troubleshooting

**MongoDB is not running**

Startup prints that the local MongoDB service must be running and how to start it, then exits. Check with `Get-Service MongoDB` (Windows), `brew services list` (macOS) or `systemctl status mongod` (Linux).

**Port 5000 is already in use**

Change `PORT` in `server/.env`, then update the proxy target in `client/vite.config.js` to match.

**Port 27017 is already in use**

Another MongoDB instance is running. Stop it or point `MONGODB_URI` at a different port.

**Tests refuse to run**

The database name in `MONGODB_URI_TEST` must end in `_test`. This is deliberate.

## What is verified and what is not

The pure logic is fully verified: 56 unit tests pass for comparison, drift rules, scoring and masking, including the 49 and 75 seed scenarios. The frontend production build succeeds and its component tests pass.

The database-backed API tests and the `db:init`, `db:seed` scripts need a running local MongoDB. They were written against the code but must be run on a machine with MongoDB installed:

```bash
cd server
npm run db:init && npm run db:init
npm test
```

## Possible next steps

Shared projects with reviewer roles, real PDF generation, notification emails, drift rules as editable JSON, and a CLI for capturing snapshots from a live environment.
