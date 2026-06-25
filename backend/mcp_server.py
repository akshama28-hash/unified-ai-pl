import logging
import os
from pathlib import Path
import sys

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from agents import Agent, Runner
from agents.mcp import MCPServerStdio

ENV_FILE = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(ENV_FILE, override=True)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

app = FastAPI()

MAIN_BACKEND_URL = os.getenv("MAIN_BACKEND_URL", "http://localhost:8000").rstrip("/")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")


def _uvx_command() -> str:
    uvx_name = "uvx.exe" if os.name == "nt" else "uvx"
    uvx_path = Path(sys.executable).with_name(uvx_name)
    return str(uvx_path) if uvx_path.exists() else "uvx"


class AskRequest(BaseModel):
    question: str
    local_context: str = ""
    source_types: list[str] = []


def _build_combined_mcp_server(jira_source: dict | None, confluence_source: dict | None) -> MCPServerStdio:
    """One mcp-atlassian process handling both Jira and Confluence."""
    args = ["mcp-atlassian"]

    if jira_source:
        creds = jira_source.get("credentials", {})
        base_url = jira_source["base_url"].rstrip("/")
        args += ["--jira-url", base_url, "--jira-username", creds["email"], "--jira-token", creds["api_token"]]

    if confluence_source:
        creds = confluence_source.get("credentials", {})
        base_url = confluence_source["base_url"].rstrip("/")
        if "/wiki" in base_url:
            base_url = base_url[: base_url.find("/wiki")]
        args += ["--confluence-url", base_url, "--confluence-username", creds["email"], "--confluence-token", creds["api_token"]]

    env = {k: v for k, v in os.environ.items() if v is not None}
    return MCPServerStdio(
        params={"command": _uvx_command(), "args": args, "env": env},
        client_session_timeout_seconds=120,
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



async def ask_hybrid_agent(question: str, local_context: str, source_types: list[str] | None = None) -> dict:
    sources = await _load_sources()
    allowed_source_types = set(source_types or [])
    valid = [
        s for s in sources
        if s.get("is_enabled")
        and s.get("credentials", {}).get("email", "")
        and s.get("credentials", {}).get("api_token", "")
        and (not allowed_source_types or s.get("type") in allowed_source_types)
    ]

    # Pick the first valid source of each type
    jira_source = next((s for s in valid if s["type"] == "jira"), None)
    confluence_source = next((s for s in valid if s["type"] == "confluence"), None)

    logger.info("[ask] jira=%s confluence=%s",
        jira_source["name"] if jira_source else None,
        confluence_source["name"] if confluence_source else None)

    if not jira_source and not confluence_source:
        return {"answer": "No sources are configured. Please add Jira or Confluence sources in the Admin panel.", "confluence_context": ""}

    jira_base = jira_source["base_url"].rstrip("/") if jira_source else ""
    project_key = jira_source.get("credentials", {}).get("project_key", "") if jira_source else ""
    jql = f'project = {project_key} ORDER BY updated DESC' if project_key else 'ORDER BY updated DESC'

    space_key = confluence_source.get("credentials", {}).get("space_key", "") if confluence_source else ""
    conf_name = confluence_source["name"] if confluence_source else "none configured"
    # Build CQL so the agent always searches the right space
    def _conf_cql(keywords: str) -> str:
        if space_key:
            return f'space = "{space_key}" AND text ~ "{keywords}" ORDER BY lastmodified DESC'
        return f'text ~ "{keywords}" ORDER BY lastmodified DESC'

    combined_server = _build_combined_mcp_server(jira_source, confluence_source)

    async with combined_server:
        agent = Agent(
            name="KT Hybrid Agentic RAG Assistant",
            model="gpt-4o",
            instructions=f"""
You are a Knowledge Transfer assistant with live access to Jira and Confluence.

Jira base URL: {jira_base}
Confluence space key: {space_key or 'all spaces'}

RULES:
- Only call tools for configured sources.
- For jira_search use JQL: {jql}
- For confluence_search always use CQL query format: {_conf_cql('<keywords from question>')}
  Replace <keywords from question> with actual keywords extracted from the user question.
  Example: if question is about "account deletion", use CQL: {_conf_cql('account deletion')}
- If confluence_search returns no results, retry with a single broader keyword.
- Always include the full page URL from the search results — never construct URLs yourself.
- Never invent issue keys, summaries, or page titles.
- If tools return results, summarise them — never say you could not find information.
""",
            mcp_servers=[combined_server],
        )

        # Extract keywords for the initial confluence search hint
        import re
        stop_words = {"is", "it", "to", "the", "a", "an", "and", "or", "in", "on", "at", "for", "of", "my", "can", "i", "according"}
        keywords = " ".join(w for w in re.sub(r"[^\w\s]", "", question.lower()).split() if w not in stop_words)[:60]

        prompt = f"""Question: {question}

Local context: {local_context if local_context.strip() else 'None.'}

Mandatory steps — do all before answering:
1. Call jira_search with JQL: {jql}
2. Call confluence_get_space_page_tree with space_key="{space_key}" to get ALL pages in the space.
3. From the page tree, identify pages whose title or content is relevant to the question.
4. For relevant pages, call confluence_get_page to read the full content.
5. Also call confluence_search with CQL: {_conf_cql(keywords)} to catch any pages outside the main space.
6. Synthesise all results into a direct answer.

Format your response as:
Answer: <direct answer to the question based on what the sources say>
Jira Issues:
- <KEY>: <summary> (<status>) — {jira_base}/browse/<KEY>
Confluence Pages:
- [<exact page title from results>](<exact url from results>)
"""
        prompt = f"""Question: {question}

Local context: {local_context if local_context.strip() else 'None.'}

Fast lookup steps:
1. If Jira is configured, call jira_search with JQL: {jql}
2. If Confluence is configured, call confluence_search with CQL: {_conf_cql(keywords)}
3. Read at most the top 3 relevant returned pages or issues when a read tool is available.
4. Synthesize the results into a direct answer.

Format your response as:
Answer: <direct answer to the question based on what the sources say>
Jira Issues:
- <KEY>: <summary> (<status>) - {jira_base}/browse/<KEY>
Confluence Pages:
- [<exact page title from results>](<exact url from results>)
"""
        result = await Runner.run(agent, prompt, max_turns=10)
        logger.info("[ask] final answer length=%d", len(result.final_output))
        return {"answer": result.final_output, "confluence_context": result.final_output}


@app.on_event("startup")
async def on_startup():
    sources = await _load_sources()
    valid = [s for s in sources if s.get("is_enabled") and s.get("credentials", {}).get("email")]
    logger.info("[startup] %d total sources, %d with credentials", len(sources), len(valid))
    for s in valid:
        logger.info("  [%s] type=%s", s["name"], s["type"])


@app.post("/ask")
async def ask_endpoint(payload: AskRequest):
    try:
        result = await ask_hybrid_agent(
            question=payload.question,
            local_context=payload.local_context,
            source_types=payload.source_types,
        )
        logger.info("[ask] final answer length=%d", len(result.get("answer", "")))
        return result
    except Exception as exc:
        logger.error("[ask] ask_hybrid_agent raised: %s", exc, exc_info=True)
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
        mcp = MCPServerStdio(params={"command": _uvx_command(), "args": args, "env": env}, client_session_timeout_seconds=90)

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


@app.get("/debug")
async def debug_endpoint():
    """Shows exactly what sources are loaded and whether credentials are present."""
    sources = await _load_sources()
    enabled = [s for s in sources if s.get("is_enabled")]
    return {
        "total_sources": len(sources),
        "enabled_sources": len(enabled),
        "sources": [
            {
                "name": s["name"],
                "type": s["type"],
                "base_url": s["base_url"],
                "email": s.get("credentials", {}).get("email", ""),
                "token_set": bool(s.get("credentials", {}).get("api_token", "")),
                "is_enabled": s.get("is_enabled"),
            }
            for s in sources
        ],
    }


@app.get("/health")
async def health():
    return {"status": "ok"}
