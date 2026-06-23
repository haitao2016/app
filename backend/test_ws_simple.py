#!/usr/bin/env python3
"""Simple WebSocket test script."""
import asyncio
import websockets
import json

async def test_websocket():
    url = "ws://localhost:8000/api/ws/pvp"
    print(f"Testing WebSocket connection to {url}")

    try:
        async with websockets.connect(url) as ws:
            print("✓ Connected successfully")

            # Test create room
            await ws.send(json.dumps({
                "type": "create",
                "name": "TestHost",
                "faction": "warband"
            }))
            response = await asyncio.wait_for(ws.recv(), timeout=5)
            msg = json.loads(response)
            print(f"✓ Create room response: {msg}")

            if msg.get("type") == "created":
                code = msg.get("code")
                print(f"✓ Room created with code: {code}")

                # Test join as guest
                async with websockets.connect(url) as guest_ws:
                    await guest_ws.send(json.dumps({
                        "type": "join",
                        "code": code,
                        "name": "TestGuest",
                        "faction": "scholars"
                    }))

                    # Wait for matched on both sides
                    host_matched = await asyncio.wait_for(ws.recv(), timeout=5)
                    guest_matched = await asyncio.wait_for(guest_ws.recv(), timeout=5)

                    print(f"✓ Host matched: {json.loads(host_matched)}")
                    print(f"✓ Guest matched: {json.loads(guest_matched)}")

                print("✓ WebSocket test passed!")
            else:
                print(f"✗ Unexpected response: {msg}")

    except Exception as e:
        print(f"✗ WebSocket test failed: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(test_websocket())
