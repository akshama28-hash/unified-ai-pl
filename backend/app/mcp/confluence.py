from typing import Any

from app.mcp.base import MCPClient


class ConfluenceMCPClient(MCPClient):
    async def search(self, query: str = "", limit: int = 10) -> list[dict[str, Any]]:
        result = await self.call_tool(
            "confluence_search",
            {
                "query": query or "",
                "limit": limit,
            },
        )

        return self._normalize_list_response(result)

    async def read(self, identifier: str) -> dict[str, Any]:
        result = await self.call_tool(
            "confluence_read",
            {
                "id": identifier,
            },
        )

        items = self._normalize_list_response(result)

        if not items:
            return {}

        return items[0]

    def _normalize_list_response(self, result: Any) -> list[dict[str, Any]]:
        if result is None:
            return []

        if isinstance(result, list):
            return [item for item in result if isinstance(item, dict)]

        if isinstance(result, dict):
            for key in ("results", "issues", "documents"):
                val = result.get(key)
                if isinstance(val, list):
                    items = [item for item in val if isinstance(item, dict)]
                    if items:
                        return items

            content = result.get("content")
            if isinstance(content, list):
                items = [item for item in content if isinstance(item, dict)]
                if items:
                    return items
            elif isinstance(content, dict):
                return [content]

            return [result]

        return []