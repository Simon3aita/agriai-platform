import uuid
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import String, Integer, Float, Text, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class HarvestLog(Base):
    __tablename__ = "harvest_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tenants.id", ondelete="CASCADE"),
        index=True,
        nullable=False
    )
    worker_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("workers.id", ondelete="CASCADE"),
        index=True,
        nullable=False
    )
    product_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("product_catalog.id", ondelete="CASCADE"),
        index=True,
        nullable=False
    )
    tipo_contenitore: Mapped[str] = mapped_column(String(100), nullable=False)
    quantita: Mapped[int] = mapped_column(Integer, nullable=False)
    peso_teorico_totale_kg: Mapped[float] = mapped_column(Float, nullable=False)
    trascrizione_originale: Mapped[str] = mapped_column(Text, nullable=False)
    lingua_rilevata: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        index=True,
        nullable=False
    )

    # Relationships
    tenant: Mapped["Tenant"] = relationship("Tenant", back_populates="harvest_logs")
    worker: Mapped["Worker"] = relationship("Worker", back_populates="harvest_logs")
    product: Mapped["ProductCatalog"] = relationship("ProductCatalog", back_populates="harvest_logs")
