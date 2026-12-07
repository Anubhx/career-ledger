from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.applications import router as applications_router
from app.api.automation import router as automation_router
from app.api.facts import router as facts_router
from app.api.imports import router as imports_router
from app.api.jobs import router as jobs_router
from app.api.matches import router as matches_router
from app.api.ops import router as ops_router
from app.api.profiles import router as profiles_router
from app.api.resumes import router as resumes_router
from app.core.config import settings
from app.core.db import check_db_connection

app = FastAPI(
    title="Career Ledger API",
    version="0.1.0",
    description="Local-first, evidence-grounded career operations API.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        f"http://localhost:{settings.web_port}",
        f"http://127.0.0.1:{settings.web_port}",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(imports_router)
app.include_router(facts_router)
app.include_router(profiles_router)
app.include_router(resumes_router)
app.include_router(jobs_router)
app.include_router(matches_router)
app.include_router(applications_router)
app.include_router(automation_router)
app.include_router(ops_router)


@app.get("/health")
def health() -> dict[str, str]:
    db_ok = check_db_connection()
    return {
        "status": "ok" if db_ok else "degraded",
        "database": "ok" if db_ok else "error",
        "app": "career-ledger-api",
        "version": "0.1.0",
    }
