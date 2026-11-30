"""Journal d'audit des actions sensibles."""

import uuid
from typing import Any, Literal

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import AuditLog, User

# Familles d'actions, reconnues au préfixe de l'action (« claim.failed » → réclamations).
CATEGORIES: dict[str, tuple[str, ...]] = {
    "declarations": ("found.", "lost."),
    "claims": ("claim.",),
    "pickups": ("pickup.",),
    "moderation": ("declaration.",),
    "relays": ("relay.",),
    "users": ("user.",),
}
AuditSort = Literal["date", "action", "actor"]


def log(
    db: Session,
    action: str,
    *,
    actor_id: uuid.UUID | None = None,
    target: object | None = None,
    **meta: Any,
) -> None:
    """Ajoute une entrée à la session (validée avec la transaction en cours)."""
    db.add(
        AuditLog(
            actor_id=actor_id,
            action=action,
            target=str(target) if target is not None else None,
            meta={
                k: v if isinstance(v, int | float | bool) else str(v) for k, v in meta.items()
            },
        )
    )


def search(
    db: Session,
    *,
    category: str | None = None,
    sort: AuditSort = "date",
    descending: bool = True,
    page: int = 1,
    size: int = 20,
) -> tuple[list[tuple[AuditLog, User | None]], int]:
    """Une page du journal (avec l'auteur de chaque action) et le nombre total de lignes."""
    query = select(AuditLog, User).outerjoin(User, User.id == AuditLog.actor_id)
    if category in CATEGORIES:
        query = query.where(or_(*(AuditLog.action.startswith(p) for p in CATEGORIES[category])))
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0

    column = {"date": AuditLog.created_at, "action": AuditLog.action, "actor": User.full_name}[sort]
    # Actions automatiques (sans auteur) toujours en fin de liste, quel que soit le sens.
    order = (column.desc() if descending else column.asc()).nulls_last()
    # Départage stable : les plus récentes d'abord, puis l'identifiant.
    query = query.order_by(order, AuditLog.created_at.desc(), AuditLog.id)
    rows = db.execute(query.offset((page - 1) * size).limit(size)).tuples().all()
    return list(rows), total


def recent(db: Session, limit: int = 100, action: str | None = None) -> list[AuditLog]:
    query = select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)
    if action:
        query = query.where(AuditLog.action == action)
    return list(db.scalars(query))
