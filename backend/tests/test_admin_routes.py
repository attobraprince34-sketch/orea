"""Tests de l'espace administrateur."""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import RelayPoint, User
from app.services import audit_service
from tests.conftest import auth, found_payload, lost_payload

API = settings.API_PREFIX


def test_admin_routes_are_reserved(client: TestClient, owner: User, agent: User) -> None:
    for user in (owner, agent):
        response = client.get(f"{API}/admin/stats", headers=auth(user))
        assert response.status_code == 403
        assert response.json()["code"] == "ROLE_REQUIRED"


def test_admin_stats(
    client: TestClient, admin: User, finder: User, owner: User, relay: RelayPoint
) -> None:
    client.post(f"{API}/lost", json=lost_payload(), headers=auth(owner))
    client.post(f"{API}/found", json=found_payload(relay), headers=auth(finder))

    stats = client.get(f"{API}/admin/stats", headers=auth(admin)).json()
    assert stats["documents_found"] == 1
    assert stats["lost_reports"] == 1
    assert stats["matches"] == 1
    assert stats["by_commune"][0] == {"key": "cocody", "label": "Cocody", "count": 1}
    assert len(stats["timeline"]) == 30
    assert stats["timeline"][-1]["found"] == 1


def test_admin_stats_relays_and_alerts(
    client: TestClient, admin: User, finder: User, owner: User, relay: RelayPoint
) -> None:
    found = client.post(f"{API}/found", json=found_payload(relay), headers=auth(finder)).json()
    # Un numéro erroné : compté dans les alertes de sécurité, sans bloquer (1 essai sur 5).
    client.post(f"{API}/claims", headers=auth(owner), json={
        "found_document_id": found["declaration"]["id"], "document_number": "ZZ 0000 0000"})

    stats = client.get(f"{API}/admin/stats", headers=auth(admin)).json()
    line = next(r for r in stats["by_relay"] if r["id"] == str(relay.id))
    assert (line["awaiting"], line["in_stock"], line["returned"]) == (1, 0, 0)
    assert line["oldest_stock_days"] is None
    assert stats["alerts"] == {
        "locked_claims": 0,
        "failed_attempts_7d": 1,
        "stale_stock": 0,
        "expiring_codes": 0,
        "expiring_declarations": 0,
    }


def test_admin_audit_log_is_paginated_sorted_and_filtered(
    client: TestClient, db: Session, admin: User, finder: User, owner: User, relay: RelayPoint
) -> None:
    found = client.post(f"{API}/found", json=found_payload(relay), headers=auth(finder)).json()
    for _ in range(2):  # deux numéros erronés
        client.post(f"{API}/claims", headers=auth(owner), json={
            "found_document_id": found["declaration"]["id"], "document_number": "ZZ 0000 0000"})

    page = client.get(f"{API}/admin/audit-log", headers=auth(admin),
                      params={"size": 2, "page": 1}).json()
    assert page["total"] == 3 and page["size"] == 2 and len(page["items"]) == 2
    assert page["items"][0]["action"] == "claim.failed"  # plus récente d'abord
    assert page["items"][0]["actor_name"] == owner.full_name
    assert page["items"][0]["actor_role"] == "user"

    second = client.get(f"{API}/admin/audit-log", headers=auth(admin),
                        params={"size": 2, "page": 2}).json()
    assert [row["action"] for row in second["items"]] == ["found.created"]

    claims = client.get(f"{API}/admin/audit-log", headers=auth(admin),
                        params={"category": "claims"}).json()
    assert claims["total"] == 2

    oldest_first = client.get(f"{API}/admin/audit-log", headers=auth(admin),
                              params={"sort": "date", "order": "asc"}).json()
    assert oldest_first["items"][0]["action"] == "found.created"

    # Une action automatique (sans auteur) reste en fin de liste, dans les deux sens.
    audit_service.log(db, "pickup.scanned")
    db.commit()
    for order in ("asc", "desc"):
        rows = client.get(f"{API}/admin/audit-log", headers=auth(admin),
                          params={"sort": "actor", "order": order}).json()["items"]
        assert rows[0]["actor_name"] is not None
        assert rows[-1]["actor_name"] is None

    bad = client.get(f"{API}/admin/audit-log", headers=auth(admin), params={"category": "x"})
    assert bad.status_code == 422


