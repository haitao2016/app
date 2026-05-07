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


# ---------- v3: Save with faction_rep / alliance_id / clones ----------
def test_save_v3_extended_fields():
    payload = {
        "name": f"TEST_V3_{uuid.uuid4().hex[:5]}",
        "day": 8, "ai_core_level": 2, "score": 3300,
        "resources": {"metal":20,"energy":15,"blueprint":2,"ancient_key":0},
        "unlocked_tech": ["w1"],
        "faction": "warband",
        "faction_rep": 75,
        "alliance_id": "test-alliance-uuid-123",
        "clones": ["clone1","clone2"],
        "completed_quests": ["fm1"],
        "bosses_killed": ["echo","swarm"],
    }
    r = requests.post(f"{BASE}/api/game/save", json=payload)
    assert r.status_code == 200, r.text
    pid = r.json()["player_id"]
    g = requests.get(f"{BASE}/api/game/load/{pid}")
    assert g.status_code == 200
    d = g.json()
    assert d["faction_rep"] == 75
    assert d["alliance_id"] == "test-alliance-uuid-123"
    assert d["clones"] == ["clone1","clone2"]
    assert d["bosses_killed"] == ["echo","swarm"]


# ---------- v3: Alliance flow ----------
def test_alliance_create_get_join_contribute_full_flow():
    founder_id = f"pioneer-{uuid.uuid4().hex[:6]}"
    create_payload = {
        "name": f"TEST_ALL_{uuid.uuid4().hex[:5]}",
        "motto": "为了星海",
        "faction": "warband",
        "founder_id": founder_id,
        "founder_name": "Pioneer",
    }
    r = requests.post(f"{BASE}/api/alliances", json=create_payload)
    assert r.status_code == 200, r.text
    a = r.json()
    assert "id" in a
    aid = a["id"]
    assert a["name"] == create_payload["name"]
    assert a["motto"] == "为了星海"
    assert a["faction"] == "warband"
    assert a["founder_id"] == founder_id
    assert a["total_contribution"] == 0
    assert len(a["members"]) == 1
    assert a["members"][0]["id"] == founder_id
    assert a["members"][0]["contribution"] == 0
    # _id should not leak
    assert "_id" not in a

    # GET alliance
    g = requests.get(f"{BASE}/api/alliances/{aid}")
    assert g.status_code == 200
    g_doc = g.json()
    assert g_doc["id"] == aid
    assert isinstance(g_doc["members"], list)
    assert "_id" not in g_doc

    # GET list - sorted by total_contribution desc
    lst = requests.get(f"{BASE}/api/alliances")
    assert lst.status_code == 200
    rows = lst.json()
    assert isinstance(rows, list)
    assert any(x["id"] == aid for x in rows)
    if len(rows) > 1:
        for i in range(len(rows)-1):
            assert rows[i].get("total_contribution",0) >= rows[i+1].get("total_contribution",0)

    # JOIN as another player
    tester_id = f"tester-{uuid.uuid4().hex[:6]}"
    j = requests.post(f"{BASE}/api/alliances/{aid}/join",
                     json={"player_id": tester_id, "player_name": "Tester"})
    assert j.status_code == 200
    assert j.json()["joined"] is True

    # Idempotent join
    j2 = requests.post(f"{BASE}/api/alliances/{aid}/join",
                      json={"player_id": tester_id, "player_name": "Tester"})
    assert j2.status_code == 200
    g2 = requests.get(f"{BASE}/api/alliances/{aid}").json()
    assert len(g2["members"]) == 2  # still 2 (no dup)

    # CONTRIBUTE - formula: metal*1 + energy*2 + blueprint*10
    c = requests.post(f"{BASE}/api/alliances/{aid}/contribute",
                     json={"player_id": tester_id, "player_name": "Tester",
                           "metal": 5, "energy": 3, "blueprint": 2})
    assert c.status_code == 200
    cj = c.json()
    expected = 5 + 3*2 + 2*10  # = 31
    assert cj["contributed"] == expected
    assert cj["total"] == expected

    # founder also contributes
    c2 = requests.post(f"{BASE}/api/alliances/{aid}/contribute",
                      json={"player_id": founder_id, "player_name": "Pioneer",
                            "metal": 10, "energy": 0, "blueprint": 0})
    assert c2.status_code == 200
    assert c2.json()["contributed"] == 10
    assert c2.json()["total"] == expected + 10

    # Verify members sorted by contribution desc on GET
    g3 = requests.get(f"{BASE}/api/alliances/{aid}").json()
    members = g3["members"]
    assert len(members) == 2
    assert members[0]["contribution"] >= members[1]["contribution"]
    # Tester should be #1 (31 > 10)
    assert members[0]["id"] == tester_id
    assert members[0]["contribution"] == 31


def test_alliance_get_404():
    r = requests.get(f"{BASE}/api/alliances/nonexistent-xyz-999")
    assert r.status_code == 404


def test_alliance_contribute_non_member_400():
    # Create alliance
    create_payload = {
        "name": f"TEST_ALL2_{uuid.uuid4().hex[:5]}",
        "founder_id": f"founder-{uuid.uuid4().hex[:6]}",
        "founder_name": "F1",
    }
    r = requests.post(f"{BASE}/api/alliances", json=create_payload)
    aid = r.json()["id"]
    # Try contribute as non-member
    c = requests.post(f"{BASE}/api/alliances/{aid}/contribute",
                     json={"player_id": "stranger-xyz", "player_name": "Stranger",
                           "metal": 1, "energy": 0, "blueprint": 0})
    assert c.status_code == 400


def test_alliance_join_404():
    r = requests.post(f"{BASE}/api/alliances/nonexistent-xyz-999/join",
                     json={"player_id": "p1", "player_name": "P1"})
    assert r.status_code == 404
