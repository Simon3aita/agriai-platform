import uuid
from datetime import datetime, timezone
from typing import List, Optional
from sqlalchemy import String, Boolean, Float, DateTime, ForeignKey, JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class ProductCatalog(Base):
    __tablename__ = "product_catalog"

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
    nome_prodotto: Mapped[str] = mapped_column(String(255), nullable=False)
    sinonimi: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    tipo_contenitore: Mapped[str] = mapped_column(String(100), nullable=False)
    peso_standard_kg: Mapped[float] = mapped_column(Float, nullable=False)
    attivo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    # Relationships
    tenant: Mapped["Tenant"] = relationship("Tenant", back_populates="products")
    harvest_logs: Mapped[List["HarvestLog"]] = relationship("HarvestLog", back_populates="product")
