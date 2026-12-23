from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse

from app.api.applications import router as applications_router
from app.api.automation import router as automation_router
from app.api.facts import router as facts_router
from app.api.imports import router as imports_router
from app.api.jobs import router as jobs_router
from app.api.matches import router as matches_router
from app.api.ops import router as ops_router
from app.api.profiles import router as profiles_router
from app.api.resumes import router as resumes_router
from app.core.config import REPO_ROOT, settings
from app.core.db import check_db_connection
from app.demo import BLOCKED_PREFIXES, seed_demo_data

if settings.demo_mode:
    seed_demo_data(REPO_ROOT)

app = FastAPI(
    title="Career Ledger API",
    version="0.1.0",
    description="Local-first, evidence-grounded career operations API.",
)

WEB_ORIGINS = [
    f"http://localhost:{settings.web_port}",
    f"http://127.0.0.1:{settings.web_port}",
    *[o.strip() for o in settings.web_origins.split(",") if o.strip()],
]


@app.middleware("http")
async def limit_demo(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    if settings.demo_mode and request.url.path.startswith(BLOCKED_PREFIXES):
        return JSONResponse({"detail": "This is switched off in the demo."}, status_code=403)
    return await call_next(request)


@app.middleware("http")
async def refuse_foreign_writes(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    """CORS only hides the reply: another site's POST would still run. Browsers always send
    Origin on such a request, so refuse any that is not the app or this API itself."""
    origin = request.headers.get("origin")
    own = f"{request.url.scheme}://{request.headers.get('host')}"
    if request.method not in {"GET", "HEAD", "OPTIONS"} and origin not in {None, own, *WEB_ORIGINS}:
        return JSONResponse({"detail": "Origin not allowed."}, status_code=403)
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=WEB_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=[h.strip() for h in settings.allowed_hosts.split(",") if h.strip()],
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
