from sqlalchemy import Column, String
from app.database import Base
from app.models.base import TimestampMixin, UUIDMixin

class World(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "worlds"

    name = Column(String(255), nullable=False)
    slug = Column(String(255), nullable=False, unique=True)
    fts_language_config = Column(String(50), default="simple")
