"""Page and health endpoint tests."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_healthz_returns_success(client: TestClient) -> None:
    response = client.get("/golf/healthz")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_main_page_renders_html(client: TestClient) -> None:
    response = client.get("/golf/")

    assert response.status_code == 200
    assert "text/html" in response.headers["content-type"]
    assert "8-Week Golf Fitness Plan" in response.text
    assert "/golf/static/app.js" in response.text


def test_plan_api_returns_expected_structure(client: TestClient) -> None:
    response = client.get("/golf/api/plan")

    assert response.status_code == 200
    payload = response.json()
    assert payload["plan_slug"] == "golf-fitness-v1"
    assert payload["duration_weeks"] == 8
    assert len(payload["metrics"]) >= 10
    assert len(payload["phases"]) == 4
