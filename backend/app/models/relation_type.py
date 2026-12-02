from sqlalchemy import Column, String, Boolean, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base
from app.models.base import TimestampMixin, UUIDMixin

class RelationType(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "relation_types"

    world_id = Column(UUID(as_uuid=True), ForeignKey("worlds.id"), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    reverse_name = Column(String(100), nullable=True)
    is_directional = Column(Boolean, default=True)

    world = relationship("World")
