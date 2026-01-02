from __future__ import annotations

import json
import os
from datetime import datetime
from pathlib import Path
from typing import List, Optional
from uuid import uuid4

from .lod import compute_lod_tier
from .models import Adventure, AdventureSummary, ViewState


def _env(name: str, default: str) -> str:
    return os.environ.get(name, default)


DATA_DIR = Path(_env("DATA_DIR", "./data")).resolve()
ADVENTURES_DIR = DATA_DIR / "adventures"
LOG_FILE = DATA_DIR / "server.log"


def ensure_dirs() -> None:
    ADVENTURES_DIR.mkdir(parents=True, exist_ok=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    # Touch log file
    if not LOG_FILE.exists():
        LOG_FILE.touch()


def _adventure_path(adventure_id: str) -> Path:
    return ADVENTURES_DIR / f"{adventure_id}.json"


def list_adventures() -> List[AdventureSummary]:
    ensure_dirs()
    result: List[AdventureSummary] = []
    for p in sorted(ADVENTURES_DIR.glob("*.json")):
        try:
            with p.open("r", encoding="utf-8") as f:
                data = json.load(f)
            result.append(
                AdventureSummary(
                    id=data["id"],
                    name=data.get("name", "Untitled"),
                    updatedAt=datetime.fromisoformat(data["updatedAt"]) if data.get("updatedAt") else datetime.utcfromtimestamp(p.stat().st_mtime),
                )
            )
        except Exception:
            # skip corrupted entries
            continue
    # Sort by updatedAt desc
    result.sort(key=lambda x: x.updatedAt, reverse=True)
    return result


def load_adventure(adventure_id: str) -> Optional[Adventure]:
    ensure_dirs()
    p = _adventure_path(adventure_id)
    if not p.exists():
        return None
    with p.open("r", encoding="utf-8") as f:
        data = json.load(f)
    # Pydantic will validate and coerce
    adv = Adventure(**data)
    return adv


def save_adventure(doc: Adventure) -> Adventure:
    ensure_dirs()
    adv = doc.model_copy(deep=True)
    if not adv.id:
        adv.id = uuid4().hex
    adv.updatedAt = datetime.utcnow()
    if adv.view is None:
        adv.view = ViewState()
    adv.view.lod = compute_lod_tier(adv.view.scale)
    p = _adventure_path(adv.id)
    with p.open("w", encoding="utf-8") as f:
        json.dump(adv.model_dump(mode="json"), f, ensure_ascii=False)
    return adv


def delete_adventure(adventure_id: str) -> bool:
    ensure_dirs()
    p = _adventure_path(adventure_id)
    if p.exists():
        p.unlink()
        return True
    return False


def append_log(event: dict) -> None:
    ensure_dirs()
    event = {**event}
    event.setdefault("ts", datetime.utcnow().isoformat())
    with LOG_FILE.open("a", encoding="utf-8") as f:
        f.write(json.dumps(event) + "\n")
