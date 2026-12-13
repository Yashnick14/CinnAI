"""Translate bounded batches of UI labels, including before sign-in."""
import hashlib
import os
import re
import time
from threading import Lock
from typing import Literal

import requests
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import text

from .database import get_session
from .models import TranslationCache

router = APIRouter()
TARGETS = ("si", "ta")
_locks = {lang: Lock() for lang in TARGETS}
_retry_after = {}
_budgets = {}
# Only English UI fragments. The client keeps values, IDs and numbers on device.
_label = re.compile(r"""[A-Za-z .,!?'"’“”():;…/–—&%+#-]{2,240}""")
_scripts = {"si": re.compile(r"[\u0d80-\u0dff]"), "ta": re.compile(r"[\u0b80-\u0bff]")}


class Labels(BaseModel):
    model_config = ConfigDict(extra="forbid")
    texts: list[str] = Field(min_length=1, max_length=32)

    @field_validator("texts")
    @classmethod
    def validate_labels(cls, labels):
        for label in labels:
            if (not _label.fullmatch(label) or label != label.strip()
                    or not re.search("[a-zA-Z]{2}", label) or "://" in label):
                raise ValueError("Expected a short English label")
        return list(dict.fromkeys(labels))


def translate_missing(language, missing, key):
    """Keep the Azure key server-side and accept only plain target-language text."""
    endpoint = os.getenv("AZURE_TRANSLATOR_URL", "").strip()
    # Never send the subscription key to an arbitrary host or redirect.
    if not re.fullmatch(r"https://[a-z0-9.-]+\.cognitive\.microsofttranslator\.com/translate", endpoint):
        raise ValueError("Invalid Translator endpoint")
    result = requests.post(
        endpoint,
        params={"api-version": "3.0", "from": "en", "to": language},
        headers={"Ocp-Apim-Subscription-Key": key},
        json=[{"Text": source} for source in missing],
        timeout=(3, 8), allow_redirects=False,
    )
    if result.status_code != 200:
        raise ValueError("Translation unavailable")
    rows = result.json()
    if not isinstance(rows, list) or len(rows) != len(missing):
        raise ValueError("Incomplete translation")
    translated = {}
    for source, row in zip(missing, rows):
        item = row["translations"][0]
        value = item["text"].strip()
        if (item["to"] == language and _scripts[language].search(value)
                and len(value) <= 960 and not re.search(r"[<>{}\d]", value)):
            translated[source] = value
    return translated


def reserve(language, characters):
    """Limit public misses per language per process to 12k characters per minute."""
    now = time.monotonic()
    start, used = _budgets.get(language, (now, 0))
    if now - start >= 60:
        start, used = now, 0
    if used + characters > 12000:
        return False
    _budgets[language] = (start, used + characters)
    return True


@router.post("/translations/{language}")
def translate_labels(language: Literal["si", "ta"], body: Labels, response: Response,
                     db=Depends(get_session)):
    """Return requested labels only. Hash English keys and bound the shared cache."""
    response.headers["Cache-Control"] = "no-store"
    ids = {s: hashlib.sha256(s.encode()).hexdigest() for s in body.texts}
    with _locks[language]:
        if db.get_bind().dialect.name == "postgresql":
            db.execute(text("SELECT pg_advisory_xact_lock(721403, :lang)"),
                       {"lang": TARGETS.index(language)})
        row = db.get(TranslationCache, language)
        values = dict(row.messages.get("v2", {})) if row else {}
        missing = [s for s, digest in ids.items() if digest not in values]
        key = os.getenv("AZURE_TRANSLATOR_KEY")
        if missing and key and time.monotonic() >= _retry_after.get(language, 0):
            if not reserve(language, sum(map(len, missing))):
                raise HTTPException(429, "Please retry later.", headers={"Retry-After": "60"})
            try:
                additions = translate_missing(language, missing, key)
            except (requests.RequestException, ValueError, KeyError, IndexError, TypeError, AttributeError):
                _retry_after[language] = time.monotonic() + 30
            else:
                if additions:
                    values.update({ids[s]: value for s, value in additions.items()})
                    # Keep at most 2,000 recent labels per language.
                    data = {"v2": dict(list(values.items())[-2000:])}
                    if row:
                        row.messages = data
                    else:
                        db.add(TranslationCache(language=language, messages=data))
                    db.commit()
        result = {s: values[digest] for s, digest in ids.items() if digest in values}
        if not result and missing and (not key or time.monotonic() < _retry_after.get(language, 0)):
            raise HTTPException(503, "Language temporarily unavailable.")
        return result
