# WealthPilot Backend

FastAPI backend for the WealthPilot MVP.

## Stack

- FastAPI
- PostgreSQL
- SQLAlchemy
- Alembic
- Pydantic
- python-dotenv
- Uvicorn

## Setup

1. Create and activate the virtual environment.

```bash
cd backend
python3.14 -m venv .venv
source .venv/bin/activate
python --version
```

Use Python 3.11 or newer. On this Mac, use `python3.14` explicitly; `python3`
may refer to the older system Python 3.9.

2. Install dependencies.

```bash
pip install -r requirements.txt
```

3. Create your local environment file.

```bash
cp .env.example .env
```

4. Start the Docker database and update `DATABASE_URL` in `.env` to point to it.

Default format:

```bash
DATABASE_URL=postgresql+psycopg://wealthpilot_user:wealthpilot_dev_password@127.0.0.1:5433/wealthpilot_db
```

## Run migrations

Create the database first, then run:

```bash
.venv/bin/alembic upgrade head
```

If PostgreSQL is not running or the database does not exist, Alembic will fail to connect.

## Run the API

```bash
.venv/bin/uvicorn app.main:app --reload
```

## Current MVP routes

- `GET /health`
- `GET /api/holdings`
- `POST /api/holdings`
- `GET /api/holdings/{holding_id}`
- `PATCH /api/holdings/{holding_id}`
- `DELETE /api/holdings/{holding_id}`
- `GET /api/dashboard/summary`

## Production Startup And Auth

WealthPilot frontend is expected to run on Vercel and call this backend through Cloudflare Tunnel on your home server.

### Startup flow

- Frontend calls `GET /health` first.
- If the home server backend is reachable, frontend proceeds to `GET /api/auth/me`.
- If no valid session exists, the login page is shown.
- After login, the backend sets an HttpOnly signed session cookie and also returns a signed token fallback for devices that are unreliable with cross-site cookie persistence.

### Production domain setup

Frontend:

```bash
https://money.pramodgoudar.com
```

Backend:

```bash
https://api.money.pramodgoudar.com
```

Recommended env:

```bash
FRONTEND_URL=https://money.pramodgoudar.com
COOKIE_SAMESITE=lax
COOKIE_SECURE=true
COOKIE_DOMAIN=.money.pramodgoudar.com
```
