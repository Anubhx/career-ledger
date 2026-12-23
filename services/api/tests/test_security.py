from collections.abc import Generator
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api import automation
from app.core.config import settings
from app.core.db import Base, get_db
from app.main import app
from app.models.application import Application, ApplicationAnswer
from app.models.career import CareerFact
from app.models.job import Job
from app.schemas.resume import (
    ExperienceSection,
    ResumeClaimItem,
    ResumeHeader,
    StructuredResumePlan,
)
from app.services import ai_router
from app.services.claim_validator import unsupported_terms
from app.services.resume_rewriter import _apply_selection_and_rewrites

FACT = "Built REST APIs with FastAPI and SQLite for a transit scheduling tool."


@pytest.fixture()
def client_and_db() -> Generator[tuple[TestClient, sessionmaker[Session]], None, None]:
    engine = create_engine(
        "sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    maker = sessionmaker(autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override() -> Generator[Session, None, None]:
        db = maker()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override
    with TestClient(app) as client:
        yield client, maker
    app.dependency_overrides.clear()


def test_unknown_host_is_refused(client_and_db: tuple[TestClient, sessionmaker[Session]]) -> None:
    client, _ = client_and_db
    assert client.get("/health", headers={"Host": "attacker.example"}).status_code == 400
    assert client.get("/health", headers={"Host": "127.0.0.1:8000"}).status_code == 200


def test_writes_from_other_sites_are_refused(
    client_and_db: tuple[TestClient, sessionmaker[Session]],
) -> None:
    client, _ = client_and_db
    for origin in ("https://evil.example", "null"):
        response = client.post("/api/ops/worker/pause", headers={"Origin": origin})
        assert response.status_code == 403
    own = f"http://localhost:{settings.web_port}"
    assert client.post("/api/ops/worker/resume", headers={"Origin": own}).status_code == 200
    assert client.post("/api/ops/worker/resume").status_code == 200


def test_gemini_key_is_sent_in_a_header(monkeypatch: pytest.MonkeyPatch) -> None:
    seen: dict[str, Any] = {}

    def post(self: httpx.Client, url: str, **kwargs: Any) -> httpx.Response:
        seen["url"], seen["headers"] = url, kwargs.get("headers", {})
        return httpx.Response(429, request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx.Client, "post", post)
    monkeypatch.setattr(settings, "gemini_api_keys", "")
    monkeypatch.setattr(settings, "gemini_api_key", "test-key-not-real")
    monkeypatch.setattr(settings, "gemini_model", "test-model")
    monkeypatch.setattr(ai_router, "_KEY_COOLDOWN_UNTIL", {})
    ai_router.call_gemini_json("hi")
    assert "test-key-not-real" not in seen["url"]
    assert seen["headers"]["x-goog-api-key"] == "test-key-not-real"


@pytest.mark.parametrize(
    "claim",
    [
        "Led a company-wide Kubernetes migration and managed a team of engineers at Google.",
        "Built REST APIs with FastAPI and Kafka.",
        "Managed a transit scheduling tool.",
    ],
)
def test_invented_words_are_found(claim: str) -> None:
    assert unsupported_terms(claim, FACT)


@pytest.mark.parametrize(
    "claim",
    [FACT, "Built a transit scheduling tool using FastAPI, SQLite and REST APIs."],
)
def test_tightened_wording_is_allowed(claim: str) -> None:
    assert not unsupported_terms(claim, FACT)


def test_invented_rewrite_keeps_the_original_line() -> None:
    bullet = ResumeClaimItem(text=FACT, source_fact_ids=[1], source_paths=["p"])
    plan = StructuredResumePlan(
        header=ResumeHeader(name="Ada", source_fact_ids=[1]),
        experience=[ExperienceSection(company="", role="", bullets=[bullet], source_fact_ids=[1])],
    )
    fact = CareerFact(id=1, value=FACT)
    out = _apply_selection_and_rewrites(
        plan, {"bullets": [{"id": "exp_0_0", "text": "Led a Kubernetes migration."}]}, {1: fact}
    )
    assert out.experience[0].bullets[0].text == FACT


def test_submit_needs_an_approved_application(
    client_and_db: tuple[TestClient, sessionmaker[Session]], monkeypatch: pytest.MonkeyPatch
) -> None:
    client, maker = client_and_db
    url = "http://127.0.0.1:9/form.html"
    calls: list[bool] = []

    def fake_fill(**kwargs: Any) -> Any:
        calls.append(kwargs["submit_approved"])
        return {
            "run_id": 1,
            "adapter": "x",
            "policy_status": "allowed",
            "result": "ok",
            "handoff_required": False,
            "notes": [],
        }

    monkeypatch.setattr(automation, "run_browser_fill", fake_fill)
    with maker() as db:
        job = Job(
            canonical_url=url,
            source="manual_url",
            company="Acme",
            title="Dev",
            location="Remote",
            description="x",
            dedupe_key="acme-dev",
        )
        db.add(job)
        db.flush()
        application = Application(job_id=job.id, status="PREPARING")
        db.add(application)
        db.flush()
        db.add(
            ApplicationAnswer(
                application_id=application.id,
                question="Why?",
                field_class="screening_question",
                answer="Because.",
                user_approved=True,
            )
        )
        db.commit()
        app_id = application.id

    body: dict[str, Any] = {"url": url, "profile": {}, "answers": {}, "submit_approved": True}
    assert client.post("/api/automation/fill", json=body).status_code == 403
    body["application_id"] = app_id
    assert client.post("/api/automation/fill", json=body).status_code == 403

    with maker() as db:
        db.get_one(Application, app_id).status = "READY_FOR_REVIEW"
        db.commit()
    changed = {**body, "answers": {"why": {"answer": "Something else", "user_approved": True}}}
    assert client.post("/api/automation/fill", json=changed).status_code == 403
    assert client.post("/api/automation/fill", json={**body, "url": url + "x"}).status_code == 403
    assert client.post("/api/automation/fill", json=body).status_code == 200
    assert calls == [True]
