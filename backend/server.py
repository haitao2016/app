from fastapi import FastAPI, APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import os
import logging
import asyncio
import random
import string
import json
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')


class MemoryCollection:
    def __init__(self):
        self._data = []

    def _matches_query(self, doc: Dict, query: Dict) -> bool:
        """Check if a document matches the query, supporting MongoDB operators."""
        for field, condition in query.items():
            doc_value = doc.get(field)
            if isinstance(condition, dict):
                # Handle operators like {$gte: 100, $lte: 200}
                for op, op_value in condition.items():
                    if op == '$eq':
                        if doc_value != op_value:
                            return False
                    elif op == '$ne':
                        if doc_value == op_value:
                            return False
                    elif op == '$gt':
                        if doc_value is None or doc_value <= op_value:
                            return False
                    elif op == '$gte':
                        if doc_value is None or doc_value < op_value:
                            return False
                    elif op == '$lt':
                        if doc_value is None or doc_value >= op_value:
                            return False
                    elif op == '$lte':
                        if doc_value is None or doc_value > op_value:
                            return False
                    elif op == '$in':
                        if doc_value not in op_value:
                            return False
                    elif op == '$nin':
                        if doc_value in op_value:
                            return False
                    elif op == '$exists':
                        exists = field in doc
                        if op_value and not exists:
                            return False
                        if not op_value and exists:
                            return False
                    else:
                        # Unknown operator, treat as equality
                        if doc_value != op_value:
                            return False
            else:
                # Simple equality
                if doc_value != condition:
                    return False
        return True

    def _apply_projection(self, doc: Dict, projection: Dict) -> Dict:
        """Apply projection to a document."""
        if not projection:
            return dict(doc)

        # Check if this is an inclusion or exclusion projection
        has_inclusion = any(v == 1 for v in projection.values())
        result = dict(doc)

        if has_inclusion:
            # Inclusion: only keep fields with value 1
            kept = {k: v for k, v in doc.items() if projection.get(k) == 1}
            # Always keep _id unless explicitly excluded
            if '_id' in doc and projection.get('_id') != 0:
                kept['_id'] = doc['_id']
            return kept
        else:
            # Exclusion: remove fields with value 0
            for key in list(result.keys()):
                if projection.get(key) == 0:
                    if key == '_id' and '_id' in result and projection.get('_id') == 0:
                        del result['_id']
                    elif key != '_id':
                        del result[key]
            return result

    async def find_one(self, query: Dict, projection: Dict = None):
        for doc in self._data:
            if self._matches_query(doc, query):
                return self._apply_projection(doc, projection)
        return None

    def find(self, query: Dict, projection: Dict = None):
        results = []
        for doc in self._data:
            if self._matches_query(doc, query):
                results.append(self._apply_projection(doc, projection))
        return FindCursor(results)

    async def insert_one(self, doc: Dict):
        if '_id' not in doc:
            doc['_id'] = str(uuid.uuid4())
        self._data.append(doc)

    async def update_one(self, query: Dict, update: Dict, upsert: bool = False):
        for doc in self._data:
            if self._matches_query(doc, query):
                if '$set' in update:
                    doc.update(update['$set'])
                return
        if upsert:
            new_doc = {k: v for k, v in query.items() if not isinstance(v, dict)}
            if '$set' in update:
                new_doc.update(update['$set'])
            self._data.append(new_doc)

    def aggregate(self, pipeline: List[Dict]):
        docs = list(self._data)
        for stage in pipeline:
            if '$match' in stage:
                match_query = stage['$match']
                filtered = []
                for doc in docs:
                    match = True
                    for field, condition in match_query.items():
                        if isinstance(condition, dict):
                            for op, value in condition.items():
                                if op == '$ne':
                                    if doc.get(field) == value:
                                        match = False
                                        break
                        else:
                            if doc.get(field) != condition:
                                match = False
                                break
                    if match:
                        filtered.append(doc)
                docs = filtered
            elif '$group' in stage:
                group_spec = stage['$group']
                group_by_expr = group_spec['_id']

                # Helper to resolve field references like "$faction"
                def resolve_field(expr, doc):
                    if isinstance(expr, str) and expr.startswith('$'):
                        field_name = expr[1:]  # Remove "$" prefix
                        return doc.get(field_name)
                    elif isinstance(expr, dict):
                        # Handle expressions like {"$cond": [...]}
                        for op, args in expr.items():
                            if op == '$cond':
                                # $cond: [condition, true_val, false_val]
                                if isinstance(args, list) and len(args) == 3:
                                    condition, true_val, false_val = args
                                    cond_result = resolve_field(condition, doc)
                                    if cond_result:
                                        return resolve_field(true_val, doc)
                                    else:
                                        return resolve_field(false_val, doc)
                        # If no recognized operator, return None
                        return None
                    else:
                        # Return literal value (number, string, etc.)
                        return expr

                groups = {}
                for doc in docs:
                    # Resolve the grouping key
                    key = resolve_field(group_by_expr, doc)

                    if key not in groups:
                        # Initialize group with _id
                        groups[key] = {'_id': key}
                        # Initialize accumulators based on $group spec
                        for field, expr in group_spec.items():
                            if field == '_id':
                                continue
                            if isinstance(expr, dict):
                                for op in expr:
                                    if op == '$sum':
                                        groups[key][field] = 0
                                    elif op == '$max':
                                        groups[key][field] = 0
                                    elif op == '$min':
                                        groups[key][field] = float('inf')
                                    elif op == '$addToSet':
                                        groups[key][field] = []
                                    elif op == '$push':
                                        groups[key][field] = []
                                    elif op == '$first':
                                        groups[key][field] = None
                                    elif op == '$last':
                                        groups[key][field] = None

                    # Apply accumulators
                    for field, expr in group_spec.items():
                        if field == '_id':
                            continue
                        if isinstance(expr, dict):
                            for op, arg in expr.items():
                                if op == '$sum':
                                    # $sum can be a field reference or a nested expression
                                    if isinstance(arg, dict):
                                        value = resolve_field(arg, doc)
                                    elif isinstance(arg, str) and arg.startswith('$'):
                                        value = resolve_field(arg, doc)
                                    else:
                                        value = arg
                                    groups[key][field] += (value or 0)
                                elif op == '$max':
                                    value = resolve_field(arg, doc) if isinstance(arg, str) else arg
                                    if value is not None:
                                        groups[key][field] = max(groups[key][field], value)
                                elif op == '$min':
                                    value = resolve_field(arg, doc) if isinstance(arg, str) else arg
                                    if value is not None:
                                        groups[key][field] = min(groups[key][field], value)
                                elif op == '$addToSet':
                                    value = resolve_field(arg, doc) if isinstance(arg, str) else arg
                                    if value is not None and value not in groups[key][field]:
                                        groups[key][field].append(value)
                                elif op == '$push':
                                    value = resolve_field(arg, doc) if isinstance(arg, str) else arg
                                    if value is not None:
                                        groups[key][field].append(value)
                                elif op == '$first':
                                    if groups[key][field] is None:
                                        groups[key][field] = resolve_field(arg, doc) if isinstance(arg, str) else arg
                                elif op == '$last':
                                    groups[key][field] = resolve_field(arg, doc) if isinstance(arg, str) else arg

                docs = list(groups.values())
        return AggregateCursor(docs)


