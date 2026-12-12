"""Exercise catalogue generation without calling Azure or the live database."""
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
    monkeypatch.setenv("AZURE_TRANSLATOR_KEY", "test-key")
    with TestClient(app) as api:
        yield api
    with engine.begin() as connection:
        with Operations.context(MigrationContext.configure(connection)):
            migration.downgrade()
        assert "cloud_ui_translations" not in inspect(connection).get_table_names()


def test_public_catalogue_only_translates_owned_copy(client, monkeypatch):
    calls = []

    def post(self, url, **kwargs):
        assert url.startswith("https://api.cognitive.microsofttranslator.com/")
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

    monkeypatch.setattr(tr.requests.Session, "post", post)
    url = "/cloud/translations/si"
    assert client.get(url + "?text=private").json()["Welcome"] == "ආයුබෝවන්"
    assert calls == list(tr.SOURCES)
    assert not any(key in calls for key in ("private", "14% or below", "ADC", "Alba"))
    assert client.get(url).status_code == 200
    assert len(calls) == len(tr.SOURCES)
    assert client.get("/cloud/translations/ta").json()["Welcome"] == "வணக்கம்"
    assert client.get("/cloud/translations/fr").status_code == 422
    assert client.post(url, json={"text": "private"}).status_code == 405


def test_unavailable_service_is_bounded(client, monkeypatch):
    attempts = []

    def fail(*args):
        attempts.append(True)
        raise tr.requests.Timeout("sensitive provider error")

    monkeypatch.setattr(tr, "translate_missing", fail)
    for _ in range(2):
        response = client.get("/cloud/translations/ta")
        assert response.status_code == 503
        assert "sensitive" not in response.text
    assert len(attempts) == 1
    monkeypatch.delenv("AZURE_TRANSLATOR_KEY")
    assert client.get("/cloud/translations/si").status_code == 503
    assert len(attempts) == 1
