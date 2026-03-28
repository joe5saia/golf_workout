"""Progress API tests."""

from __future__ import annotations

from fastapi.testclient import TestClient


VALID_PAYLOAD = {
    "plan_slug": "golf-fitness-v1",
    "metric_key": "shoulder_turn_r_deg",
    "week_index": 1,
    "value": "42",
}


def test_progress_upsert_creates_row(client: TestClient) -> None:
    response = client.put("/golf/api/progress", json=VALID_PAYLOAD)

    assert response.status_code == 200
    payload = response.json()
    assert payload["metric_key"] == VALID_PAYLOAD["metric_key"]
    assert payload["week_index"] == 1
    assert payload["value"] == "42"


def test_progress_upsert_updates_existing_row(client: TestClient) -> None:
    client.put("/golf/api/progress", json=VALID_PAYLOAD)

    updated = dict(VALID_PAYLOAD)
    updated["value"] = "47"
    response = client.put("/golf/api/progress", json=updated)

    assert response.status_code == 200
    assert response.json()["value"] == "47"

    list_response = client.get("/golf/api/progress", params={"plan": "golf-fitness-v1"})
    entries = list_response.json()["entries"]
    assert len(entries) == 1
    assert entries[0]["value"] == "47"


def test_progress_rejects_invalid_metric_key(client: TestClient) -> None:
    invalid = dict(VALID_PAYLOAD)
    invalid["metric_key"] = "bad-key"

    response = client.put("/golf/api/progress", json=invalid)

    assert response.status_code == 400
    assert response.json()["detail"] == "Invalid metric key"


def test_progress_rejects_invalid_plan_slug(client: TestClient) -> None:
    invalid = dict(VALID_PAYLOAD)
    invalid["plan_slug"] = "wrong-plan"

    response = client.put("/golf/api/progress", json=invalid)

    assert response.status_code == 400
    assert "Unknown plan slug" in response.json()["detail"]
