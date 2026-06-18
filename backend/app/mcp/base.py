import asyncio
from abc import ABC, abstractmethod
from typing import Any

import httpx

from app.core.config import settings


class MCPError(RuntimeError):
    pass


class MCPClient(ABC):
    def __init__(self, server_url: str, timeout_seconds: int | None = None, max_retries: int | None = None) -> None:
        self.server_url = server_url.rstrip("/")
        self.timeout_seconds = timeout_seconds or settings.mcp_timeout_seconds
        self.max_retries = max_retries if max_retries is not None else settings.mcp_max_retries

    async def call_tool(self, tool_name: str, arguments: dict[str, Any]) -> Any:
        payload = {"jsonrpc": "2.0", "id": tool_name, "method": "tools/call", "params": {"name": tool_name, "arguments": arguments}}
        last_error: Exception | None = None
        for attempt in range(self.max_retries + 1):
            try:
                async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                    response = await client.post(self.server_url, json=payload)
                    response.raise_for_status()
                    body = response.json()
                    if "error" in body:
                        raise MCPError(str(body["error"]))
                    return body.get("result", body)
            except (httpx.HTTPError, MCPError) as exc:
                last_error = exc
                if attempt < self.max_retries:
                    await asyncio.sleep(0.3 * (attempt + 1))
        raise MCPError(f"MCP call failed for {tool_name}: {last_error}")

    @abstractmethod
    async def search(self, query: str, limit: int = 10) -> list[dict[str, Any]]:
        raise NotImplementedError

    @abstractmethod
    async def read(self, identifier: str) -> dict[str, Any]:
        raise NotImplementedError

