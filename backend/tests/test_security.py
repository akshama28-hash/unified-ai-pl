from datetime import timedelta
from uuid import uuid4

from app.core.security import create_token, decode_token, hash_password, verify_password


def test_password_hashing_roundtrip() -> None:
    hashed = hash_password("ChangeMe123!")
    assert hashed != "ChangeMe123!"
    assert verify_password("ChangeMe123!", hashed)


def test_jwt_roundtrip() -> None:
    subject = uuid4()
    token = create_token(subject, timedelta(minutes=5), "access", {"roles": ["User"]})
    decoded = decode_token(token)
    assert decoded["sub"] == str(subject)
    assert decoded["type"] == "access"
    assert decoded["roles"] == ["User"]

