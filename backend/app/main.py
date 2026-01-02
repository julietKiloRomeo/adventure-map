from __future__ import annotations

import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pathlib import Path

from .routes import api
from .storage import ensure_dirs


def create_app() -> FastAPI:
    ensure_dirs()
    app = FastAPI(title="Adventure Map API")

    # CORS for local dev (Vite default: 5173)
    origins = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "*",
    ]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/healthz", response_class=PlainTextResponse)
    def healthz() -> str:
        return "ok"

    app.include_router(api)

    # Serve built frontend (Vite) if present
    static_dir = os.environ.get("STATIC_DIR") or str(Path(__file__).resolve().parents[2] / "dist")
    try:
        if Path(static_dir).exists():
            app.mount("/", StaticFiles(directory=static_dir, html=True), name="static")
    except Exception:
        # If mounting fails, continue serving API only
        pass
    return app


app = create_app()
