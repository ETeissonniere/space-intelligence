from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, Double, Index, Integer, String, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class CelestialObject(Base):
    __tablename__ = "celestial_objects"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    norad_id: Mapped[int | None] = mapped_column(Integer, unique=True, nullable=True)
    jpl_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    spkid: Mapped[str | None] = mapped_column(String(32), nullable=True)
    name: Mapped[str] = mapped_column(String(256), nullable=False)
    object_type: Mapped[str] = mapped_column(String(20), nullable=False)
    source: Mapped[str] = mapped_column(String(20), nullable=False)
    international_designator: Mapped[str | None] = mapped_column(String(32), nullable=True)
    radius_km: Mapped[float | None] = mapped_column(Double, nullable=True)
    mass_kg: Mapped[float | None] = mapped_column(Double, nullable=True)
    albedo: Mapped[float | None] = mapped_column(Double, nullable=True)
    absolute_magnitude: Mapped[float | None] = mapped_column(Double, nullable=True)
    is_potentially_hazardous: Mapped[bool] = mapped_column(Boolean, default=False)
    orbit_class: Mapped[str | None] = mapped_column(String(32), nullable=True)
    extra_data: Mapped[dict] = mapped_column("metadata", JSONB, server_default=text("'{}'::jsonb"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))

    orbital_elements = relationship("OrbitalElement", back_populates="object", cascade="all, delete-orphan")
    ephemeris_entries = relationship("EphemerisCache", back_populates="object", cascade="all, delete-orphan")

    __table_args__ = (
        Index("idx_objects_type", "object_type"),
        Index("idx_objects_source", "source"),
    )