class FindCursor:
    def __init__(self, data: List[Dict]):
        self._data = data
        self._sort_key = None
        self._sort_order = 1

    def sort(self, key: str, order: int = 1):
        self._sort_key = key
        self._sort_order = order
        return self

    async def to_list(self, limit: int = None):
        if self._sort_key:
            self._data.sort(key=lambda x: x.get(self._sort_key, 0), reverse=(self._sort_order == -1))
        if limit:
            return self._data[:limit]
        return self._data


class AggregateCursor:
    def __init__(self, data: List[Dict]):
        self._data = data
        self._index = 0

    def __aiter__(self):
        return self

    async def __anext__(self):
        if self._index >= len(self._data):
            raise StopAsyncIteration
        item = self._data[self._index]
        self._index += 1
        return item


class MemoryDB:
    def __init__(self, persist_path: Optional[str] = None):
        self._collections = {}
        self._persist_path = persist_path
        if persist_path:
            self._load_from_disk()

    def __getattr__(self, name):
        if name not in self._collections:
            self._collections[name] = MemoryCollection()
        return self._collections[name]

    def _load_from_disk(self):
        """Load all collections from disk if file exists."""
        if not self._persist_path or not os.path.exists(self._persist_path):
            return
        try:
            with open(self._persist_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            for collection_name, docs in data.items():
                coll = MemoryCollection()
                for doc in docs:
                    coll._data.append(doc)
                self._collections[collection_name] = coll
            logging.info(f"Loaded {len(self._collections)} collections from {self._persist_path}")
        except Exception as e:
            logging.warning(f"Failed to load persist data: {e}")

    def save_to_disk(self):
        """Save all collections to disk as JSON."""
        if not self._persist_path:
            return
        try:
            data = {}
            for name, coll in self._collections.items():
                data[name] = list(coll._data)
            os.makedirs(os.path.dirname(self._persist_path), exist_ok=True)
            with open(self._persist_path, 'w', encoding='utf-8') as f:
                json.dump(data, f, ensure_ascii=False, indent=2, default=str)
            logging.debug(f"Saved {len(self._collections)} collections to {self._persist_path}")
        except Exception as e:
            logging.warning(f"Failed to save persist data: {e}")


try:
    from motor.motor_asyncio import AsyncIOMotorClient
    mongo_url = os.environ.get('MONGO_URL', 'mongodb://localhost:27017/')
    client = AsyncIOMotorClient(mongo_url, serverSelectionTimeoutMS=5000)
    db = client[os.environ.get('DB_NAME', 'starsea')]
    async def check_mongo():
        try:
            await client.admin.command('ping')
            logging.info("Connected to MongoDB")
        except Exception:
            logging.warning("MongoDB connection failed, falling back to memory storage with persistence")
            global db
            persist_file = os.path.join(ROOT_DIR, 'memory_data.json')
            db = MemoryDB(persist_path=persist_file)
    import asyncio
    asyncio.get_event_loop().run_until_complete(check_mongo())
except Exception:
    logging.warning("Using memory storage (MongoDB not available)")
    persist_file = os.path.join(ROOT_DIR, 'memory_data.json')
    db = MemoryDB(persist_path=persist_file)

app = FastAPI(
    title="星海征途 API",
    description="Star Sea Expedition Backend API - 游戏后端服务",
    version="5.0.0",
    contact={"name": "Star Sea Team"},
)
api_router = APIRouter(prefix="/api")


# ---------- Performance Monitoring ----------
import time
from functools import wraps

# Metrics storage
_metrics = {
    "request_count": 0,
    "total_request_time_ms": 0.0,
    "slow_queries": [],  # requests > 500ms
    "endpoint_stats": {},  # endpoint -> {count, total_time_ms, max_time_ms}
    "errors": [],  # recent errors
}


def track_performance(endpoint_name: str):
    """Decorator to track endpoint performance."""
    def decorator(func):
        @wraps(func)
        async def wrapper(*args, **kwargs):
            start = time.time()
            try:
                result = await func(*args, **kwargs)
                duration_ms = (time.time() - start) * 1000
                _metrics["request_count"] += 1
                _metrics["total_request_time_ms"] += duration_ms
                if endpoint_name not in _metrics["endpoint_stats"]:
                    _metrics["endpoint_stats"][endpoint_name] = {
                        "count": 0, "total_time_ms": 0.0, "max_time_ms": 0.0
                    }
                stats = _metrics["endpoint_stats"][endpoint_name]
                stats["count"] += 1
                stats["total_time_ms"] += duration_ms
                stats["max_time_ms"] = max(stats["max_time_ms"], duration_ms)
                if duration_ms > 500:
                    _metrics["slow_queries"].append({
                        "endpoint": endpoint_name,
                        "duration_ms": round(duration_ms, 2),
                        "timestamp": datetime.now(timezone.utc).isoformat()
                    })
                    if len(_metrics["slow_queries"]) > 100:
                        _metrics["slow_queries"] = _metrics["slow_queries"][-100:]
                    logger.warning(f"Slow query: {endpoint_name} took {duration_ms:.2f}ms")
                return result
            except Exception as e:
                _metrics["errors"].append({
                    "endpoint": endpoint_name,
                    "error": str(e),
                    "timestamp": datetime.now(timezone.utc).isoformat()
                })
                if len(_metrics["errors"]) > 100:
                    _metrics["errors"] = _metrics["errors"][-100:]
                logger.error(f"Error in {endpoint_name}: {e}")
                raise
        return wrapper
    return decorator


# ---------- Health Check & Monitoring Endpoints ----------
@app.get("/api/health")
async def health_check():
    """Health check endpoint."""
    return {
        "status": "ok",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "storage": "memory" if isinstance(db, MemoryDB) else "mongodb",
        "collections": list(db._collections.keys()) if isinstance(db, MemoryDB) else "n/a"
    }


@app.get("/api/metrics")
async def get_metrics():
    """Get performance metrics."""
    if isinstance(db, MemoryDB):
        total_docs = sum(len(c._data) for c in db._collections.values())
        memory_mb = sum(
            len(json.dumps(c._data, default=str).encode())
            for c in db._collections.values()
        ) / (1024 * 1024)
    else:
        total_docs = "n/a"
        memory_mb = "n/a"

    avg_time = (
        _metrics["total_request_time_ms"] / _metrics["request_count"]
        if _metrics["request_count"] > 0 else 0
    )

    return {
        "request_count": _metrics["request_count"],
        "avg_request_time_ms": round(avg_time, 2),
        "total_request_time_ms": round(_metrics["total_request_time_ms"], 2),
        "slow_queries_count": len(_metrics["slow_queries"]),
        "error_count": len(_metrics["errors"]),
        "endpoint_stats": _metrics["endpoint_stats"],
        "storage": {
            "type": "memory" if isinstance(db, MemoryDB) else "mongodb",
            "total_documents": total_docs,
            "memory_mb": round(memory_mb, 2) if isinstance(memory_mb, float) else memory_mb
        }
    }


# ---------- Error Handling ----------
class APIErrorCode:
    """Standard error codes for the API."""
    NOT_FOUND = "NOT_FOUND"
    INVALID_INPUT = "INVALID_INPUT"
    UNAUTHORIZED = "UNAUTHORIZED"
    FORBIDDEN = "FORBIDDEN"
    CONFLICT = "CONFLICT"
    INTERNAL_ERROR = "INTERNAL_ERROR"
    VALIDATION_ERROR = "VALIDATION_ERROR"


class APIError(HTTPException):
    """Custom API error with structured response."""
    def __init__(self, status_code: int, error_code: str, message: str, details: Optional[Dict] = None):
        self.error_code = error_code
        self.message = message
        self.details = details or {}
        super().__init__(
            status_code=status_code,
            detail={
                "error_code": error_code,
                "message": message,
                "details": self.details
            }
        )


@app.exception_handler(APIError)
async def api_error_handler(request, exc: APIError):
    """Handle custom API errors."""
    from fastapi.responses import JSONResponse
    logger.warning(f"API Error [{exc.error_code}]: {exc.message}")
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": True,
            "error_code": exc.error_code,
            "message": exc.message,
            "details": exc.details,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(request, exc: HTTPException):
    """Handle standard HTTP exceptions with consistent format."""
    from fastapi.responses import JSONResponse
    detail = exc.detail
    if isinstance(detail, dict):
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": True,
                "error_code": detail.get("error_code", f"HTTP_{exc.status_code}"),
                "message": detail.get("message", "Request failed"),
                "details": detail.get("details", {}),
                "timestamp": datetime.now(timezone.utc).isoformat()
            }
        )
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": True,
            "error_code": f"HTTP_{exc.status_code}",
            "message": str(detail) if detail else "Request failed",
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
    )


