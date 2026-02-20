from datetime import datetime

from sqlalchemy import BigInteger, DateTime, Double, ForeignKey, Index, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.models.celestial_object import Base


class EphemerisCache(Base):
    __tablename__ = "ephemeris_cache"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    object_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("celestial_objects.id", ondelete="CASCADE"), nullable=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    x: Mapped[float] = mapped_column(Double, nullable=False)
    y: Mapped[float] = mapped_column(Double, nullable=False)
    z: Mapped[float] = mapped_column(Double, nullable=False)
    vx: Mapped[float | None] = mapped_column(Double, nullable=True)
    vy: Mapped[float | None] = mapped_column(Double, nullable=True)
    vz: Mapped[float | None] = mapped_column(Double, nullable=True)

    object = relationship("CelestialObject", back_populates="ephemeris_entries")

    __table_args__ = (
        UniqueConstraint("object_id", "timestamp", name="uq_object_time"),
        Index("idx_ephemeris_object_time", "object_id", "timestamp"),
    )
