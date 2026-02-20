from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, Double, ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.models.celestial_object import Base


class OrbitalElement(Base):
    __tablename__ = "orbital_elements"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    object_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("celestial_objects.id", ondelete="CASCADE"), nullable=False)
    epoch: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    tle_line1: Mapped[str | None] = mapped_column(String(70), nullable=True)
    tle_line2: Mapped[str | None] = mapped_column(String(70), nullable=True)
    bstar: Mapped[float | None] = mapped_column(Double, nullable=True)
    mean_motion: Mapped[float | None] = mapped_column(Double, nullable=True)
    mean_motion_dot: Mapped[float | None] = mapped_column(Double, nullable=True)
    mean_motion_ddot: Mapped[float | None] = mapped_column(Double, nullable=True)
    semi_major_axis_au: Mapped[float | None] = mapped_column(Double, nullable=True)
    eccentricity: Mapped[float | None] = mapped_column(Double, nullable=True)
    inclination_deg: Mapped[float | None] = mapped_column(Double, nullable=True)
    longitude_asc_node_deg: Mapped[float | None] = mapped_column(Double, nullable=True)
    arg_perihelion_deg: Mapped[float | None] = mapped_column(Double, nullable=True)
    mean_anomaly_deg: Mapped[float | None] = mapped_column(Double, nullable=True)
    orbital_period_days: Mapped[float | None] = mapped_column(Double, nullable=True)
    is_current: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))

    object = relationship("CelestialObject", back_populates="orbital_elements")

    __table_args__ = (
        Index("idx_elements_object", "object_id"),
        Index("idx_elements_current", "object_id", postgresql_where=text("is_current = TRUE")),
    )
