# Voltage API

A Node service backed by Postgres. It serves `POST /functions/solar360Integration`, which another app
calls server to server.

## Run

```bash
cd server
npm ci
DATABASE_URL=postgres://user:password@host:5432/voltage npm start
```

| Variable            | Purpose                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`      | Postgres connection string. `schema.sql` is applied on every start.                                      |
| `SOLAR360_SYNC_KEY` | Shared key, at least 16 characters. Without it every request gets 401. Never give it a `VITE_` prefix.    |
| `PORT`              | Defaults to 8000.                                                                                        |

`npm test` runs against the database in `DATABASE_URL` and removes the records it creates.

## Deploy to Render

`render.yaml` in the repository root describes the API and its database.

1. In the Render Dashboard, choose **New > Blueprint** and connect this repository.
2. Enter `SOLAR360_SYNC_KEY` when asked, using the same value as the calling app.
3. Apply the Blueprint. The tables are created when the API first starts.

The endpoint is `https://<service address>/functions/solar360Integration`. A `POST` without the key
should answer 401. The database accepts connections only from Render's private network.

## Requests

Send JSON with the `X-Integration-Key` header. `entity` is `prospects`, `leads`, `appointments` or
`customers`.

| Action   | Body                                                                          |
| -------- | ----------------------------------------------------------------------------- |
| List     | `{ "action": "read", "entity": "leads", "limit": 50, "offset": 0 }` (max 200) |
| Read one | `{ "action": "read", "entity": "leads", "id": "..." }`                        |
| Create   | `{ "action": "create", "entity": "leads", "data": { "externalId": "..." } }`  |
| Update   | `{ "action": "update", "entity": "leads", "id": "...", "data": { } }`         |

Only records whose `externalId` starts with `volt360:` can be updated.
