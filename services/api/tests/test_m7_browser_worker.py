from collections.abc import Generator
from pathlib import Path

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.db import Base
from app.workers.browser_worker import run_browser_fill

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=engine,
    )
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


def test_browser_worker_mock_form_fill_and_explicit_submit(
    db_session: Session,
    tmp_path: Path,
) -> None:
    form_url = (FIXTURES_DIR / "mock_application_form.html").as_uri()
    resume_file = tmp_path / "Ada_Lovelace_Resume.pdf"
    resume_file.write_bytes(b"%PDF-1.4\n%Mock resume\n")
    profile_dir = tmp_path / "browser-profile"

    profile = {
        "full_name": "Ada Lovelace",
        "email": "ada@example.com",
        "location": "Remote",
        "resume_path": str(resume_file),
    }
    answers = {
        "why_role": {
            "answer": "Built Python and FastAPI services.",
            "user_approved": True,
        }
    }

    # 1. Fill without submit approval -> pauses before submit, skips sensitive fields
    res_fill = run_browser_fill(
        db=db_session,
        url=form_url,
        profile=profile,
        answers=answers,
        submit_approved=False,
        headless=True,
        user_data_dir=profile_dir,
    )
    assert res_fill.result == "filled_awaiting_approval"
    assert res_fill.confirmation is None
    assert res_fill.handoff_required is True
    assert res_fill.fill_report is not None
    assert set(res_fill.fill_report.filled_fields) == {
        "full_name",
        "email",
        "location",
        "resume",
        "why_role",
    }
    for sensitive in ("salary", "work_authorized", "gender"):
        assert sensitive in res_fill.fill_report.skipped_fields
        assert sensitive in res_fill.fill_report.requires_human_fields

    # 2. Validation error when required fields are missing -> no confirmation captured
    res_err = run_browser_fill(
        db=db_session,
        url=form_url,
        profile={"full_name": "Ada Lovelace"},
        answers={},
        submit_approved=True,
        headless=True,
        user_data_dir=profile_dir,
    )
    assert res_err.confirmation is None

    # 3. Separate explicit approval with complete safe fields -> captures confirmation
    res_sub = run_browser_fill(
        db=db_session,
        url=form_url,
        profile=profile,
        answers=answers,
        submit_approved=True,
        headless=True,
        user_data_dir=profile_dir,
    )
    assert res_sub.result == "submitted"
    assert res_sub.confirmation is not None
    assert res_sub.confirmation.confirmation_ref == "MOCK-CONF-2026"


def test_browser_worker_hard_stops_on_captcha_and_unsupported_sites(
    db_session: Session,
    tmp_path: Path,
) -> None:
    captcha_url = (FIXTURES_DIR / "mock_captcha_form.html").as_uri()
    profile_dir = tmp_path / "browser-profile"

    res_cap = run_browser_fill(
        db=db_session,
        url=captcha_url,
        profile={"full_name": "Ada Lovelace"},
        answers={},
        submit_approved=True,
        headless=True,
        user_data_dir=profile_dir,
    )
    assert res_cap.result == "captcha_mfa_handoff"
    assert res_cap.error_code == "CAPTCHA_OR_MFA"
    assert res_cap.handoff_required is True
    assert res_cap.confirmation is None

    # Unsupported external site defaults to manual_only and hands off immediately
    res_ext = run_browser_fill(
        db=db_session,
        url="https://www.linkedin.com/jobs/view/123456",
        profile={"full_name": "Ada Lovelace"},
        answers={},
        submit_approved=True,
        headless=True,
        user_data_dir=profile_dir,
    )
    assert res_ext.result == "manual_handoff"
    assert res_ext.error_code == "POLICY_MANUAL_ONLY"
    assert res_ext.handoff_required is True
