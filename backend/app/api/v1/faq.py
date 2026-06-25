import asyncio
import json
import os
import re

from agents import Agent, Runner
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models.knowledge import Document, Source
from app.models.user import User
from app.schemas.common import ApiResponse

router = APIRouter(prefix="/faq", tags=["faq"])

DEFAULT_QUESTIONS = [
    "What Jira issues are currently blocking the release?",
    "Summarize the latest Confluence page about onboarding.",
    "Which project risks were mentioned most recently?",
    "What decisions were recorded for the current sprint?",
    "Find setup instructions for the Unified AI Platform.",
    "What open Jira tickets mention authentication?",
    "Which Confluence pages discuss deployment or rollback?",
    "Summarize recent support issues by priority.",
]


@router.get("/questions", response_model=ApiResponse[dict])
async def faq_questions(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    sources = (await db.execute(select(Source).where(Source.is_enabled == True).order_by(Source.created_at.desc()))).scalars().all()
    documents = []
    if sources:
        documents = (
            await db.execute(
                select(Document)
                .where(Document.source_id.in_([source.id for source in sources]))
                .order_by(Document.indexed_at.desc().nullslast(), Document.created_at.desc())
                .limit(40)
            )
        ).scalars().all()

    fallback = _fallback_questions(sources, documents)
    questions = await _generate_questions_with_agent(sources, documents, fallback)
    return ApiResponse(data={"questions": questions, "source_count": len(sources), "document_count": len(documents)})


async def _generate_questions_with_agent(sources: list[Source], documents: list[Document], fallback: list[str]) -> list[str]:
    if not settings.openai_api_key or not sources:
        return fallback

    os.environ.setdefault("OPENAI_API_KEY", settings.openai_api_key)
    context = _build_source_context(sources, documents)
    agent = Agent(
        name="Source-aware FAQ Question Generator",
        model=settings.openai_model,
        instructions=(
            "Generate useful FAQ starter questions for an enterprise knowledge assistant. "
            "Questions must be grounded in the provided Jira and Confluence source metadata. "
            "Return JSON only with this shape: {\"questions\": [\"...\"]}. "
            "Produce exactly 8 concise questions. Do not invent source names, issue keys, or page titles."
        ),
    )
    prompt = f"""Sources and indexed content:
{context}

Return 8 questions that users can click to ask the assistant."""
    try:
        result = await asyncio.wait_for(Runner.run(agent, prompt, max_turns=2), timeout=25)
        parsed = _parse_questions(result.final_output)
        return parsed or fallback
    except Exception:
        return fallback


def _build_source_context(sources: list[Source], documents: list[Document]) -> str:
    source_lines = [
        f"- Source: {source.name} | type={source.type} | url={source.base_url} | enabled={source.is_enabled}"
        for source in sources
    ]
    document_lines = []
    for doc in documents[:30]:
        snippet = re.sub(r"\s+", " ", doc.content or "").strip()[:260]
        document_lines.append(f"- {doc.source_type}: {doc.title} | {doc.url} | {snippet}")
    return "\n".join(["Configured sources:", *source_lines, "", "Indexed documents:", *document_lines])


def _parse_questions(text: str) -> list[str]:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    json_start = cleaned.find("{")
    json_end = cleaned.rfind("}")
    if json_start >= 0 and json_end > json_start:
        cleaned_json = cleaned[json_start:json_end + 1]
    else:
        cleaned_json = cleaned
    try:
        data = json.loads(cleaned_json)
        raw = data.get("questions", []) if isinstance(data, dict) else data
    except json.JSONDecodeError:
        raw = [
            re.sub(r"^[-*\d.\)\s]+", "", line).strip()
            for line in cleaned.splitlines()
        ]
    questions = []
    seen = set()
    for item in raw:
        question = str(item).strip().strip('"')
        if not question or question in {"```json", "```", "{", "}", "[", "]"} or question.startswith('"questions"'):
            continue
        if not question.endswith("?"):
            question = f"{question}?"
        key = question.lower()
        if key not in seen:
            seen.add(key)
            questions.append(question[:240])
    return questions[:8]


def _fallback_questions(sources: list[Source], documents: list[Document]) -> list[str]:
    if not sources:
        return DEFAULT_QUESTIONS

    questions: list[str] = []
    source_types = {source.type for source in sources}
    if "confluence" in source_types:
        questions.extend([
            "Summarize the latest Confluence page.",
            "Which Confluence pages were updated most recently?",
            "Find Confluence pages that explain setup or onboarding.",
        ])
    if "jira" in source_types:
        questions.extend([
            "What Jira issues are currently open?",
            "Which Jira tickets mention authentication or access?",
            "Summarize Jira issues by status and priority.",
        ])

    for doc in documents[:6]:
        title = re.sub(r"\s+", " ", doc.title).strip()
        if title:
            questions.append(f"What does {title} say?")
    questions.extend(DEFAULT_QUESTIONS)

    deduped: list[str] = []
    seen = set()
    for question in questions:
        key = question.lower()
        if key not in seen:
            seen.add(key)
            deduped.append(question)
    return deduped[:8]
