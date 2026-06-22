from typing import Any
from app.mcp.base import MCPClient


class JiraMCPClient(MCPClient):
    async def search(self, query: str, limit: int = 10) -> list[dict[str, Any]]:
        # jira_search expects JQL, not free text.
        # If `query` is already JQL, pass it straight through.
        # If it's plain text, wrap it into a JQL text-search clause.
        jql = query if self._looks_like_jql(query) else f'text ~ "{query}"'

        result = await self.call_tool("jira_search", {"jql": jql, "limit": limit})
        return self._normalize_list_response(result)

    async def read(self, identifier: str) -> dict[str, Any]:
        result = await self.call_tool("jira_get_issue", {"issue_key": identifier})
        items = self._normalize_list_response(result)
        return items[0] if items else {}

    @staticmethod
    def _looks_like_jql(query: str) -> bool:
        # crude heuristic: JQL usually contains an operator/keyword
        jql_markers = (" = ", " != ", " in ", " AND ", " OR ", "ORDER BY")
        return any(marker in query for marker in jql_markers)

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