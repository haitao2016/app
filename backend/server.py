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
        "completed_quests": req.completed_quests or [],
        "bosses_killed": req.bosses_killed or [],
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.saves.update_one({"player_id": pid}, {"$set": doc}, upsert=True)
    return {"player_id": pid, "saved": True}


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
