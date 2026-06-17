from fastapi import FastAPI, APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import os
import logging
import asyncio
import random
import string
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

    async def find_one(self, query: Dict, projection: Dict = None):
        for doc in self._data:
            match = True
            for k, v in query.items():
                if doc.get(k) != v:
                    match = False
                    break
            if match:
                result = dict(doc)
                if projection:
                    for key in list(result.keys()):
                        if projection.get(key) == 0 and key != '_id':
                            del result[key]
                return result
        return None

    def find(self, query: Dict, projection: Dict = None):
        results = []
        for doc in self._data:
            match = True
            for k, v in query.items():
                if doc.get(k) != v:
                    match = False
                    break
            if match:
                result = dict(doc)
                if projection:
                    for key in list(result.keys()):
                        if projection.get(key) == 0 and key != '_id':
                            del result[key]
                results.append(result)
        return FindCursor(results)

    async def insert_one(self, doc: Dict):
        if '_id' not in doc:
            doc['_id'] = str(uuid.uuid4())
        self._data.append(doc)

    async def update_one(self, query: Dict, update: Dict, upsert: bool = False):
        for doc in self._data:
            match = True
            for k, v in query.items():
                if doc.get(k) != v:
                    match = False
                    break
            if match:
                if '$set' in update:
                    doc.update(update['$set'])
                return
        if upsert:
            new_doc = {**query}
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
    def __init__(self):
        self._collections = {}

    def __getattr__(self, name):
        if name not in self._collections:
            self._collections[name] = MemoryCollection()
        return self._collections[name]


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
            logging.warning("MongoDB connection failed, falling back to memory storage")
            global db
            db = MemoryDB()
    import asyncio
    asyncio.get_event_loop().run_until_complete(check_mongo())
except Exception:
    logging.warning("Using memory storage (MongoDB not available)")
    db = MemoryDB()

app = FastAPI()
api_router = APIRouter(prefix="/api")


# ---------- Models ----------
class GameSave(BaseModel):
    player_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    day: int = 1
    ai_core_level: int = 1
    score: int = 0
    resources: Dict[str, int] = Field(default_factory=lambda: {"metal": 0, "energy": 0, "blueprint": 0, "ancient_key": 0})
    unlocked_tech: List[str] = Field(default_factory=list)
    season_completed: bool = False
    updated_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class SaveRequest(BaseModel):
    player_id: Optional[str] = None
    name: str
    day: int
    ai_core_level: int
    score: int
    resources: Dict[str, int]
    unlocked_tech: List[str]
    season_completed: bool = False
    # extended fields (optional)
    died: Optional[bool] = False
    faction: Optional[str] = None
    completed_quests: Optional[List[str]] = None
    bosses_killed: Optional[List[str]] = None
    pvpMode: Optional[bool] = False
    pvp_win: Optional[bool] = False
    pvp_kills: Optional[int] = 0
    raidMode: Optional[bool] = False
    raid_win: Optional[bool] = False
    faction_rep: Optional[int] = 0
    alliance_id: Optional[str] = None
    clones: Optional[List[str]] = None
    shop_items: Optional[List[str]] = None
    online_win: Optional[bool] = False


class AllianceCreate(BaseModel):
    name: str
    motto: Optional[str] = ""
    faction: Optional[str] = None
    founder_id: str
    founder_name: str


class AllianceJoin(BaseModel):
    player_id: str
    player_name: str


class AllianceContribute(BaseModel):
    player_id: str
    player_name: str
    metal: int = 0
    energy: int = 0
    blueprint: int = 0


class LeaderboardEntry(BaseModel):
    name: str
    score: int
    day: int
    ai_core_level: int
    season_completed: bool
    submitted_at: str


# ---------- Routes ----------
@api_router.get("/")
async def root():
    return {"message": "Star Sea Expedition API"}


@api_router.post("/game/save")
async def save_game(req: SaveRequest):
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
    return {"player_id": pid, "saved": True}


# ---------- Alliance Endpoints ----------
@api_router.get("/alliances")
async def list_alliances():
    rows = await db.alliances.find({}, {"_id": 0}).sort("total_contribution", -1).to_list(50)
    return rows


@api_router.post("/alliances")
async def create_alliance(req: AllianceCreate):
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
    return doc


@api_router.get("/alliances/{aid}")
async def get_alliance(aid: str):
    doc = await db.alliances.find_one({"id": aid}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Alliance not found")
    # sort members by contribution desc
    doc["members"] = sorted(doc.get("members", []), key=lambda m: m.get("contribution", 0), reverse=True)
    return doc


@api_router.post("/alliances/{aid}/join")
async def join_alliance(aid: str, req: AllianceJoin):
    doc = await db.alliances.find_one({"id": aid})
    if not doc:
        raise HTTPException(status_code=404, detail="Alliance not found")
    members = doc.get("members", [])
    if any(m.get("id") == req.player_id for m in members):
        return {"joined": True, "alliance_id": aid}
    if len(members) >= 50:
        raise HTTPException(status_code=400, detail="Alliance is full (max 50)")
    members.append({"id": req.player_id, "name": req.player_name, "contribution": 0})
    await db.alliances.update_one({"id": aid}, {"$set": {"members": members}})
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
    client.close()


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
