import os, requests, uuid
BASE = os.environ['REACT_APP_BACKEND_URL'].rstrip('/')


# ---------- Health ----------
def test_root():
    r = requests.get(f"{BASE}/api/")
    assert r.status_code == 200
    assert "message" in r.json()


# ---------- Save / Load (basic legacy) ----------
def test_save_and_load():
    payload = {"name": f"TEST_{uuid.uuid4().hex[:6]}", "day": 5, "ai_core_level": 2,
               "score": 1234, "resources": {"metal":10,"energy":5,"blueprint":1,"ancient_key":0},
               "unlocked_tech": ["w1","w2"]}
    r = requests.post(f"{BASE}/api/game/save", json=payload)
    assert r.status_code == 200
    pid = r.json()["player_id"]
    assert r.json()["saved"] is True
    g = requests.get(f"{BASE}/api/game/load/{pid}")
    assert g.status_code == 200
    assert g.json()["score"] == 1234
    assert g.json()["name"] == payload["name"]


def test_load_404():
    r = requests.get(f"{BASE}/api/game/load/nonexistent_xyz_999")
    assert r.status_code == 404


# ---------- Save with new extended fields (faction / quests / bosses / pvp) ----------
def test_save_with_extended_fields_and_persistence():
    payload = {
        "name": f"TEST_EXT_{uuid.uuid4().hex[:5]}",
        "day": 12, "ai_core_level": 3, "score": 5500,
        "resources": {"metal":50,"energy":40,"blueprint":3,"ancient_key":1},
        "unlocked_tech": ["w1","s1","e1"],
        "season_completed": False,
        "died": False,
        "faction": "warband",
        "completed_quests": ["q1","q2"],
        "bosses_killed": ["echo"],
        "pvpMode": False,
        "pvp_win": False,
        "pvp_kills": 0,
    }
    r = requests.post(f"{BASE}/api/game/save", json=payload)
    assert r.status_code == 200, r.text
    pid = r.json()["player_id"]
    g = requests.get(f"{BASE}/api/game/load/{pid}")
    assert g.status_code == 200
    data = g.json()
    assert data["faction"] == "warband"
    assert data["completed_quests"] == ["q1","q2"]
    assert data["bosses_killed"] == ["echo"]
    assert data["score"] == 5500


# ---------- Leaderboard with PvP fields ----------
def test_leaderboard_basic_sort():
    payload = {"name": f"TEST_LB_{uuid.uuid4().hex[:5]}", "day": 30, "ai_core_level": 3,
               "score": 9999, "resources": {"metal":0,"energy":0,"blueprint":0,"ancient_key":0},
               "unlocked_tech": [], "season_completed": True}
    r = requests.post(f"{BASE}/api/leaderboard", json=payload)
    assert r.status_code == 200
    assert r.json()["submitted"] is True
    g = requests.get(f"{BASE}/api/leaderboard")
    assert g.status_code == 200
    rows = g.json()
    assert isinstance(rows, list)
    # Verify sort desc
    if len(rows) > 1:
        for i in range(len(rows)-1):
            assert rows[i]["score"] >= rows[i+1]["score"]
    assert any(x["name"] == payload["name"] for x in rows)


def test_leaderboard_with_pvp_fields():
    payload = {
        "name": f"TEST_PVP_{uuid.uuid4().hex[:5]}",
        "day": 1, "ai_core_level": 2, "score": 4200,
        "resources": {"metal":0,"energy":0,"blueprint":0,"ancient_key":0},
        "unlocked_tech": [],
        "season_completed": False,
        "faction": "scholars",
        "pvpMode": True,
        "pvp_win": True,
        "pvp_kills": 7,
    }
    r = requests.post(f"{BASE}/api/leaderboard", json=payload)
    assert r.status_code == 200
    g = requests.get(f"{BASE}/api/leaderboard")
    assert g.status_code == 200
    rows = g.json()
    matching = [x for x in rows if x["name"] == payload["name"]]
    assert len(matching) >= 1
    e = matching[0]
    assert e.get("is_pvp") is True
    assert e.get("pvp_win") is True
    assert e.get("pvp_kills") == 7
    assert e.get("faction") == "scholars"


def test_leaderboard_defaults_for_non_pvp():
    payload = {"name": f"TEST_NPVP_{uuid.uuid4().hex[:5]}", "day": 10, "ai_core_level": 2,
               "score": 100, "resources": {"metal":0,"energy":0,"blueprint":0,"ancient_key":0},
               "unlocked_tech": [], "season_completed": False, "faction": "merchants"}
    r = requests.post(f"{BASE}/api/leaderboard", json=payload)
    assert r.status_code == 200
    g = requests.get(f"{BASE}/api/leaderboard")
    rows = g.json()
    e = next(x for x in rows if x["name"] == payload["name"])
    assert e["is_pvp"] is False
    assert e["pvp_kills"] == 0
    assert e["faction"] == "merchants"
