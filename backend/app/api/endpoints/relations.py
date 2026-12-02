from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from typing import List
from uuid import UUID

from app.database import get_db
from app import models, schemas
from sqlalchemy.orm.attributes import flag_modified

router = APIRouter()

@router.post("/", response_model=schemas.Relation)
async def create_relation(relation_in: schemas.RelationCreate, db: AsyncSession = Depends(get_db)):
    db_relation = models.Relation(**relation_in.model_dump())
    db.add(db_relation)
    await db.commit()
    await db.refresh(db_relation)
    return db_relation

@router.get("/", response_model=List[schemas.Relation])
async def read_relations(world_id: UUID, skip: int = 0, limit: int = 2000, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(models.Relation).filter(models.Relation.world_id == world_id).offset(skip).limit(limit))
    return result.scalars().all()

@router.get("/{relation_id}", response_model=schemas.Relation)
async def read_relation(relation_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(models.Relation).filter(models.Relation.id == relation_id))
    relation = result.scalar_one_or_none()
    if not relation:
        raise HTTPException(status_code=404, detail="Relation not found")
    return relation

@router.put("/{relation_id}", response_model=schemas.Relation)
async def update_relation(relation_id: UUID, relation_in: schemas.RelationUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(models.Relation).filter(models.Relation.id == relation_id))
    db_relation = result.scalar_one_or_none()
    if not db_relation:
        raise HTTPException(status_code=404, detail="Relation not found")
        
    update_data = relation_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_relation, field, value)
        if field == 'metadata_':
            flag_modified(db_relation, 'metadata_')
            
    await db.commit()
    await db.refresh(db_relation)
    return db_relation

@router.delete("/{relation_id}")
async def delete_relation(relation_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(models.Relation).filter(models.Relation.id == relation_id))
    db_relation = result.scalar_one_or_none()
    if not db_relation:
        raise HTTPException(status_code=404, detail="Relation not found")
        
    await db.delete(db_relation)
    await db.commit()
    return {"ok": True}