@app.exception_handler(Exception)
async def general_exception_handler(request, exc: Exception):
    """Handle unexpected exceptions."""
    from fastapi.responses import JSONResponse
    logger.error(f"Unexpected error: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={
            "error": True,
            "error_code": APIErrorCode.INTERNAL_ERROR,
            "message": "An unexpected error occurred",
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
    )


# ---------- Models ----------
class GameSave(BaseModel):
    """Complete game save data for a player."""
    player_id: str = Field(
        default_factory=lambda: str(uuid.uuid4()),
        description="Unique player identifier (auto-generated if not provided)"
    )
    name: str = Field(..., description="Player display name", min_length=1, max_length=50)
    day: int = Field(1, ge=1, le=30, description="Current day in the 30-day season")
    ai_core_level: int = Field(1, ge=1, le=10, description="AI core upgrade level")
    score: int = Field(0, ge=0, description="Player's total score")
    resources: Dict[str, int] = Field(
        default_factory=lambda: {"metal": 0, "energy": 0, "blueprint": 0, "ancient_key": 0},
        description="Current resource counts"
    )
    unlocked_tech: List[str] = Field(
        default_factory=list,
        description="List of unlocked technology IDs"
    )
    season_completed: bool = Field(False, description="Whether the season is completed")
    updated_at: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat(),
        description="Last update timestamp (ISO 8601)"
    )


