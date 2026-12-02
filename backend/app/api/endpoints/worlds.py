from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import func, or_, desc
from typing import List, Dict, Any
from uuid import UUID

from app.database import get_db
from app import models, schemas
from app.models.entity import Entity, NodeKind
from app.models.relation import Relation

router = APIRouter()

@router.post("/", response_model=schemas.World)
async def create_world(world_in: schemas.WorldCreate, db: AsyncSession = Depends(get_db)):
    db_world = models.World(**world_in.model_dump())
    db.add(db_world)
    await db.commit()
    await db.refresh(db_world)
    return db_world

@router.get("/", response_model=List[schemas.World])
async def read_worlds(skip: int = 0, limit: int = 100, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(models.World).offset(skip).limit(limit))
    return result.scalars().all()

@router.get("/slug/{slug}", response_model=schemas.World)
async def read_world_by_slug(slug: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(models.World).filter(models.World.slug == slug))
    world = result.scalar_one_or_none()
    if not world:
        raise HTTPException(status_code=404, detail="World not found by slug")
    return world

@router.get("/{world_id}", response_model=schemas.World)
async def read_world(world_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(models.World).filter(models.World.id == world_id))
    world = result.scalar_one_or_none()
    if not world:
        raise HTTPException(status_code=404, detail="World not found")
    return world

@router.get("/{world_id}/metrics")
async def get_world_metrics(world_id: UUID, db: AsyncSession = Depends(get_db)):
    # Total Entities & Relations
    entities_count = await db.scalar(select(func.count()).select_from(Entity).filter(Entity.world_id == world_id))
    relations_count = await db.scalar(select(func.count()).select_from(Relation).filter(Relation.world_id == world_id))
    
    # Draft / Needs Attention (empty content)
    draft_count = await db.scalar(
        select(func.count()).select_from(Entity).filter(
            Entity.world_id == world_id, 
            Entity.node_kind == NodeKind.ARTICLE,
            or_(Entity.content == None, Entity.content == "", func.length(Entity.content) < 10)
        )
    )

    # Entities by Type
    type_counts = await db.execute(
        select(Entity.type, func.count()).select_from(Entity).filter(Entity.world_id == world_id, Entity.type.is_not(None)).group_by(Entity.type)
    )
    entities_by_type = [{"type": row[0].value, "count": row[1]} for row in type_counts.all() if row[0]]

    # Recent Creations
    creations_res = await db.execute(select(Entity).filter(Entity.world_id == world_id).order_by(desc(Entity.created_at)).limit(5))
    recent_creations = [{"id": str(e.id), "name": e.name, "type": e.type, "created_at": e.created_at.isoformat()} for e in creations_res.scalars().all()]

    # Recent Edits
    edits_res = await db.execute(select(Entity).filter(Entity.world_id == world_id).order_by(desc(Entity.updated_at)).limit(5))
    recent_edits = [{"id": str(e.id), "name": e.name, "type": e.type, "updated_at": e.updated_at.isoformat()} for e in edits_res.scalars().all()]

    # Top Connected Entities (Count occurrences as source or target)
    # For MVP we count sources. To be precise, we do a subquery or union, but we can do a simple group by source.
    top_sources = await db.execute(
        select(Entity.name, func.count(Relation.id).label('rel_count'))
        .select_from(Relation).join(Entity, Relation.source_id == Entity.id)
        .filter(Relation.world_id == world_id)
        .group_by(Entity.id, Entity.name)
        .order_by(desc('rel_count'))
        .limit(5)
    )
    top_connected = [{"name": row[0], "connections": row[1]} for row in top_sources.all()]

    # Recent Relations Added
    rel_res = await db.execute(
        select(Relation, Entity.name.label('source_name'))
        .join(Entity, Relation.source_id == Entity.id)
        .filter(Relation.world_id == world_id).order_by(desc(Relation.created_at)).limit(5)
    )
    recent_relations = [{"id": str(r[0].id), "source_name": r[1], "created_at": r[0].created_at.isoformat()} for r in rel_res.all()]

    # Unified Activity Feed
    activity_feed = []
    for c in recent_creations: activity_feed.append({"type": "creation", "timestamp": c["created_at"], "description": f"Created {c['name']}"})
    for e in recent_edits: activity_feed.append({"type": "edit", "timestamp": e["updated_at"], "description": f"Updated {e['name']}"})
    for r in recent_relations: activity_feed.append({"type": "relation", "timestamp": r["created_at"], "description": f"Added relation from {r['source_name']}"})
    activity_feed.sort(key=lambda x: x["timestamp"], reverse=True)

    return {
        "total_entities": entities_count or 0,
        "active_relations": relations_count or 0,
        "draft_count": draft_count or 0,
        "entities_by_type": entities_by_type,
        "recent_creations": recent_creations,
        "recent_edits": recent_edits,
        "top_connected_entities": top_connected,
        "recent_relations": recent_relations,
        "recent_activity": activity_feed[:10]
    }
