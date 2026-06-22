import os
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from agents import Agent, Runner
from agents.mcp import MCPServerStdio

load_dotenv(override=True)

app = FastAPI()

MAIN_BACKEND_URL = os.getenv("MAIN_BACKEND_URL", "http://localhost:8000").rstrip("/")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")


class AskRequest(BaseModel):
    question: str
    local_context: str = ""


def _build_mcp_server(source: dict) -> MCPServerStdio:
    """Build one MCPServerStdio for a single source row."""
    creds = source.get("credentials", {})
    base_url = source["base_url"].rstrip("/")
    source_type = source["type"]
    email = creds.get("email", "")
    api_token = creds.get("api_token", "")

    # Strip /wiki suffix for Confluence
    if "/wiki" in base_url:
        base_url = base_url[: base_url.find("/wiki")]

    args = ["mcp-atlassian"]
    if source_type == "confluence":
        args += [
            "--confluence-url", base_url,
            "--confluence-username", email,
            "--confluence-token", api_token,
        ]
    else:  # jira
        args += [
            "--jira-url", base_url,
            "--jira-username", email,
            "--jira-token", api_token,
        ]

    env = {k: v for k, v in os.environ.items() if v is not None}
    return MCPServerStdio(
        params={"command": "uvx", "args": args, "env": env},
        client_session_timeout_seconds=90,
        cache_tools_list=True,
    )


async def _load_sources() -> list[dict]:
    """Fetch all enabled sources from the main backend internal endpoint."""
    import httpx
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(f"{MAIN_BACKEND_URL}/api/v1/sources/internal")
            resp.raise_for_status()
            return resp.json().get("data", {}).get("items", [])
    except Exception as exc:
        print(f"[WARN] Could not load sources from backend: {exc}")
        return []


def _build_jql_instructions(sources: list[dict]) -> str:
    jira_sources = [s for s in sources if s["type"] == "jira" and s.get("is_enabled")]
    if not jira_sources:
        return "No Jira sources configured."
    lines = []
    for s in jira_sources:
        project_key = s.get("credentials", {}).get("project_key", "")
        base_url = s["base_url"].rstrip("/")
        if project_key:
            lines.append(
                f"- Source '{s['name']}' ({base_url}): "
                f"use JQL: project = {project_key} AND status in (\"In Progress\", \"To Do\", \"Open\") ORDER BY priority DESC"
            )
        else:
            lines.append(f"- Source '{s['name']}' ({base_url}): use JQL: status in (\"In Progress\", \"To Do\", \"Open\") ORDER BY priority DESC")
    return "\n".join(lines)


def _build_jql_prompt_steps(sources: list[dict]) -> str:
    jira_sources = [s for s in sources if s["type"] == "jira" and s.get("is_enabled")]
    steps = []
    for i, s in enumerate(jira_sources, 1):
        project_key = s.get("credentials", {}).get("project_key", "")
        base_url = s["base_url"].rstrip("/")
        jql = (
            f'project = {project_key} AND status in ("In Progress", "To Do", "Open") ORDER BY priority DESC'
            if project_key
            else 'status in ("In Progress", "To Do", "Open") ORDER BY priority DESC'
        )
        steps.append(f"{i}. Call jira_search on '{s['name']}' ({base_url}) with JQL: {jql}")
    return "\n".join(steps) if steps else "No Jira sources available."


async def debug_mcp_tools(sources: list[dict]):
    print("=== Available MCP tools per source ===")
    for source in sources:
        if not source.get("is_enabled"):
            continue
        try:
            async with _build_mcp_server(source) as mcp:
                tools = await mcp.list_tools()
                print(f"  [{source['name']}] {len(tools)} tools: {[t.name for t in tools[:5]]}{'...' if len(tools) > 5 else ''}")
        except Exception as exc:
            print(f"  [{source['name']}] FAILED: {exc}")
    print("======================================")