class SaveRequest(BaseModel):
    """Request payload for saving game progress."""
    player_id: Optional[str] = Field(None, description="Existing player ID (auto-generated if new)")
    name: str = Field(..., min_length=1, max_length=50, description="Player name")
    day: int = Field(..., ge=1, le=30)
    ai_core_level: int = Field(..., ge=1, le=10)
    score: int = Field(..., ge=0)
    resources: Dict[str, int] = Field(..., description="Resource counts")
    unlocked_tech: List[str] = Field(..., description="Unlocked tech IDs")
    season_completed: bool = Field(False)
    # extended fields
    died: Optional[bool] = Field(False, description="Whether player died this season")
    faction: Optional[str] = Field(None, description="Faction ID (warband, scholars, merchants)")
    completed_quests: Optional[List[str]] = Field(None, description="Completed quest IDs")
    bosses_killed: Optional[List[str]] = Field(None, description="Defeated boss IDs")
    pvpMode: Optional[bool] = Field(False, description="PvP game mode")
    pvp_win: Optional[bool] = Field(False, description="Won PvP match")
    pvp_kills: Optional[int] = Field(0, ge=0, description="Number of PvP kills")
    raidMode: Optional[bool] = Field(False, description="Raid game mode")
    raid_win: Optional[bool] = Field(False, description="Won raid")
    faction_rep: Optional[int] = Field(0, description="Faction reputation points")
    alliance_id: Optional[str] = Field(None, description="Alliance membership ID")
    clones: Optional[List[str]] = Field(None, description="Active clone IDs")
    shop_items: Optional[List[str]] = Field(None, description="Purchased shop items")
    online_win: Optional[bool] = Field(False, description="Won online PvP")


