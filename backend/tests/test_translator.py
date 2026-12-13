"""Exercise dynamic requests without calling Azure or the live database."""
import importlib
import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from app.cloud import translator as tr


@pytest.fixture
def client(monkeypatch):
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    migration = importlib.import_module("migrations.versions.0006_ui_translations")
    with engine.begin() as connection:
        with Operations.context(MigrationContext.configure(connection)):
            migration.upgrade()

    def database():
        with Session(engine) as session:
            yield session

    app = FastAPI()
    app.include_router(tr.router, prefix="/cloud")
    app.dependency_overrides[tr.get_session] = database
    monkeypatch.setattr(tr, "_retry_after", {})
    monkeypatch.setattr(tr, "_budgets", {})
    monkeypatch.setenv("AZURE_TRANSLATOR_KEY", "test-key")
    monkeypatch.setenv("AZURE_TRANSLATOR_URL", "https://test.cognitive.microsofttranslator.com/translate")
    with TestClient(app) as api:
        yield api
    with engine.begin() as connection:
        with Operations.context(MigrationContext.configure(connection)):
            migration.downgrade()
        assert "cloud_ui_translations" not in inspect(connection).get_table_names()


def test_live_labels_cache_by_source_and_language(client, monkeypatch):
    calls = []

    def post(url, **kwargs):
        assert url == tr.os.environ["AZURE_TRANSLATOR_URL"]
        assert kwargs["headers"]["Ocp-Apim-Subscription-Key"] == "test-key"
        assert kwargs["allow_redirects"] is False
        lang = kwargs["params"]["to"]
        labels = [item["Text"] for item in kwargs["json"]]
        calls.extend(labels)
        assert len(labels) <= 100

        class Result:
            status_code = 200

            def json(self):
                value = "ආයුබෝවන්" if lang == "si" else "வணக்கம்"
                return [{"translations": [{"to": lang, "text": value}]} for _ in labels]

        return Result()

    monkeypatch.setattr(tr.requests, "post", post)
    url = "/cloud/translations/si"
    body = {"texts": ["Capture Moisture", "Capture Moisture", "New button"]}
    assert client.post(url, json=body).json()["Capture Moisture"] == "ආයුබෝවන්"
    assert calls == ["Capture Moisture", "New button"]
    assert client.post(url, json={"texts": ["New button"]}).json() == {"New button": "ආයුබෝවන්"}
    assert len(calls) == 2
    assert client.post("/cloud/translations/ta", json=body).json()["New button"] == "வணக்கம்"
    assert len(calls) == 4
    assert client.get(url).status_code == 405
    assert client.post("/cloud/translations/fr", json=body).status_code == 422
    for labels in ([], ["Hello"] * 33, ["A" * 241], ["a@example.com"], ["1750"], ["<b>"]):
        assert client.post(url, json={"texts": labels}).status_code == 422
    tr._budgets["si"] = (tr.time.monotonic(), 12000)
    assert client.post(url, json={"texts": ["Unseen"]}).status_code == 429
    assert client.post(url, json=body).status_code == 200


def test_unavailable_service_is_bounded(client, monkeypatch):
    attempts = []

    def fail(*args):
        attempts.append(True)
        raise tr.requests.Timeout("sensitive provider error")

    monkeypatch.setattr(tr, "translate_missing", fail)
    for _ in range(2):
        response = client.post("/cloud/translations/ta", json={"texts": ["Welcome"]})
        assert response.status_code == 503
        assert "sensitive" not in response.text
    assert len(attempts) == 1
    monkeypatch.delenv("AZURE_TRANSLATOR_KEY")
    assert client.post("/cloud/translations/si", json={"texts": ["Welcome"]}).status_code == 503
    assert len(attempts) == 1


@pytest.mark.parametrize("endpoint", ["", "http://example.org/translate", "https://example.org/translate"])
def test_invalid_endpoint_never_receives_key(client, monkeypatch, endpoint):
    monkeypatch.setenv("AZURE_TRANSLATOR_URL", endpoint)
    monkeypatch.setattr(tr.requests, "post", lambda *a, **kw: pytest.fail("Unexpected request"))
    response = client.post("/cloud/translations/si", json={"texts": ["Welcome"]})
    assert response.status_code == 503
