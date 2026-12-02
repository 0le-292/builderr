from sqlalchemy import Column, String, Text, ForeignKey, Enum as SQLEnum, JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
import enum

from app.database import Base
from app.models.base import TimestampMixin, UUIDMixin

class NodeKind(str, enum.Enum):
    FOLDER = "folder"
    ARTICLE = "article"

class EntityType(str, enum.Enum):
    CHARACTER = "character"
    LOCATION = "location"
    GROUP = "group"
    EVENT = "event"
    ITEM = "item"
    SPECIES = "species"
    CONCEPT = "concept"
    RESOURCE = "resource"
    DOCUMENT = "document"
    GENERIC = "generic"
    # CATEGORY removed, handled by NodeKind.FOLDER

class Entity(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "entities"

    world_id = Column(UUID(as_uuid=True), ForeignKey("worlds.id"), nullable=False, index=True)
    parent_id = Column(UUID(as_uuid=True), ForeignKey("entities.id"), nullable=True, index=True) # Structural Tree Placement Only
    
    node_kind = Column(SQLEnum(NodeKind), nullable=False, default=NodeKind.ARTICLE)
    type = Column(SQLEnum(EntityType), nullable=True) # Folders may have null type
    
    name = Column(String(255), nullable=False)
    slug = Column(String(255), nullable=False) # Must be unique per world in business logic
    content = Column(Text, nullable=True) # Markdown narrative, empty for folders
    
    # JSONB column for progressive disclosure metadata (kind, tags, essential, advanced, etc.)
    # Will be validated via Pydantic schemas in the API layer.
    metadata_ = Column("metadata", JSON, nullable=True) 
    
    world = relationship("World")
    parent = relationship("Entity", remote_side="Entity.id", backref="children")
