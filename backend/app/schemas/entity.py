from pydantic import BaseModel, ConfigDict, Field
from uuid import UUID
from datetime import datetime
from typing import Optional, Any, Dict, List, Literal
from app.models.entity import EntityType, NodeKind

# --- Controlled Metadata Shapes ---

class EssentialMetadata(BaseModel):
    model_config = ConfigDict(extra='allow')
    status: Optional[str] = None
    pronouns: Optional[str] = None
    aliases: Optional[List[str]] = None
    primaryAffiliationId: Optional[str] = None

class IdentityMetadata(BaseModel):
    model_config = ConfigDict(extra='allow')
    birthDate: Optional[str] = None
    origin: Optional[str] = None
    residence: Optional[str] = None

class DescriptionMetadata(BaseModel):
    model_config = ConfigDict(extra='allow')
    shortSummary: Optional[str] = None
    physicalTraits: Optional[str] = None
    personalityTraits: Optional[str] = None

class CapabilitiesMetadata(BaseModel):
    model_config = ConfigDict(extra='allow')
    skills: Optional[List[str]] = None
    signatureItemsIds: Optional[List[str]] = None

class NarrativeMetadata(BaseModel):
    model_config = ConfigDict(extra='allow')
    pov: Optional[bool] = None
    arcStatus: Optional[str] = None
    spoilerLevel: Optional[str] = None

class ArticleMetadata(BaseModel):
    model_config = ConfigDict(extra='allow')
    kind: Optional[str] = None # Lightweight subtype (e.g. human, planet, corporation)
    roles: Optional[List[str]] = None # Tags for diplomacy web modes
    essential: Optional[EssentialMetadata] = None
    identity: Optional[IdentityMetadata] = None
    description: Optional[DescriptionMetadata] = None
    capabilities: Optional[CapabilitiesMetadata] = None
    narrative: Optional[NarrativeMetadata] = None
    tags: Optional[List[str]] = None

# --- Core Entity Schemas ---

class EntityBase(BaseModel):
    world_id: UUID
    parent_id: Optional[UUID] = None
    node_kind: NodeKind
    type: Optional[EntityType] = None
    name: str
    slug: str
    content: Optional[str] = None
    metadata_: Optional[ArticleMetadata] = None

class EntityCreate(EntityBase):
    pass

class EntityUpdate(BaseModel):
    parent_id: Optional[UUID] = None
    type: Optional[EntityType] = None
    name: Optional[str] = None
    content: Optional[str] = None
    # Slug is intentionally omitted from EntityUpdate to ensure stability
    metadata_: Optional[ArticleMetadata] = None

class EntityInDBBase(EntityBase):
    id: UUID
    created_at: datetime
    updated_at: datetime
    
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

class Entity(EntityInDBBase):
    pass
