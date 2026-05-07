from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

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
