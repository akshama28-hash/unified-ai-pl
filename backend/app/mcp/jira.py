from typing import Any

from app.mcp.base import MCPClient


class JiraMCPClient(MCPClient):
    async def search(self, query: str, limit: int = 10) -> list[dict[str, Any]]:
        result = await self.call_tool("jira_search", {"query": query, "limit": limit})
        return self._normalize_list_response(result)

    async def read(self, identifier: str) -> dict[str, Any]:
        result = await self.call_tool("jira_read", {"id": identifier})
        items = self._normalize_list_response(result)
        return items[0] if items else {}

    def _normalize_list_response(self, result: Any) -> list[dict[str, Any]]:
        if result is None:
            return []
        if isinstance(result, list):
            return [item for item in result if isinstance(item, dict)]
        if isinstance(result, dict):
            for key in ("content", "results", "issues", "documents"):
                val = result.get(key)
                if isinstance(val, list):
                    items = [item for item in val if isinstance(item, dict)]
                    if items:
                        return items
            return [result]
        return []