def test_admin_manages_relay_points(client: TestClient, admin: User) -> None:
    created = client.post(f"{API}/admin/relay-points", headers=auth(admin), json={
        "name": "Mairie de Yopougon", "commune": "yopougon", "address": "Place de la mairie",
        "latitude": 5.34, "longitude": -4.08})
    assert created.status_code == 201
    relay_id = created.json()["id"]

    client.patch(f"{API}/admin/relay-points/{relay_id}", headers=auth(admin),
                 json={"opening_hours": "Lun–Sam · 8h–18h"})
    client.delete(f"{API}/admin/relay-points/{relay_id}", headers=auth(admin))

    assert client.get(f"{API}/relay-points").json() == []  # désactivé : hors de la carte
    all_points = client.get(f"{API}/admin/relay-points", headers=auth(admin)).json()
    assert all_points[0]["opening_hours"] == "Lun–Sam · 8h–18h"


def test_relay_point_must_be_in_abidjan(client: TestClient, admin: User) -> None:
    response = client.post(f"{API}/admin/relay-points", headers=auth(admin), json={
        "name": "Hors zone", "commune": "cocody", "address": "Paris", "latitude": 48.8,
        "longitude": 2.35})
    assert response.status_code == 422


def test_admin_promotes_user_to_relay_agent(
    client: TestClient, db: Session, admin: User, owner: User, relay: RelayPoint
) -> None:
    missing = client.patch(f"{API}/admin/users/{owner.id}", headers=auth(admin),
                           json={"role": "relay"})
    assert missing.status_code == 400 and missing.json()["code"] == "RELAY_POINT_REQUIRED"

    ok = client.patch(f"{API}/admin/users/{owner.id}", headers=auth(admin),
                      json={"role": "relay", "relay_point_id": str(relay.id)})
    assert ok.status_code == 200
    assert ok.json()["relay_point"]["name"] == relay.name


def test_admin_cannot_demote_self(client: TestClient, admin: User) -> None:
    response = client.patch(f"{API}/admin/users/{admin.id}", headers=auth(admin),
                            json={"role": "user"})
    assert response.status_code == 409


def test_users_search_and_pagination(client: TestClient, admin: User, owner: User) -> None:
    page = client.get(f"{API}/admin/users", params={"q": "proprio"}, headers=auth(admin)).json()
    assert page["total"] == 1 and page["items"][0]["email"] == owner.email


def test_moderation_is_audited(
    client: TestClient, admin: User, finder: User, relay: RelayPoint
) -> None:
    found_id = client.post(f"{API}/found", json=found_payload(relay),
                           headers=auth(finder)).json()["declaration"]["id"]
    response = client.patch(f"{API}/admin/declarations/found/{found_id}", headers=auth(admin),
                            json={"status": "cancelled", "reason": "Déclaration de test"})
    assert response.status_code == 200 and response.json()["status"] == "cancelled"

    queue = client.get(f"{API}/admin/declarations", params={"status": "cancelled"},
                       headers=auth(admin)).json()
    assert queue["total"] == 1

    audit = client.get(f"{API}/admin/audit", params={"action": "declaration.moderated"},
                       headers=auth(admin)).json()
    assert audit[0]["meta"]["reason"] == "Déclaration de test"

    # Une pièce modérée disparaît de la recherche publique.
    assert client.get(f"{API}/search").json() == []


def test_users_sort_and_status_filter(client: TestClient, db: Session, admin: User,
                                      owner: User, finder: User) -> None:
    finder.is_active = False
    db.commit()
    by_name = client.get(f"{API}/admin/users", headers=auth(admin),
                         params={"sort": "name", "order": "asc"}).json()["items"]
    names = [u["full_name"].lower() for u in by_name]
    assert names == sorted(names)

    inactive = client.get(f"{API}/admin/users", headers=auth(admin),
                          params={"status": "inactive"}).json()
    assert inactive["total"] == 1 and inactive["items"][0]["email"] == finder.email


def test_declarations_search_and_sort(
    client: TestClient, admin: User, finder: User, relay: RelayPoint
) -> None:
    for name, number in (("BAMBA Awa", "CI 1111 2222 33"), ("ZADI Koffi", "CI 4444 5555 66")):
        client.post(f"{API}/found", headers=auth(finder),
                    json=found_payload(relay, holder_name=name, document_number=number))

    found = client.get(f"{API}/admin/declarations", headers=auth(admin),
                       params={"q": "zadí"}).json()
    assert found["total"] == 1 and found["items"][0]["holder_name"] == "ZADI Koffi"

    by_holder = client.get(f"{API}/admin/declarations", headers=auth(admin),
                           params={"sort": "holder", "order": "asc"}).json()["items"]
    assert [d["holder_name"] for d in by_holder] == ["BAMBA Awa", "ZADI Koffi"]
