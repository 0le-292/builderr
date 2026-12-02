import io
import json
import zipfile
import uuid
import datetime
from typing import Any, Dict
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.database import get_db
from app.models.world import World
from app.models.entity import Entity
from app.models.relation import Relation
from app.models.graph_view import GraphView
from app.schemas.world import WorldCreate

router = APIRouter()

@router.get("/{world_id}/export")
async def export_world(world_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    """
    Export the entire world and its contents as a ZIP archive.
    """
    # 1. Fetch data
    world_result = await db.execute(select(World).filter(World.id == world_id))
    world = world_result.scalar_one_or_none()
    if not world:
        raise HTTPException(status_code=404, detail="World not found")

    entities_result = await db.execute(select(Entity).filter(Entity.world_id == world_id))
    entities = entities_result.scalars().all()

    relations_result = await db.execute(select(Relation).filter(Relation.world_id == world_id))
    relations = relations_result.scalars().all()

    graph_views_result = await db.execute(select(GraphView).filter(GraphView.world_id == world_id))
    graph_views = graph_views_result.scalars().all()

    # 2. Serialize data
    manifest = {
        "version": "1.0",
        "exported_at": datetime.datetime.utcnow().isoformat(),
        "app": "Antigravity",
    }
    
    world_data = {
        "id": str(world.id),
        "name": world.name,
        "slug": world.slug,
        "fts_language_config": world.fts_language_config,
    }
    
    entities_data = [
        {
            "id": str(e.id),
            "name": e.name,
            "slug": e.slug,
            "node_kind": e.node_kind,
            "type": e.type,
            "content": e.content,
            "metadata_": e.metadata_,
            "parent_id": str(e.parent_id) if e.parent_id else None,
        } for e in entities
    ]
    
    relations_data = [
        {
            "id": str(r.id),
            "source_id": str(r.source_id),
            "target_id": str(r.target_id),
            "relation_type": r.relation_type,
            "category": r.category,
            "metadata_": r.metadata_,
        } for r in relations
    ]
    
    graph_views_data = [
        {
            "id": str(g.id),
            "mode": g.mode,
            "layout_data": g.layout_data,
        } for g in graph_views
    ]

    # 3. Create ZIP in memory
    zip_buffer = io.BytesIO()
    with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zip_file:
        zip_file.writestr("manifest.json", json.dumps(manifest, indent=2))
        zip_file.writestr("world.json", json.dumps(world_data, indent=2))
        zip_file.writestr("entities.json", json.dumps(entities_data, indent=2))
        zip_file.writestr("relations.json", json.dumps(relations_data, indent=2))
        zip_file.writestr("graph_views.json", json.dumps(graph_views_data, indent=2))
        
        # Add an empty assets folder
        zip_info = zipfile.ZipInfo("assets/")
        zip_file.writestr(zip_info, "")

    zip_buffer.seek(0)
    
    filename = f"{world.slug}-export.zip"
    return StreamingResponse(
        zip_buffer, 
        media_type="application/zip", 
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@router.post("/import")
async def import_world(file: UploadFile = File(...), db: AsyncSession = Depends(get_db)):
    """
    Import a world from a ZIP archive, creating a NEW world with remapped UUIDs.
    """
    if not file.filename.endswith('.zip'):
        raise HTTPException(status_code=400, detail="Must be a .zip file")

    content = await file.read()
    zip_buffer = io.BytesIO(content)
    
    try:
        with zipfile.ZipFile(zip_buffer, "r") as zip_file:
            world_data = json.loads(zip_file.read("world.json"))
            entities_data = json.loads(zip_file.read("entities.json"))
            relations_data = json.loads(zip_file.read("relations.json"))
            graph_views_data = json.loads(zip_file.read("graph_views.json"))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid export package format: {str(e)}")

    # 1. Create mapping dictionaries
    new_world_id = uuid.uuid4()
    
    # Generate unique slug (append random 4 chars)
    base_slug = world_data.get("slug", "imported-world")
    random_suffix = str(uuid.uuid4())[:4]
    new_slug = f"{base_slug}-import-{random_suffix}"
    
    id_map: Dict[str, str] = {} # old_id -> new_id
    
    # Pre-generate new IDs for entities to build mapping
    for old_e in entities_data:
        id_map[old_e["id"]] = str(uuid.uuid4())

    # 2. Create World
    new_world = World(
        id=new_world_id,
        name=world_data.get("name", "Imported World") + " (Imported)",
        slug=new_slug,
        fts_language_config=world_data.get("fts_language_config", "english")
    )
    db.add(new_world)

    # 3. Create Entities
    for e_data in entities_data:
        new_parent_id = None
        if e_data.get("parent_id") and e_data["parent_id"] in id_map:
            new_parent_id = uuid.UUID(id_map[e_data["parent_id"]])

        # Make entity slug slightly unique to avoid collision if it relies on world + slug unique constraint
        # (Though our schema might just enforce unique slug globally or per-world, we keep them as is if per-world)
        # Assuming slug is unique per world (from schema design).
        
        new_entity = Entity(
            id=uuid.UUID(id_map[e_data["id"]]),
            world_id=new_world_id,
            name=e_data["name"],
            slug=e_data["slug"],
            node_kind=e_data["node_kind"],
            type=e_data.get("type"),
            content=e_data.get("content"),
            metadata_=e_data.get("metadata_", {}),
            parent_id=new_parent_id
        )
        db.add(new_entity)

    # 4. Create Relations
    for r_data in relations_data:
        # Only import relation if both ends exist in our mapping
        if r_data["source_id"] in id_map and r_data["target_id"] in id_map:
            new_relation = Relation(
                id=uuid.uuid4(),
                world_id=new_world_id,
                source_id=uuid.UUID(id_map[r_data["source_id"]]),
                target_id=uuid.UUID(id_map[r_data["target_id"]]),
                relation_type=r_data["relation_type"],
                category=r_data["category"],
                metadata_=r_data.get("metadata_", {})
            )
            db.add(new_relation)

    # 5. Create Graph Views (remapping node IDs in layout_data)
    for g_data in graph_views_data:
        layout = g_data.get("layout_data", {})
        if "nodes" in layout and isinstance(layout["nodes"], list):
            for n in layout["nodes"]:
                old_node_id = n.get("id")
                
                # Check if it's a standard entity ID
                if old_node_id in id_map:
                    n["id"] = id_map[old_node_id]
                elif old_node_id and str(old_node_id).startswith("group_"):
                    # Extract the raw ID from group_<id>
                    raw_id = old_node_id.replace("group_", "")
                    if raw_id in id_map:
                        n["id"] = f"group_{id_map[raw_id]}"

        new_gv = GraphView(
            id=uuid.uuid4(),
            world_id=new_world_id,
            mode=g_data["mode"],
            layout_data=layout
        )
        db.add(new_gv)

    await db.commit()
    await db.refresh(new_world)
    
    return new_world
