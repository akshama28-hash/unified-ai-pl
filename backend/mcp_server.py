#!/usr/bin/env python3

import logging
import os
from typing import Any

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Confluence MCP Server")

CONFLUENCE_BASE_URL = os.getenv("CONFLUENCE_BASE_URL", "").rstrip("/")
CONFLUENCE_EMAIL = os.getenv("CONFLUENCE_EMAIL", "")
CONFLUENCE_API_TOKEN = os.getenv("CONFLUENCE_API_TOKEN", "")
CONFLUENCE_SPACE_KEY = os.getenv("CONFLUENCE_SPACE_KEY", "").strip()


def build_page_url(webui: str) -> str:
    if not webui:
        return ""

    if webui.startswith("http"):
        return webui

    return f"{CONFLUENCE_BASE_URL}{webui}"


def build_cql(query: str = "") -> str:
    parts = ["type=page"]

    if CONFLUENCE_SPACE_KEY:
        parts.append(f'space="{CONFLUENCE_SPACE_KEY}"')

    if query:
        safe_query = query.replace('"', '\\"')
        parts.append(f'text ~ "{safe_query}"')

    return " AND ".join(parts)


async def confluence_search(query: str = "", limit: int = 10) -> list[dict[str, Any]]:
    if not CONFLUENCE_BASE_URL or not CONFLUENCE_EMAIL or not CONFLUENCE_API_TOKEN:
        raise RuntimeError(
            "Missing required Confluence environment variables: "
            "CONFLUENCE_BASE_URL, CONFLUENCE_EMAIL, CONFLUENCE_API_TOKEN"
        )

    cql = build_cql(query)

    logger.info("Confluence CQL: %s", cql)

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.get(
            f"{CONFLUENCE_BASE_URL}/rest/api/content/search",
            params={
                "cql": cql,
                "limit": limit,
                "expand": "body.storage,space,version",
            },
            auth=(CONFLUENCE_EMAIL, CONFLUENCE_API_TOKEN),
        )

        response.raise_for_status()
        data = response.json()

    results = []

    for item in data.get("results", []):
        webui = item.get("_links", {}).get("webui", "")

        results.append(
            {
                "id": item.get("id"),
                "title": item.get("title"),
                "type": item.get("type"),
                "status": item.get("status"),
                "space": item.get("space", {}).get("key"),
                "url": build_page_url(webui),
                "content": item.get("body", {}).get("storage", {}).get("value", ""),
            }
        )

    return results


async def confluence_read(identifier: str) -> dict[str, Any]:
    if not identifier:
        raise ValueError("Confluence page id is required")

    if not CONFLUENCE_BASE_URL or not CONFLUENCE_EMAIL or not CONFLUENCE_API_TOKEN:
        raise RuntimeError(
            "Missing required Confluence environment variables: "
            "CONFLUENCE_BASE_URL, CONFLUENCE_EMAIL, CONFLUENCE_API_TOKEN"
        )

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.get(
            f"{CONFLUENCE_BASE_URL}/rest/api/content/{identifier}",
            params={
                "expand": "body.storage,space,version",
            },
            auth=(CONFLUENCE_EMAIL, CONFLUENCE_API_TOKEN),
        )

        response.raise_for_status()
        data = response.json()

    page_space = data.get("space", {}).get("key")

    if CONFLUENCE_SPACE_KEY and page_space != CONFLUENCE_SPACE_KEY:
        raise PermissionError(
            f"Page does not belong to configured space: {CONFLUENCE_SPACE_KEY}"
        )

    webui = data.get("_links", {}).get("webui", "")

    return {
        "id": data.get("id"),
        "title": data.get("title"),
        "type": data.get("type"),
        "status": data.get("status"),
        "space": page_space,
        "url": build_page_url(webui),
        "content": data.get("body", {}).get("storage", {}).get("value", ""),
    }


@app.post("/")
async def handle_mcp_call(request: Request):
    body = None

    try:
        body = await request.json()

        if body.get("method") != "tools/call":
            return JSONResponse(
                status_code=400,
                content={
                    "jsonrpc": "2.0",
                    "id": body.get("id"),
                    "error": {
                        "message": f"Unknown method: {body.get('method')}"
                    },
                },
            )

        params = body.get("params", {})
        tool_name = params.get("name")
        arguments = params.get("arguments", {})

        logger.info("Calling MCP tool: %s with args: %s", tool_name, arguments)

        if tool_name == "confluence_search":
            result = await confluence_search(
                query=arguments.get("query", ""),
                limit=int(arguments.get("limit", 10)),
            )

        elif tool_name == "confluence_read":
            result = await confluence_read(
                identifier=arguments.get("id", "")
            )

        else:
            return JSONResponse(
                status_code=400,
                content={
                    "jsonrpc": "2.0",
                    "id": body.get("id"),
                    "error": {
                        "message": f"Unknown tool: {tool_name}"
                    },
                },
            )

        return {
            "jsonrpc": "2.0",
            "id": body.get("id"),
            "result": {
                "results": result if isinstance(result, list) else [result]
            },
        }

    except Exception as exc:
        logger.exception("MCP call failed")

        return JSONResponse(
            status_code=500,
            content={
                "jsonrpc": "2.0",
                "id": body.get("id") if body else None,
                "error": {
                    "message": str(exc)
                },
            },
        )


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "service": "confluence-mcp",
        "space_key": CONFLUENCE_SPACE_KEY or None,
    }


@app.get("/tools")
async def tools():
    return {
        "tools": [
            {
                "name": "confluence_search",
                "description": "Search Confluence pages within configured space",
                "arguments": {
                    "query": "string",
                    "limit": "integer",
                },
            },
            {
                "name": "confluence_read",
                "description": "Read a Confluence page by id",
                "arguments": {
                    "id": "string",
                },
            },
        ]
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        app,
        host="127.0.0.1",
        port=8001,
        log_level="info",
    )