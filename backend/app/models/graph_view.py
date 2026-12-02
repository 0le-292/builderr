from sqlalchemy import Column, String, ForeignKey
from sqlalchemy.dialects.postgresql import JSONB
from app.database import Base
from app.models.base import TimestampMixin, UUIDMixin

class GraphView(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "graph_views"

    world_id = Column(ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False, index=True)
    mode = Column(String(50), nullable=False) # e.g. "diplomacy_MIXED", "family_tree"
    layout_data = Column(JSONB, nullable=False, default=dict)
