from pydantic import BaseModel, ConfigDict
from uuid import UUID
from datetime import datetime
from typing import Dict, Any, Optional

class GraphViewBase(BaseModel):
    mode: str
    layout_data: Dict[str, Any]

class GraphViewCreate(GraphViewBase):
    pass

class GraphViewUpdate(GraphViewBase):
    pass

class GraphViewInDBBase(GraphViewBase):
    id: UUID
    world_id: UUID
    created_at: datetime
    updated_at: datetime
    
    model_config = ConfigDict(from_attributes=True)

class GraphView(GraphViewInDBBase):
    pass