async def ask_hybrid_agent(question: str, local_context: str) -> dict:
    sources = await _load_sources()
    enabled = [s for s in sources if s.get("is_enabled")]

    if not enabled:
        return {"answer": "No sources are configured. Please add Jira or Confluence sources in the Admin panel.", "confluence_context": ""}

    mcp_servers = [_build_mcp_server(s) for s in enabled]
    jql_instructions = _build_jql_instructions(enabled)
    jql_steps = _build_jql_prompt_steps(enabled)

    confluence_sources = [s for s in enabled if s["type"] == "confluence"]
    conf_keywords = ", ".join(s["name"] for s in confluence_sources) if confluence_sources else "none configured"

    async with contextlib_asynccontextmanager(mcp_servers) as active_servers:
        agent = Agent(
            name="KT Hybrid Agentic RAG Assistant",
            model="gpt-4o",
            instructions=f"""
You are a Knowledge Transfer assistant with access to live Jira and Confluence sources.

=== JIRA SOURCES ===
{jql_instructions}

For each Jira source, ALWAYS call jira_search. Never skip it.
If the first JQL returns nothing, retry with: ORDER BY updated DESC (no status filter).
Always include the full browse URL for each issue: <base_url>/browse/<KEY>
Never invent issue keys or URLs.

=== CONFLUENCE SOURCES ===
Configured: {conf_keywords}
Call confluence_search with keywords from the question for each Confluence source.
Include page title and full URL from MCP results only.

=== RULES ===
- Always call both jira_search AND confluence_search before answering.
- Combine all results into one coherent answer.
- Label each piece of information with its source name.
""",
            mcp_servers=active_servers,
        )

        prompt = f"""
Question: {question}

Local context: {local_context if local_context.strip() else "None."}

Mandatory steps — execute all:
{jql_steps}
{len([s for s in enabled if s['type'] == 'jira']) + 1}. Call confluence_search with keywords from the question for each Confluence source.
{len(enabled) + 1}. Combine all findings with local context and return.

Format:
Answer: <combined answer>
Jira Issues:
- <KEY>: <summary> (<status>) — <base_url>/browse/<KEY>
Confluence URLs:
- [<page title>](<full page url>)
"""
        result = await Runner.run(agent, prompt, max_turns=10)
        return {
            "answer": result.final_output,
            "confluence_context": result.final_output,
        }


# Context manager helper to open multiple MCP servers simultaneously
from contextlib import asynccontextmanager as contextlib_asynccontextmanager
from contextlib import AsyncExitStack


@contextlib_asynccontextmanager
async def contextlib_asynccontextmanager(mcp_servers: list[MCPServerStdio]):
    async with AsyncExitStack() as stack:
        active = [await stack.enter_async_context(s) for s in mcp_servers]
        yield active


@app.on_event("startup")
async def on_startup():
    sources = await _load_sources()
    if sources:
        await debug_mcp_tools(sources)
    else:
        print("[WARN] No sources loaded at startup — add sources via Admin panel")


@app.post("/ask")
async def ask_endpoint(payload: AskRequest):
    try:
        return await ask_hybrid_agent(
            question=payload.question,
            local_context=payload.local_context,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/sync")
async def sync_endpoint(payload: dict):
    """Called by the main backend indexer to fetch documents for a source."""
    try:
        source_type = payload["type"]
        base_url = payload["base_url"].rstrip("/")
        if "/wiki" in base_url:
            base_url = base_url[: base_url.find("/wiki")]
        creds = payload.get("credentials", {})
        email = creds.get("email", "")
        api_token = creds.get("api_token", "")
        project_key = creds.get("project_key", "")
        space_key = creds.get("space_key", "")
        limit = int(payload.get("limit", 50))

        if source_type == "jira":
            args = ["mcp-atlassian", "--jira-url", base_url, "--jira-username", email, "--jira-token", api_token]
        else:
            args = ["mcp-atlassian", "--confluence-url", base_url, "--confluence-username", email, "--confluence-token", api_token]

        env = {k: v for k, v in os.environ.items() if v is not None}
        mcp = MCPServerStdio(params={"command": "uvx", "args": args, "env": env}, client_session_timeout_seconds=90)

        async with mcp:
            if source_type == "jira":
                jql = f'project = {project_key} ORDER BY updated DESC' if project_key else 'issueType in standardIssueTypes() ORDER BY updated DESC'
                result = await mcp.call_tool("jira_search", {"jql": jql, "limit": limit})
            else:
                query = space_key if space_key else ""
                result = await mcp.call_tool("confluence_search", {"query": query, "limit": limit})

        raw_repr = repr(result)[:3000]
        print(f"[sync/{source_type}] raw type={type(result).__name__} repr={raw_repr}")
        items = _extract_result_items(result)
        print(f"[sync/{source_type}] extracted {len(items)} items")
        return {"items": items, "debug_raw": raw_repr}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


def _extract_result_items(result) -> list[dict]:
    import json
    if result is None:
        return []
    # Unwrap CallToolResult — actual data is in .content list of TextContent
    if hasattr(result, "content"):
        result = result.content
    if isinstance(result, list):
        out = []
        for item in result:
            text = getattr(item, "text", None)
            if text:
                try:
                    parsed = json.loads(text)
                    if isinstance(parsed, list):
                        out.extend(i for i in parsed if isinstance(i, dict))
                    elif isinstance(parsed, dict):
                        for key in ("issues", "results", "pages", "content", "documents", "data"):
                            val = parsed.get(key)
                            if isinstance(val, list) and val:
                                out.extend(i for i in val if isinstance(i, dict))
                                break
                        else:
                            out.append(parsed)
                except (json.JSONDecodeError, TypeError):
                    if text.strip():
                        out.append({"content": text, "title": "Synced content", "id": text[:64]})
            elif isinstance(item, dict):
                out.append(item)
        return out
    if isinstance(result, dict):
        for key in ("issues", "results", "pages", "content", "documents", "data"):
            val = result.get(key)
            if isinstance(val, list) and val:
                return [i for i in val if isinstance(i, dict)]
        return [result]
    return []


@app.get("/health")
async def health():
    return {"status": "ok"}
