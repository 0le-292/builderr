from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from typing import List
from uuid import UUID

from app.database import get_db
from app import models, schemas

router = APIRouter()

@router.post("/", response_model=schemas.Entity)
async def create_entity(entity_in: schemas.EntityCreate, db: AsyncSession = Depends(get_db)):
    db_entity = models.Entity(**entity_in.model_dump())
    db.add(db_entity)
    await db.commit()
    await db.refresh(db_entity)
    return db_entity

@router.get("/", response_model=List[schemas.Entity])
async def read_entities(world_id: UUID, skip: int = 0, limit: int = 1000, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(models.Entity).filter(models.Entity.world_id == world_id).offset(skip).limit(limit))
    return result.scalars().all()

@router.get("/{entity_id}", response_model=schemas.Entity)
async def read_entity(entity_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(models.Entity).filter(models.Entity.id == entity_id))
    entity = result.scalar_one_or_none()
    if not entity:
        raise HTTPException(status_code=404, detail="Entity not found")
    return entity

@router.put("/{entity_id}", response_model=schemas.Entity)
async def update_entity(entity_id: UUID, entity_in: schemas.EntityUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(models.Entity).filter(models.Entity.id == entity_id))
    db_entity = result.scalar_one_or_none()
    if not db_entity:
        raise HTTPException(status_code=404, detail="Entity not found")
        
    from sqlalchemy.orm.attributes import flag_modified
    update_data = entity_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_entity, field, value)
        if field == 'metadata_':
            flag_modified(db_entity, 'metadata_')
        
    await db.commit()
    await db.refresh(db_entity)
    return db_entity

@router.delete("/{entity_id}")
async def delete_entity(entity_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(models.Entity).filter(models.Entity.id == entity_id))
    db_entity = result.scalar_one_or_none()
    if not db_entity:
        raise HTTPException(status_code=404, detail="Entity not found")
        
    await db.delete(db_entity)
    await db.commit()
    return {"ok": True}
