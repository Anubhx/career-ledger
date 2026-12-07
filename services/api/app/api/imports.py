import json
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.schemas.career import ImportCommitIn, ImportCommitOut, ImportPreviewOut
from app.services.importer import commit_import, preview_json_import

router = APIRouter(prefix="/api/imports", tags=["imports"])
DbSession = Annotated[Session, Depends(get_db)]


@router.post("/preview", response_model=ImportPreviewOut)
async def preview_import(
    file: Annotated[UploadFile, File(...)],
    db: DbSession,
) -> ImportPreviewOut:
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    try:
        json.loads(raw_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid JSON file: {exc}") from exc

    return preview_json_import(
        db=db,
        raw_bytes=raw_bytes,
        filename=file.filename or "profile.json",
    )


@router.post("/commit", response_model=ImportCommitOut)
def commit_import_route(
    payload: ImportCommitIn,
    db: DbSession,
) -> ImportCommitOut:
    return commit_import(
        db=db,
        staged_file=payload.staged_file,
        decisions=payload.decisions,
    )