class AllianceCreate(BaseModel):
    """Request to create a new alliance."""
    name: str = Field(..., min_length=3, max_length=30, description="Alliance name")
    motto: Optional[str] = Field("", max_length=100, description="Alliance motto")
    faction: Optional[str] = Field(None, description="Aligned faction")
    founder_id: str = Field(..., description="Creator's player ID")
    founder_name: str = Field(..., description="Creator's display name")


class AllianceJoin(BaseModel):
    """Request to join an alliance."""
    player_id: str = Field(..., description="Joining player's ID")
    player_name: str = Field(..., description="Joining player's display name")


class AllianceContribute(BaseModel):
    """Request to contribute resources to alliance."""
    player_id: str = Field(..., description="Contributing player's ID")
    player_name: str = Field(..., description="Contributing player's name")
    metal: int = Field(0, ge=0, description="Metal resources to contribute")
    energy: int = Field(0, ge=0, description="Energy resources to contribute")
    blueprint: int = Field(0, ge=0, description="Blueprint resources to contribute")


class LeaderboardEntry(BaseModel):
    """A single leaderboard entry."""
    name: str = Field(..., description="Player name")
    score: int = Field(..., ge=0, description="Final score")
    day: int = Field(..., ge=1, le=30, description="Days survived")
    ai_core_level: int = Field(..., ge=1, le=10)
    season_completed: bool = Field(..., description="Completed the season")
    submitted_at: str = Field(..., description="Submission timestamp")


# ---------- Routes ----------
@api_router.get("/", tags=["Health"], summary="API root")
async def root():
    """
    API root endpoint.
    Returns a welcome message.
    """
    return {"message": "Star Sea Expedition API", "version": "5.0.0"}


