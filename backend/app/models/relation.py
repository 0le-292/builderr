from sqlalchemy import Column, String, Integer, Boolean, ForeignKey, Text, JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base
from app.models.base import TimestampMixin, UUIDMixin

class Relation(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "relations"

    world_id = Column(UUID(as_uuid=True), ForeignKey("worlds.id"), nullable=False, index=True)
    source_id = Column(UUID(as_uuid=True), ForeignKey("entities.id", ondelete="CASCADE"), nullable=False, index=True)
    target_id = Column(UUID(as_uuid=True), ForeignKey("entities.id", ondelete="CASCADE"), nullable=False, index=True)
    type = Column(String(50), nullable=False, index=True)

    strength = Column(Integer, nullable=True)
    confidence = Column(Integer, nullable=True)
    is_secret = Column(Boolean, default=False)
    is_legitimate = Column(Boolean, default=True)
    
    start_date = Column(String(50), nullable=True)
    end_date = Column(String(50), nullable=True)
    description = Column(Text, nullable=True)
    
    metadata_ = Column("metadata", JSON, nullable=True)

    world = relationship("World")
    source = relationship("Entity", foreign_keys=[source_id])
    target = relationship("Entity", foreign_keys=[target_id])
