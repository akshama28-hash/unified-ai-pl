# Unified AI Platform

The Unified AI Platform is an internal enterprise knowledge assistant that enables business users and administrators to search and ask natural-language questions across Confluence and Jira. The platform uses Retrieval-Augmented Generation (RAG) to ground generated answers in indexed enterprise content and returns citations to source documents, pages, issues or files. The backend is standardized on Python FastAPI, while authentication for the current implementation is JWT-based with role-based access control.

## What Is Included

- React + JavaScript + Tailwind web interface for standard users and administrators. 
- Python FastAPI backend services with modular routers and service-layer separation. 
- JWT authentication, refresh-token handling, session management and RBAC enforcement. 
- Repository connectors for Confluence and Jira using read-only APIs. 
- Scheduled and on-demand ingestion, metadata extraction, chunking and vector indexing. 
- Global keyword search and semantic search across authorized repositories. 
- AI chat experience with RAG, follow-up context, source citations and answer history. 
- Transcript ingestion and tagging. 
- AI-generated summaries, FAQs. 
- Admin capabilities for users, roles, repositories, source sync, access configuration, AI parameters and audit/usage monitoring. 
- PostgreSQL as primary relational database with local JSON-stored embeddings for development. 

## Local Prerequisites

- Python 3.13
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
JWT_SECRET_KEY=
OPENAI_API_KEY=
MCP_SERVER_URL=http://localhost:8001
MAIN_BACKEND_URL=http://localhost:8000
```

The app can run without `OPENAI_API_KEY`; it uses deterministic local embeddings and a simple grounded fallback response for local testing.

## Start Locally

Open one PowerShell terminal for the backend:

```powershell
cd backend
.venv313\Scripts\python.exe -m alembic upgrade head
.venv313\Scripts\python.exe -m app.db.seed
.venv313\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Open a second PowerShell terminal for the MCP bridge:

```powershell
cd backend
.venv313\Scripts\python.exe -m uvicorn mcp_server:app --host 127.0.0.1 --port 8001
```

Open a third PowerShell terminal for the frontend:

```powershell
cd frontend
npm run dev
```

Open:

- Frontend: http://localhost:5173
- Backend Swagger: http://localhost:8000/docs
- MCP bridge health: http://localhost:8001/health
- Health check: http://localhost:8000/health

Seed admin credentials come from `.env`:

- Email: `admin@example.com`
- Password: `ChangeMe123!`

## Manual Commands

Backend:

```powershell
cd backend
.venv313\Scripts\python.exe -m pip install -r requirements.txt
.venv313\Scripts\python.exe -m alembic upgrade head
.venv313\Scripts\python.exe -m app.db.seed
.venv313\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

MCP bridge:

```powershell
cd backend
.venv313\Scripts\python.exe -m uvicorn mcp_server:app --host 127.0.0.1 --port 8001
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
.venv313\Scripts\python.exe -m pytest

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

The assistant retrieves top-k chunks from stored embeddings and answers only from those chunks. If no relevant content is available, the answer contract is:

> I could not find enough information in the connected sources.

When grounded content is used, the response includes citations with source type, title, URL, and snippet.