@api_router.post(
    "/game/save",
    tags=["Game"],
    summary="Save or update game progress",
    response_description="Returns the player_id and save status"
)
async def save_game(req: SaveRequest):
    """
    Save or update a player's game progress.

    If `player_id` is not provided or doesn't exist, a new save is created.
    Otherwise the existing save is updated.

    - **player_id**: Optional existing player ID
    - **name**: Player display name (required)
    - **day**: Current day (1-30)
    - **score**: Total score
    - **resources**: Current resource counts
    - Extended fields support faction, quests, PvP, raids, etc.
    """
    pid = req.player_id or str(uuid.uuid4())
    doc = {
        "player_id": pid,
        "name": req.name,
        "day": req.day,
        "ai_core_level": req.ai_core_level,
        "score": req.score,
        "resources": req.resources,
        "unlocked_tech": req.unlocked_tech,
        "season_completed": req.season_completed,
        "faction": req.faction,
        "faction_rep": req.faction_rep or 0,
        "alliance_id": req.alliance_id,
        "completed_quests": req.completed_quests or [],
        "bosses_killed": req.bosses_killed or [],
        "clones": req.clones or [],
        "shop_items": req.shop_items or [],
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.saves.update_one({"player_id": pid}, {"$set": doc}, upsert=True)
    logger.info(f"Game saved for player {pid} (day {req.day}, score {req.score})")
    return {"player_id": pid, "saved": True}


# ---------- Alliance Endpoints ----------
@api_router.get(
    "/alliances",
    tags=["Alliance"],
    summary="List all alliances",
    response_description="Array of alliances sorted by total contribution"
)
async def list_alliances():
    """
    Get all alliances sorted by total contribution (descending).

    Returns up to 50 alliances.
    """
    rows = await db.alliances.find({}, {"_id": 0}).sort("total_contribution", -1).to_list(50)
    return rows


@api_router.post(
    "/alliances",
    tags=["Alliance"],
    summary="Create a new alliance",
    response_description="The created alliance object"
)
async def create_alliance(req: AllianceCreate):
    """
    Create a new alliance.

    The creator automatically becomes the first member with 0 contribution.
    """
    aid = str(uuid.uuid4())
    doc = {
        "id": aid,
        "name": req.name,
        "motto": req.motto or "",
        "faction": req.faction,
        "founder_id": req.founder_id,
        "founder_name": req.founder_name,
        "members": [{"id": req.founder_id, "name": req.founder_name, "contribution": 0}],
        "total_contribution": 0,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.alliances.insert_one(doc)
    doc.pop("_id", None)
    logger.info(f"Alliance {req.name} created by {req.founder_id}")
    return doc


@api_router.get(
    "/alliances/{aid}",
    tags=["Alliance"],
    summary="Get alliance details",
    response_description="Alliance object with sorted members"
)
async def get_alliance(aid: str):
    """
    Get detailed information about a specific alliance.

    Members are sorted by contribution (descending).
    Returns 404 if the alliance doesn't exist.
    """
    doc = await db.alliances.find_one({"id": aid}, {"_id": 0})
    if not doc:
        raise APIError(404, APIErrorCode.NOT_FOUND, "Alliance not found", {"alliance_id": aid})
    doc["members"] = sorted(doc.get("members", []), key=lambda m: m.get("contribution", 0), reverse=True)
    return doc


@api_router.post(
    "/alliances/{aid}/join",
    tags=["Alliance"],
    summary="Join an alliance",
    response_description="Join status and alliance ID"
)
async def join_alliance(aid: str, req: AllianceJoin):
    """
    Join an existing alliance.

    - Returns 404 if alliance doesn't exist
    - Returns 400 if alliance is full (max 50 members)
    - Idempotent: joining twice has no effect
    """
    doc = await db.alliances.find_one({"id": aid})
    if not doc:
        raise APIError(404, APIErrorCode.NOT_FOUND, "Alliance not found", {"alliance_id": aid})
    members = doc.get("members", [])
    if any(m.get("id") == req.player_id for m in members):
        return {"joined": True, "alliance_id": aid}
    if len(members) >= 50:
        raise APIError(400, APIErrorCode.CONFLICT, "Alliance is full (max 50 members)", {"alliance_id": aid, "max_members": 50})
    members.append({"id": req.player_id, "name": req.player_name, "contribution": 0})
    await db.alliances.update_one({"id": aid}, {"$set": {"members": members}})
    logger.info(f"Player {req.player_id} joined alliance {aid}")
    return {"joined": True, "alliance_id": aid}


@api_router.post("/alliances/{aid}/contribute")
async def contribute_alliance(aid: str, req: AllianceContribute):
    doc = await db.alliances.find_one({"id": aid})
    if not doc:
        raise HTTPException(status_code=404, detail="Alliance not found")
    members = doc.get("members", [])
    found = False
    contribution_value = req.metal + req.energy * 2 + req.blueprint * 10
    for m in members:
        if m.get("id") == req.player_id:
            m["contribution"] = m.get("contribution", 0) + contribution_value
            m["name"] = req.player_name
            found = True
            break
    if not found:
        raise HTTPException(status_code=400, detail="Not a member")
    total = sum(m.get("contribution", 0) for m in members)
    await db.alliances.update_one({"id": aid}, {"$set": {"members": members, "total_contribution": total}})
    return {"contributed": contribution_value, "total": total}


@api_router.get("/game/load/{player_id}")
async def load_game(player_id: str):
    doc = await db.saves.find_one({"player_id": player_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Save not found")
    return doc


@api_router.post("/leaderboard")
async def submit_score(req: SaveRequest):
    entry = {
        "name": req.name,
        "score": req.score,
        "day": req.day,
        "ai_core_level": req.ai_core_level,
        "season_completed": req.season_completed,
        "faction": req.faction,
        "is_pvp": bool(req.pvpMode),
        "pvp_win": bool(req.pvp_win),
        "pvp_kills": int(req.pvp_kills or 0),
        "is_raid": bool(req.raidMode),
        "raid_win": bool(req.raid_win),
        "submitted_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.leaderboard.insert_one(entry)
    entry.pop("_id", None)
    return {"submitted": True}


@api_router.get("/leaderboard")
async def get_leaderboard():
    rows = await db.leaderboard.find({}, {"_id": 0}).sort("score", -1).to_list(50)
    return rows


# ---------- Faction Championship ----------
@api_router.get("/factions/standings")
async def faction_standings():
    """Aggregate season scores by faction."""
    pipeline = [
        {"$match": {"faction": {"$ne": None}}},
        {"$group": {
            "_id": "$faction",
            "total_score": {"$sum": "$score"},
            "max_score": {"$max": "$score"},
            "members": {"$addToSet": "$name"},
            "completed": {"$sum": {"$cond": ["$season_completed", 1, 0]}},
            "kills": {"$sum": "$pvp_kills"},
        }},
    ]
    results = []
    async for row in db.leaderboard.aggregate(pipeline):
        results.append({
            "faction": row["_id"],
            "total_score": row.get("total_score", 0),
            "max_score": row.get("max_score", 0),
            "member_count": len(row.get("members", [])),
            "completed_count": row.get("completed", 0),
            "kills": row.get("kills", 0),
        })
    results.sort(key=lambda x: x["total_score"], reverse=True)
    return results


# ---------- WebSocket PvP ----------
class PvPRoom:
    def __init__(self, code: str):
        self.code = code
        self.host: Optional[WebSocket] = None
        self.guest: Optional[WebSocket] = None
        self.host_info = {}
        self.guest_info = {}
        self.started = False

PVP_ROOMS: Dict[str, PvPRoom] = {}


def gen_room_code() -> str:
    while True:
        code = ''.join(random.choices(string.ascii_uppercase + string.digits, k=4))
        if code not in PVP_ROOMS:
            return code


async def send_safe(ws: Optional[WebSocket], data: dict):
    if not ws:
        return
    try:
        await ws.send_json(data)
    except Exception:
        pass


@app.websocket("/api/ws/pvp")
async def pvp_websocket(ws: WebSocket):
    await ws.accept()
    role: Optional[str] = None
    room: Optional[PvPRoom] = None
    try:
        while True:
            msg = await ws.receive_json()
            t = msg.get("type")
            if t == "create":
                code = gen_room_code()
                room = PvPRoom(code)
                room.host = ws
                room.host_info = {"name": msg.get("name") or "Host", "faction": msg.get("faction")}
                role = "host"
                PVP_ROOMS[code] = room
                await ws.send_json({"type": "created", "code": code})
            elif t == "join":
                code = (msg.get("code") or "").upper().strip()
                rm = PVP_ROOMS.get(code)
                if not rm:
                    await ws.send_json({"type": "error", "message": "房间不存在"})
                    continue
                if rm.guest is not None:
                    await ws.send_json({"type": "error", "message": "房间已满"})
                    continue
                rm.guest = ws
                rm.guest_info = {"name": msg.get("name") or "Guest", "faction": msg.get("faction")}
                rm.started = True
                room = rm
                role = "guest"
                # Notify both players
                await send_safe(rm.host, {"type": "matched", "role": "host", "peer": rm.guest_info})
                await send_safe(rm.guest, {"type": "matched", "role": "guest", "peer": rm.host_info})
            elif t in ("state", "bullet", "hit", "end"):
                if not room:
                    continue
                peer = room.guest if role == "host" else room.host
                relayed = {**msg, "from": role}
                await send_safe(peer, relayed)
            elif t == "leave":
                break
    except WebSocketDisconnect:
        pass
    except Exception as e:
        logging.warning(f"WS error: {e}")
    finally:
        # Notify peer of departure & clean room
        if room:
            peer = room.guest if role == "host" else room.host
            await send_safe(peer, {"type": "peer_left"})
            # Remove room
            PVP_ROOMS.pop(room.code, None)
        try:
            await ws.close()
        except Exception:
            pass


app.include_router(api_router)

# ---------- Middleware for request tracking ----------
@app.middleware("http")
async def track_requests_middleware(request, call_next):
    """Track all HTTP requests for performance monitoring."""
    start = time.time()
    endpoint = f"{request.method} {request.url.path}"
    try:
        response = await call_next(request)
        duration_ms = (time.time() - start) * 1000
        _metrics["request_count"] += 1
        _metrics["total_request_time_ms"] += duration_ms
        if endpoint not in _metrics["endpoint_stats"]:
            _metrics["endpoint_stats"][endpoint] = {
                "count": 0, "total_time_ms": 0.0, "max_time_ms": 0.0
            }
        stats = _metrics["endpoint_stats"][endpoint]
        stats["count"] += 1
        stats["total_time_ms"] += duration_ms
        stats["max_time_ms"] = max(stats["max_time_ms"], duration_ms)
        if duration_ms > 500:
            _metrics["slow_queries"].append({
                "endpoint": endpoint,
                "duration_ms": round(duration_ms, 2),
                "timestamp": datetime.now(timezone.utc).isoformat()
            })
            if len(_metrics["slow_queries"]) > 100:
                _metrics["slow_queries"] = _metrics["slow_queries"][-100:]
            logger.warning(f"Slow query: {endpoint} took {duration_ms:.2f}ms")
        return response
    except Exception as e:
        _metrics["errors"].append({
            "endpoint": endpoint,
            "error": str(e),
            "timestamp": datetime.now(timezone.utc).isoformat()
        })
        if len(_metrics["errors"]) > 100:
            _metrics["errors"] = _metrics["errors"][-100:]
        raise

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    # Save memory data to disk if using memory storage
    if isinstance(db, MemoryDB):
        db.save_to_disk()
        logging.info("Saved memory data to disk on shutdown")
    try:
        client.close()
    except Exception:
        pass


# ---------- Periodic auto-save for memory storage ----------
import asyncio
import threading

def _auto_save_loop():
    """Background thread to periodically save memory data."""
    while True:
        try:
            import time
            time.sleep(30)  # Save every 30 seconds
            if isinstance(db, MemoryDB):
                db.save_to_disk()
        except Exception:
            pass

# Start auto-save thread
if isinstance(db, MemoryDB):
    _save_thread = threading.Thread(target=_auto_save_loop, daemon=True)
    _save_thread.start()
    logging.info("Auto-save thread started (30s interval)")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
