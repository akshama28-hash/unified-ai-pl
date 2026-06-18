.PHONY: setup-backend setup-frontend migrate seed test backend-dev frontend-dev

setup-backend:
	cd backend && python -m venv .venv && .venv\Scripts\python -m pip install --upgrade pip && .venv\Scripts\python -m pip install -r requirements.txt

migrate:
	cd backend && alembic upgrade head

seed:
	cd backend && python -m app.db.seed

test:
	cd backend && python -m pytest

backend-dev:
	cd backend && uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

setup-frontend:
	cd frontend && npm install

frontend-dev:
	cd frontend && npm run dev

