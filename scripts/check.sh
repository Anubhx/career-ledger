#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "==> Backend: ruff check"
"$ROOT_DIR/services/api/.venv/bin/ruff" check "$ROOT_DIR/services/api"

echo "==> Backend: ruff format --check"
"$ROOT_DIR/services/api/.venv/bin/ruff" format --check "$ROOT_DIR/services/api"

echo "==> Backend: mypy"
(cd "$ROOT_DIR/services/api" && .venv/bin/mypy app tests)

echo "==> Backend: pytest"
(cd "$ROOT_DIR/services/api" && .venv/bin/pytest)

echo "==> Frontend: eslint"
(cd "$ROOT_DIR/apps/web" && npm run lint)

echo "==> Frontend: typecheck"
(cd "$ROOT_DIR/apps/web" && npm run typecheck)

echo "All checks passed."
