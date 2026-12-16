# WealthPilot

Private personal finance dashboard for manual portfolio, credit card, spend, and payment tracking.

## Repo Layout

- `frontend/` - React + TypeScript + Tailwind CSS app
- `backend/` - Python FastAPI app
- `docs/` - product notes, implementation notes, and planning docs

## Current State

Fully functional personal finance dashboard with: Portfolio, Stocks, Banks, Credit Cards, Cashflow, Fixed Savings, and Analytics pages. Dark/light theme, privacy mode, and mobile-first responsive layout.

See [DEPLOYMENT.md](DEPLOYMENT.md) for the home server deployment setup using Vercel + Cloudflare Tunnel + local PostgreSQL.

## Run

### Docker (frontend, backend, and PostgreSQL)

Start Docker Desktop, then run from the repository root:

```bash
docker compose up -d --build
```

Open [http://localhost:5173](http://localhost:5173). For start/stop commands,
configuration details, troubleshooting, and a guide to reusing this pattern in
other projects, see [DOCKER_SETUP.md](DOCKER_SETUP.md). That guide also
explains how to develop with hot reload while running only PostgreSQL in
Docker.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

### Backend

```bash
cd backend
python3.14 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Use Python 3.11 or newer. On this Mac, use `python3.14` explicitly; `python3`
may refer to the older system Python 3.9.

### Backend checks

- `http://127.0.0.1:8000/health`
- `http://127.0.0.1:8000/docs`

### Verify the backend venv

```bash
which python
which pip
```

Both should point to `backend/.venv/...` after activation.
