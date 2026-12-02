from fastapi import APIRouter
from app.api.endpoints import worlds, entities, graph_views, exports, relations

api_router = APIRouter()

api_router.include_router(worlds.router, prefix="/worlds", tags=["worlds"])
api_router.include_router(entities.router, prefix="/entities", tags=["entities"])
api_router.include_router(relations.router, prefix="/relations", tags=["relations"])
api_router.include_router(graph_views.router, prefix="/worlds", tags=["graph_views"])
api_router.include_router(exports.router, prefix="/worlds", tags=["exports"])
