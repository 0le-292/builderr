from pydantic import BaseModel, ConfigDict
from uuid import UUID
from datetime import datetime
from typing import Optional

class WorldBase(BaseModel):
    name: str
    slug: str
    fts_language_config: str = "simple"

class WorldCreate(WorldBase):
    pass

class WorldUpdate(BaseModel):
    name: Optional[str] = None
    slug: Optional[str] = None
    fts_language_config: Optional[str] = None

class WorldInDBBase(WorldBase):
    id: UUID
    created_at: datetime
    updated_at: datetime
    
    model_config = ConfigDict(from_attributes=True)

class World(WorldInDBBase):
    pass
