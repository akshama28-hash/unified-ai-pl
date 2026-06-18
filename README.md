# Unified AI Platform

Private enterprise knowledge assistant built with React, TypeScript, Tailwind CSS, FastAPI, PostgreSQL, Redis, JWT auth, and configurable Confluence/Jira MCP servers.

## What Is Included

- ChatGPT-style user console with login, new chat, chat history, streaming responses, markdown rendering, citations, and feedback.
- Admin console for users, roles, MCP source configuration, Confluence/Jira setup, sync triggers, sync status, audit logs, and token usage analytics.
- FastAPI backend with JWT access/refresh tokens, bcrypt password hashing, RBAC, paginated APIs, OpenAPI/Swagger, audit logging, token usage logging, RAG orchestration, and MCP client abstraction.
- PostgreSQL schema and Alembic migration for users, roles, conversations, messages, sources, documents, chunks, JSON-stored embeddings, sync jobs, audit logs, feedback, and token usage.
- Local development scripts for Windows PowerShell.

## Local Prerequisites

- Python 3.12+
- Node.js 22+
- PostgreSQL 16+
- Redis 7+

## Database Setup

Create the local database with:

```powershell
psql -U postgres -f scripts/setup-local-db.sql
```

The default local database credentials are:

```text
Database: platform
User: platform
Password: platform
Host: localhost
Port: 5432
```

## Environment Setup

Copy the example environment file:

```powershell
Copy-Item .env.example .env
```

Edit `.env` and set:

```env
JWT_SECRET_KEY=change-this-to-a-long-random-value
OPENAI_API_KEY=
CONFLUENCE_MCP_URL=http://localhost:8101
JIRA_MCP_URL=http://localhost:8102
```

The app can run without `OPENAI_API_KEY`; it uses deterministic local embeddings and a simple grounded fallback response for local testing.

## Start Locally

Open one PowerShell terminal for the backend:

```powershell
.\scripts\start-backend.ps1
```

Open a second PowerShell terminal for the frontend:

```powershell
.\scripts\start-frontend.ps1
```

Open:

- Frontend: http://localhost:5173
- Backend Swagger: http://localhost:8000/docs
- Health check: http://localhost:8000/health

Seed admin credentials come from `.env`:

- Email: `admin@example.com`
- Password: `ChangeMe123!`

## Manual Commands

Backend:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python -m alembic upgrade head
.\.venv\Scripts\python -m app.db.seed
.\.venv\Scripts\python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Frontend:

```powershell
cd frontend
npm install
npm run dev
```

Tests:

```powershell
cd backend
.\.venv\Scripts\python -m pytest

cd ..\frontend
npm run build
```

## MCP Contract

The backend calls MCP JSON-RPC `tools/call` endpoints and expects these tools:

- Confluence: `confluence_search`, `confluence_read`
- Jira: `jira_search`, `jira_read`

Search tools should return a list under `results`, `content`, `issues`, or as the top-level list. Read tools should return document fields such as `id`, `title`, `url`, `content`, `body`, `description`, or `text`.

Configure MCP source URLs in the admin UI at http://localhost:5173/admin.

## Grounding Behavior

The assistant retrieves top-k chunks from pgvector and answers only from those chunks. If no relevant content is available, the answer contract is:

> I could not find enough information in the connected sources.

When grounded content is used, the response includes citations with source type, title, URL, and snippet.
