"""Schémas : statistiques publiques, tableau de bord admin, audit."""

import uuid
from datetime import date, datetime
from typing import Any

from pydantic import BaseModel

from app.schemas.common import ORMModel


class PublicStats(BaseModel):
    """Compteurs animés de la landing page."""

    documents_found: int
    documents_returned: int
    success_rate: float  # en pourcentage, 0–100
    relay_points: int
    communes_covered: int


class CountByLabel(BaseModel):
    key: str
    label: str
    count: int


class DailyPoint(BaseModel):
    day: date
    found: int
    lost: int
    returned: int


class RelayPerformance(BaseModel):
    """Activité d'un point relais : ce qu'il doit recevoir, ce qu'il garde, ce qu'il a rendu."""

    id: uuid.UUID
    name: str
    commune_label: str
    awaiting: int  # pièces annoncées, pas encore déposées
    in_stock: int  # pièces déposées qui attendent leur propriétaire
    returned: int  # pièces rendues
    oldest_stock_days: float | None  # ancienneté de la plus vieille pièce en stock


class AdminAlerts(BaseModel):
    """Ce qui demande l'attention de l'administrateur."""

    locked_claims: int  # réclamations bloquées après trop de numéros erronés
    failed_attempts_7d: int  # numéros erronés saisis ces 7 derniers jours
    stale_stock: int  # pièces au relais depuis plus de STALE_STOCK_DAYS jours
    expiring_codes: int  # QR codes actifs qui expirent sous EXPIRING_SOON_DAYS jours
    expiring_declarations: int  # déclarations ouvertes qui expirent sous 7 jours


class AdminStats(BaseModel):
    users: int
    documents_found: int
    lost_reports: int
    matches: int
    documents_returned: int
    pending_at_relays: int
    success_rate: float
    average_days_to_return: float | None
    by_commune: list[CountByLabel]
    by_doc_type: list[CountByLabel]
    by_status: list[CountByLabel]
    timeline: list[DailyPoint]
    by_relay: list[RelayPerformance]
    alerts: AdminAlerts


class AuditOut(ORMModel):
    id: uuid.UUID
    actor_id: uuid.UUID | None
    action: str
    target: str | None
    meta: dict[str, Any]
    created_at: datetime


class AuditRow(AuditOut):
    """Ligne du journal d'audit, avec l'auteur de l'action (s'il en a un)."""

    actor_name: str | None
    actor_role: str | None


class ActivityItem(BaseModel):
    """Événement récent, totalement anonyme : type de pièce et commune seulement."""

    kind: str  # "found" | "match" | "returned"
    doc_type: str
    doc_type_label: str
    commune: str
    commune_label: str
    at: datetime
