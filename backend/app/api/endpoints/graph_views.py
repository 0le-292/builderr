from typing import Any
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from uuid import UUID

from app.database import get_db
from app.models.graph_view import GraphView
from app.models.world import World
from app.schemas.graph_view import GraphView as GraphViewSchema, GraphViewUpdate

router = APIRouter()

@router.get("/{world_id}/views/{mode}", response_model=GraphViewSchema)
async def get_graph_view(
    world_id: UUID,
    mode: str,
    db: AsyncSession = Depends(get_db)
) -> Any:
    """
    Get graph view state by world and mode.
    """
    result = await db.execute(select(GraphView).filter(GraphView.world_id == world_id, GraphView.mode == mode))
    view = result.scalar_one_or_none()
    if not view:
        raise HTTPException(status_code=404, detail="Graph view not found")
    return view

@router.put("/{world_id}/views/{mode}", response_model=GraphViewSchema)
async def upsert_graph_view(
    world_id: UUID,
    mode: str,
    data: GraphViewUpdate,
    db: AsyncSession = Depends(get_db)
) -> Any:
    """
    Update or create graph view state.
    """
    result = await db.execute(select(World).filter(World.id == world_id))
    world = result.scalar_one_or_none()
    if not world:
        raise HTTPException(status_code=404, detail="World not found")
        
    result = await db.execute(select(GraphView).filter(GraphView.world_id == world_id, GraphView.mode == mode))
    view = result.scalar_one_or_none()
    
    if not view:
        view = GraphView(world_id=world_id, mode=mode, layout_data=data.layout_data)
        db.add(view)
    else:
        view.layout_data = data.layout_data
        
    await db.commit()
    await db.refresh(view)
    return view
