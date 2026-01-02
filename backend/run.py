import os

import uvicorn


def main() -> None:
    port = int(os.environ.get("PORT", "3000"))
    uvicorn.run(
        "backend.app.main:app",
        host="0.0.0.0",
        port=port,
        reload=os.environ.get("RELOAD", "true").lower() in {"1", "true", "yes"},
        log_level=os.environ.get("LOG_LEVEL", "info"),
    )


if __name__ == "__main__":
    main()
