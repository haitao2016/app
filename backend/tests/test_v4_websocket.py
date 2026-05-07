"""v4 tests: WebSocket 1v1 PvP + faction standings + shop_items save."""
import os, json, uuid, asyncio, requests, pytest
import websockets

BASE = os.environ['REACT_APP_BACKEND_URL'].rstrip('/')
WS_BASE = BASE.replace('https://', 'wss://').replace('http://', 'ws://')
WS_URL = f"{WS_BASE}/api/ws/pvp"


# ---------- Faction standings aggregation ----------
def test_faction_standings_aggregates():
    # Seed a few entries across factions
    factions_seed = [
        ("warband", 1500, 2),
        ("warband", 2500, 5),
        ("scholars", 3000, 0),
        ("merchants", 1200, 1),
    ]
    for f, score, kills in factions_seed:
        payload = {
            "name": f"TEST_FS_{uuid.uuid4().hex[:5]}",
            "day": 5, "ai_core_level": 2, "score": score,
            "resources": {"metal":0,"energy":0,"blueprint":0,"ancient_key":0},
            "unlocked_tech": [],
            "season_completed": True,
            "faction": f,
            "pvpMode": kills > 0,
            "pvp_kills": kills,
        }
        r = requests.post(f"{BASE}/api/leaderboard", json=payload)
        assert r.status_code == 200

    r = requests.get(f"{BASE}/api/factions/standings")
    assert r.status_code == 200
    rows = r.json()
    assert isinstance(rows, list)
    assert len(rows) >= 3
    # Sorted desc by total_score
    for i in range(len(rows)-1):
        assert rows[i]["total_score"] >= rows[i+1]["total_score"]
    # Each row has the required fields
    for row in rows:
        assert "faction" in row
        assert "total_score" in row
        assert "max_score" in row
        assert "member_count" in row
        assert "completed_count" in row
        assert "kills" in row
        assert isinstance(row["total_score"], int)
        assert row["max_score"] >= 0
        assert row["member_count"] >= 1


# ---------- Save with shop_items field (extended) ----------
def test_save_accepts_shop_items_field():
    """Server should accept shop_items without 422 (Pydantic ignores extras)."""
    payload = {
        "name": f"TEST_SHOP_{uuid.uuid4().hex[:5]}",
        "day": 1, "ai_core_level": 1, "score": 0,
        "resources": {"metal":0,"energy":0,"blueprint":0,"ancient_key":0},
        "unlocked_tech": [],
        "faction": "scholars",
        "shop_items": ["repair_kit","scope_mk1"],
    }
    r = requests.post(f"{BASE}/api/game/save", json=payload)
    assert r.status_code == 200, r.text
    assert r.json().get("saved") is True


# ---------- WebSocket: create room ----------
@pytest.mark.asyncio
async def test_ws_create_returns_4char_code():
    async with websockets.connect(WS_URL) as ws:
        await ws.send(json.dumps({"type":"create","name":"Host","faction":"warband"}))
        raw = await asyncio.wait_for(ws.recv(), timeout=5)
        msg = json.loads(raw)
        assert msg["type"] == "created"
        assert "code" in msg
        code = msg["code"]
        assert isinstance(code, str)
        assert len(code) == 4
        assert code == code.upper()


# ---------- WebSocket: full match flow (host + guest matched, relay, peer_left) ----------
@pytest.mark.asyncio
async def test_ws_full_match_relay_and_peer_left():
    host = await websockets.connect(WS_URL)
    guest = await websockets.connect(WS_URL)
    try:
        await host.send(json.dumps({"type":"create","name":"HostP","faction":"warband"}))
        created = json.loads(await asyncio.wait_for(host.recv(), timeout=5))
        assert created["type"] == "created"
        code = created["code"]

        await guest.send(json.dumps({"type":"join","code":code,"name":"GuestP","faction":"scholars"}))

        host_matched = json.loads(await asyncio.wait_for(host.recv(), timeout=5))
        guest_matched = json.loads(await asyncio.wait_for(guest.recv(), timeout=5))

        assert host_matched["type"] == "matched"
        assert host_matched["role"] == "host"
        assert host_matched["peer"]["name"] == "GuestP"
        assert host_matched["peer"]["faction"] == "scholars"

        assert guest_matched["type"] == "matched"
        assert guest_matched["role"] == "guest"
        assert guest_matched["peer"]["name"] == "HostP"
        assert guest_matched["peer"]["faction"] == "warband"

        # Relay: host sends bullet -> guest receives with from=host
        await host.send(json.dumps({"type":"bullet","x":10,"y":20,"vx":0,"vy":-5}))
        relayed = json.loads(await asyncio.wait_for(guest.recv(), timeout=5))
        assert relayed["type"] == "bullet"
        assert relayed["from"] == "host"
        assert relayed["x"] == 10

        # Relay: guest sends state -> host receives
        await guest.send(json.dumps({"type":"state","x":50,"y":60,"hp":80}))
        state_relay = json.loads(await asyncio.wait_for(host.recv(), timeout=5))
        assert state_relay["type"] == "state"
        assert state_relay["from"] == "guest"
        assert state_relay["hp"] == 80

        # Relay: hit message
        await host.send(json.dumps({"type":"hit","damage":15}))
        hit_relay = json.loads(await asyncio.wait_for(guest.recv(), timeout=5))
        assert hit_relay["type"] == "hit"
        assert hit_relay["from"] == "host"
        assert hit_relay["damage"] == 15

        # Disconnect host -> guest gets peer_left
        await host.close()
        peer_left = json.loads(await asyncio.wait_for(guest.recv(), timeout=5))
        assert peer_left["type"] == "peer_left"
    finally:
        try: await host.close()
        except: pass
        try: await guest.close()
        except: pass


# ---------- WebSocket: invalid code returns error ----------
@pytest.mark.asyncio
async def test_ws_join_invalid_code_returns_error():
    async with websockets.connect(WS_URL) as ws:
        await ws.send(json.dumps({"type":"join","code":"ZZZZ","name":"X"}))
        msg = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
        assert msg["type"] == "error"
        assert "message" in msg


# ---------- WebSocket: room full rejects 3rd joiner ----------
@pytest.mark.asyncio
async def test_ws_room_full_rejects_third():
    host = await websockets.connect(WS_URL)
    guest = await websockets.connect(WS_URL)
    third = await websockets.connect(WS_URL)
    try:
        await host.send(json.dumps({"type":"create","name":"H"}))
        code = json.loads(await asyncio.wait_for(host.recv(), timeout=5))["code"]
        await guest.send(json.dumps({"type":"join","code":code,"name":"G"}))
        # drain matched messages
        await asyncio.wait_for(host.recv(), timeout=5)
        await asyncio.wait_for(guest.recv(), timeout=5)
        # third tries
        await third.send(json.dumps({"type":"join","code":code,"name":"T"}))
        msg = json.loads(await asyncio.wait_for(third.recv(), timeout=5))
        assert msg["type"] == "error"
    finally:
        for w in (host, guest, third):
            try: await w.close()
            except: pass
