from pydantic import BaseModel, ConfigDict
from uuid import UUID
from datetime import datetime
from typing import Optional, Dict, Any
from enum import Enum

class RelationKind(str, Enum):
    ALLIANCE = "alliance"
    WAR = "war"
    RIVALRY = "rivalry"
    VASSALAGE = "vassalage"
    TRADE = "trade"
    ESPIONAGE = "espionage"
    COVERT_FUNDING = "covert_funding"
    OCCUPATION = "occupation"
    DEPENDENCY = "dependency"
    NON_AGGRESSION = "non_aggression_pact"
    GENERIC = "generic"

# Taxonomy metadata mapping for frontend/backend shared knowledge
TAXONOMY_CONFIG = {
    "alliance": { "label": "Alliance", "symmetric": True },
    "war": { "label": "War", "symmetric": True },
    "rivalry": { "label": "Rivalry", "symmetric": True },
    "vassalage": { "label": "Vassalage", "symmetric": False }, # Source is Vassal of Target
    "trade": { "label": "Trade Agreement", "symmetric": True },
    "espionage": { "label": "Espionage", "symmetric": False }, # Source spies on Target
    "covert_funding": { "label": "Covert Funding", "symmetric": False }, # Source funds Target
    "occupation": { "label": "Occupation", "symmetric": False }, # Source occupies Target
    "dependency": { "label": "Dependency", "symmetric": False }, # Source depends on Target
    "non_aggression_pact": { "label": "Non-Aggression Pact", "symmetric": True },
    "generic": { "label": "Related To", "symmetric": True },
}

class RelationBase(BaseModel):
    world_id: UUID
    source_id: UUID
    target_id: UUID
    type: RelationKind
    strength: Optional[int] = None
    confidence: Optional[int] = None
    is_secret: bool = False
    is_legitimate: bool = True
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    description: Optional[str] = None
    metadata_: Optional[Dict[str, Any]] = None

class RelationCreate(RelationBase):
    pass

class RelationUpdate(BaseModel):
    type: Optional[RelationKind] = None
    strength: Optional[int] = None
    confidence: Optional[int] = None
    is_secret: Optional[bool] = None
    is_legitimate: Optional[bool] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    description: Optional[str] = None
    metadata_: Optional[Dict[str, Any]] = None

class RelationInDBBase(RelationBase):
    id: UUID
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)

class Relation(RelationInDBBase):
    pass
