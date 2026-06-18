from app.rag.chunking import chunk_text
from app.rag.llm import NOT_ENOUGH


def test_chunk_text_overlaps() -> None:
    text = "a" * 3000
    chunks = chunk_text(text, chunk_size=1000, overlap=100)
    assert len(chunks) == 4
    assert chunks[0][-100:] == chunks[1][:100]


def test_not_enough_response_contract() -> None:
    assert NOT_ENOUGH == "I could not find enough information in the connected sources."

