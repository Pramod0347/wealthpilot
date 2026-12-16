# Docker setup and operations

This guide documents WealthPilot's local three-container setup and a checklist
for adapting the same pattern to another project.

## What runs

```text
Browser
  |
  | http://localhost:5173
  v
frontend (Nginx serves the React build)
  | /api/* and /health
  v
backend (FastAPI + Alembic) ---> db (PostgreSQL)
                                  |
                                  +-- named volume: postgres_data_v18
```

Compose creates a private network for the services. The frontend is published
on `127.0.0.1:5173`; PostgreSQL is available to host development tools at
`127.0.0.1:5433`, mapped to container port 5432. The database's normal
container port remains available to other Compose services. The backend port
8000 is not published.

The backend connects to the database using the service name `db`, not
`localhost`. On first startup, it waits for PostgreSQL's health check, runs
`alembic upgrade head`, then starts Uvicorn. The Nginx frontend proxies `/api/`
and `/health` to the backend, so the browser uses the same origin for the UI
and API.

## Local database copied into Docker

The Docker database is the single local development database. Host PostgreSQL
databases are no longer used by the application for local development.

The Docker database uses PostgreSQL 18 and its persistent volume is
`postgres_data_v18`. A private custom-format snapshot can be saved under
`db-backups/`; Git ignores this directory.

The app smoke test also found a pre-existing schema mismatch: `/api/goals`
queries `cashflow_entries`, which is absent from the source database. The copy
preserves the source schema, so that endpoint can still fail until the schema
issue is fixed separately.

## Develop locally using only the Docker database

For code changes with instant frontend refresh and backend reload, run only
PostgreSQL in Docker and run Vite and FastAPI on your Mac. This uses the
copied Docker database, not your local PostgreSQL. The host port is `5433`
specifically to avoid the usual local PostgreSQL port `5432`.

### Start just the database

From the repository root:

```bash
docker compose up -d --wait db
docker compose ps db
```

Do **not** run `docker compose up` without the `db` service name for this
workflow; that starts the containerized backend and frontend too.

### Start the backend with the Docker database

The local Python virtual environment was removed after containerizing the app,
so create it and install backend dependencies once. This codebase needs Python
3.11 or newer; on this Mac, use the installed `python3.14` explicitly rather
than `python3` (which may still point to Python 3.9):

```bash
cd backend
python3.14 -m venv .venv
source .venv/bin/activate
python --version
pip install -r requirements.txt
```

In this backend terminal, point the app to the Docker database and start the
API in reload mode:

```bash
export DATABASE_URL="postgresql+psycopg://wealthpilot_user:wealthpilot_dev_password@127.0.0.1:5433/wealthpilot_db"
export APP_ENV=development
export DEV_AUTH_BYPASS=true
alembic upgrade head
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

The URL above uses the Compose defaults. If you changed `POSTGRES_DB`,
`POSTGRES_USER`, or `POSTGRES_PASSWORD` in the root `.env`, use those matching
values in `DATABASE_URL`. Keep this terminal open while developing. The
backend loads other local settings, such as `GEMINI_API_KEY`, from
`backend/.env`; the exported database URL takes precedence over that file.

### Start the frontend with Vite

In a second terminal:

```bash
cd frontend
npm ci
VITE_API_BASE_URL=http://localhost:8000 npm run dev -- --host 127.0.0.1
```

`npm ci` is needed once after local `node_modules` has been removed. Open
[http://localhost:5173](http://localhost:5173). Vite applies frontend edits
immediately, and Uvicorn reloads the backend when Python files change.

### Stop development

Press `Ctrl+C` in both the frontend and backend terminals. Then stop only the
database container:

```bash
docker compose stop db
```

The Docker database volume persists. To use the fully containerized frontend
and backend later, stop the local development servers first, then run
`docker compose up -d --build`. No host PostgreSQL database is required.

## Start the app when you need it

1. Start Docker Desktop.
2. From the repository root, start the stack:

   ```bash
   docker compose up -d --build
   ```

   The first run downloads base images and builds the frontend and backend.
   Later runs can usually omit `--build` unless source code, dependencies, or
   Docker configuration changed:

   ```bash
   docker compose up -d
   ```

3. Check that the services are ready and open the app:

   ```bash
   docker compose ps
   curl http://localhost:5173/health
   ```

   Open [http://localhost:5173](http://localhost:5173). The health endpoint
   should return `{"status":"ok"}`.

There are no automatic restart policies in this Compose setup. The containers
start only when you explicitly run a Compose start/up command.

## Stop and start again

Stop the containers but keep them and the database volume:

```bash
docker compose stop
```

Start those same stopped containers later without rebuilding:

```bash
docker compose start
```

You can also use `docker compose up -d` to start the stack; it creates any
missing containers and starts the services in dependency order.

To stop and remove the containers and Compose network while preserving database
data, run:

```bash
docker compose down
```

To delete the database and all data as well, run:

```bash
docker compose down --volumes
```

**Warning:** `down --volumes` permanently deletes the PostgreSQL data stored in
the Compose volume. It is not needed for normal stop/start or rebuilds.

## Back up the Docker database

Database dumps contain private financial data. The repository's `db-backups/`
directory is ignored by Git; keep it that way and do not commit these files.

Start PostgreSQL if the stack is stopped:

```bash
docker compose up -d --wait db
```

Create a timestamped custom-format dump on the host:

```bash
mkdir -p db-backups
umask 077
backup_file="db-backups/wealthpilot_$(date +%F_%H%M%S).dump"
docker compose exec -T db sh -c \
  'pg_dump --format=custom -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  > "$backup_file"
