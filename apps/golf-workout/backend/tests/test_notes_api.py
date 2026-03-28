"""Weekly notes API tests."""

from __future__ import annotations

from fastapi.testclient import TestClient


NOTE_PAYLOAD = {
    "plan_slug": "golf-fitness-v1",
    "week_index": 3,
    "note": "Felt more stable at the top of the backswing.",
}


def test_weekly_note_upsert_creates_row(client: TestClient) -> None:
    response = client.put("/golf/api/weekly-note", json=NOTE_PAYLOAD)

    assert response.status_code == 200
    assert response.json()["note"] == NOTE_PAYLOAD["note"]


def test_weekly_note_upsert_updates_existing_row(client: TestClient) -> None:
    client.put("/golf/api/weekly-note", json=NOTE_PAYLOAD)

    updated = dict(NOTE_PAYLOAD)
    updated["note"] = "Broad jump improved this week."
    response = client.put("/golf/api/weekly-note", json=updated)

    assert response.status_code == 200
    assert response.json()["note"] == updated["note"]

    progress_response = client.get("/golf/api/progress", params={"plan": "golf-fitness-v1"})
    notes = progress_response.json()["notes"]
    assert len(notes) == 1
    assert notes[0]["note"] == updated["note"]
