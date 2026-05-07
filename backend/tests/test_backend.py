import os, requests, uuid
BASE = os.environ.get('REACT_APP_BACKEND_URL', 'https://game-maker-916.preview.emergentagent.com').rstrip('/')

def test_root():
    r = requests.get(f"{BASE}/api/")
    assert r.status_code == 200
    assert "message" in r.json()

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

def test_leaderboard():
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
    if len(rows) > 1:
        for i in range(len(rows)-1):
            assert rows[i]["score"] >= rows[i+1]["score"]
    assert any(x["name"] == payload["name"] for x in rows)