pg_restore --list "$backup_file" > /dev/null
```

The archive is written to the host repository, not stored inside the
PostgreSQL container. `umask 077` creates it with owner-only permissions, and
the final command checks that it is a readable PostgreSQL archive.

To restore a dump into the Docker database, first stop the app services and
ensure PostgreSQL is running. This overwrites matching database objects, so
back up the current Docker database first:

```bash
docker compose stop backend frontend
docker compose up -d --wait db
docker compose exec -T db sh -c \
  'pg_restore --clean --if-exists --no-owner --no-acl -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  < db-backups/<backup-file>.dump
```

Replace `<backup-file>.dump` with the chosen archive filename. Start the app
again with `docker compose up -d`.

## Useful commands

Run these from the repository root:

```bash
# See service status and health
docker compose ps

# Follow all service logs
docker compose logs -f

# Follow one service
docker compose logs -f backend
docker compose logs -f db
docker compose logs -f frontend

# Rebuild images and apply updated configuration
docker compose up -d --build

# Run a database query inside PostgreSQL
docker compose exec db psql -U wealthpilot_user -d wealthpilot_db
```

The database user and name in the last command are defaults. If you changed
them in the root `.env`, use those values instead.

## Configuration and local environment

Compose reads only the `.env` file in the repository root for variable
substitution. The configured `GEMINI_API_KEY` was copied from
`backend/.env` into this root `.env`; only that key was copied, and its value
is passed to the backend container, never the frontend.

The root `.env` is ignored by Git and has owner-only file permissions. If
creating it for the first time, copy the example:

```bash
cp .env.example .env
```

If the root `.env` already exists, edit it instead of copying over it, so you
do not overwrite existing secrets. Keep `POSTGRES_PASSWORD` URL-safe because
Compose places it in the SQLAlchemy `DATABASE_URL`. The example leaves
`GEMINI_API_KEY` blank; set it only if you want Gemini-backed features.

The existing `backend/.env` is **not** automatically loaded into the backend
container. Apart from the one key copied above, the container gets its
settings from the `environment` section in `compose.yaml`. Do not put
Gemini/API secrets in the frontend environment or image.

This Compose configuration is for local development only:

- `APP_ENV=development` and `DEV_AUTH_BYPASS=true` bypass login for local
  testing. Do not expose this setup to the internet or use it as production
  authentication.
- The default database password and signing key are development values.
- The database and backend ports are not published to the host.
- `postgres_data_v18` persists when containers stop, are rebuilt, or are removed
  with `docker compose down`.

## How the files fit together

- [`compose.yaml`](./compose.yaml) defines the three services, their network,
  health checks, dependency order, port binding, and persistent database
  volume.
- [`backend/Dockerfile`](./backend/Dockerfile) installs Python requirements
  and copies the FastAPI app plus Alembic migrations into the backend image.
- [`backend/.dockerignore`](./backend/.dockerignore) keeps local virtual
  environments, `.env`, tests, and bytecode out of the backend build context.
- [`frontend/Dockerfile`](./frontend/Dockerfile) uses Node to build the React
  app, then copies the static build into Nginx.
- [`frontend/nginx.conf`](./frontend/nginx.conf) serves the frontend and
  forwards API and health requests to the backend service.
- [`frontend/.dockerignore`](./frontend/.dockerignore) keeps local
  `node_modules`, build output, and `.env` files out of the frontend build.
- [`.env.example`](./.env.example) lists optional local Compose overrides.

The frontend is a production-style static build, not a Vite development
server. Source changes require rebuilding the affected image with
`docker compose up -d --build`.

## Reuse the pattern in another project

1. Add one Dockerfile per app service. Use a multi-stage frontend build when
   the frontend can be served as static files.
2. Add a Compose service for the database and a named volume for its data.
3. Put app services and the database on Compose's default private network.
   Connect to the database by its service name, for example `db:5432`.
4. Add a database health check and make the backend depend on
   `service_healthy`; this avoids starting migrations before the database is
   ready.
5. Run migrations as part of backend startup, before starting the API server.
6. Publish only the service intended for browser access. Keep database and
   internal API ports un-published unless there is a specific local debugging
   need.
7. Add `.dockerignore` files so local virtual environments, `node_modules`,
   build output, and secrets are not sent to Docker during builds.
8. Use a root `.env.example` for local overrides, keep the real `.env`
   untracked, and avoid baking secrets into images or frontend bundles.
9. Omit restart policies when you want containers to run only after a manual
   `docker compose up` or `docker compose start`.
10. Document the host URL, start/stop commands, volume deletion warning, and
    any development-only authentication settings.

When adapting the files, update the build contexts, service names, internal
database URL, frontend proxy target, host port, health checks, and environment
variables to match the new app.

## Docker command not found on macOS

Start Docker Desktop first. If your terminal still cannot find the Docker CLI,
add Docker Desktop's bundled CLI directory to the current shell:

```bash
export PATH="/Applications/Docker.app/Contents/Resources/bin:$PATH"
```

Then verify the CLI and Compose plugin:

```bash
docker --version
docker compose version
```
