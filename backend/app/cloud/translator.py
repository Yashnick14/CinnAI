"""Public UI catalogues for sign-in and later screens. No caller-supplied text."""
import json
import os
import re
import time
from pathlib import Path
from threading import Lock
from typing import Literal

import requests
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select, text

from .database import get_session
from .models import TranslationCache

router = APIRouter()
MESSAGES = json.loads(Path(__file__).with_name("ui_messages.json").read_text(encoding="utf8"))
TARGETS = ("si", "ta")
_locks = {lang: Lock() for lang in TARGETS}
_retry_after = {}
# Preserve measured limits, identifiers, template parameters and grading terminology.
_protected = re.compile(
    r"\d|[{}]|(?:\b(?:ADC|PASS|FAIL|Alba|CinnAI|Google|Firebase|OAuth|ESP|UNTOUCHED)\b)"
    r"|moisture|comply|compliant|diameter|grade accepted|manual review|development build|export quality",
    re.I,
)
SOURCES = tuple(s for s in MESSAGES if not _protected.search(s))


def translate_missing(language, missing, key):
    """Send bounded batches of English interface strings to global Azure Translator."""
    translated = {}
    script = re.compile(r"[\u0d80-\u0dff]" if language == "si" else r"[\u0b80-\u0bff]")
    with requests.Session() as client:
        for start in range(0, len(missing), 100):
            group = missing[start:start + 100]
            response = client.post(
                "https://api.cognitive.microsofttranslator.com/translate",
                params={"api-version": "3.0", "from": "en", "to": language},
                headers={"Ocp-Apim-Subscription-Key": key},
                json=[{"Text": source} for source in group],
                timeout=(3, 8), allow_redirects=False,
            )
            if response.status_code != 200:
                raise ValueError("Translation unavailable")
            rows = response.json()
            if not isinstance(rows, list) or len(rows) != len(group):
                raise ValueError("Incomplete translation")
            for source, row in zip(group, rows):
                item = row["translations"][0]
                value = item["text"].strip()
                if item["to"] != language:
                    raise ValueError("Unexpected language")
                # Retain the original fallback for unchanged brand names or invalid results.
                translated[source] = value if script.search(value) and not re.search(r"[<>{}]", value) else ""
    return translated


@router.get("/translations/{language}")
def catalogue(language: Literal["si", "ta"], response: Response, db=Depends(get_session)):
    """Cache by language and English source. Only a release can introduce new text."""
    response.headers["Cache-Control"] = "public, max-age=3600"
    with _locks[language]:
        row = db.get(TranslationCache, language)
        values = row.messages if row else {}
        missing = [s for s in SOURCES if s not in values]
        key = os.getenv("AZURE_TRANSLATOR_KEY")
        if missing and key and time.monotonic() >= _retry_after.get(language, 0):
            # Prevent duplicate fills across overlapping Container App revisions.
            allowed = db.get_bind().dialect.name != "postgresql" or db.scalar(
                text("SELECT pg_try_advisory_xact_lock(721403, :lang)"),
                {"lang": TARGETS.index(language)},
            )
            if allowed:
                row = db.scalar(select(TranslationCache).where(
                    TranslationCache.language == language
                ).execution_options(populate_existing=True))
                values = row.messages if row else {}
                missing = [s for s in SOURCES if s not in values]
                if missing:
                    try:
                        additions = translate_missing(language, missing, key)
                    except (requests.RequestException, ValueError, KeyError, IndexError, TypeError, AttributeError):
                        # Limit retries during network outages and quota exhaustion.
                        _retry_after[language] = time.monotonic() + 300
                    else:
                        values = {**values, **additions}
                        if row:
                            row.messages = values
                        else:
                            db.add(TranslationCache(language=language, messages=values))
                        db.commit()
        if not values:
            raise HTTPException(503, "Language temporarily unavailable.")
        return {s: values[s] for s in SOURCES if values.get(s)}
