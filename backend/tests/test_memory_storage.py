"""Unit tests for memory storage fallback functionality."""
import pytest
import asyncio
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from server import MemoryCollection, FindCursor, AggregateCursor, MemoryDB


@pytest.fixture
def memory_collection():
    """Create a fresh MemoryCollection instance."""
    return MemoryCollection()


@pytest.fixture
def memory_db():
    """Create a fresh MemoryDB instance."""
    return MemoryDB()


class TestMemoryCollection:
    """Test MemoryCollection operations."""

    @pytest.mark.asyncio
    async def test_insert_and_find_one(self, memory_collection):
        """Test basic insert and find_one operations."""
        doc = {"player_id": "test1", "name": "TestPlayer", "score": 100}
        await memory_collection.insert_one(doc)

        result = await memory_collection.find_one({"player_id": "test1"})
        assert result is not None
        assert result["name"] == "TestPlayer"
        assert result["score"] == 100

    @pytest.mark.asyncio
    async def test_find_one_not_found(self, memory_collection):
        """Test find_one returns None when document not found."""
        result = await memory_collection.find_one({"player_id": "nonexistent"})
        assert result is None

    @pytest.mark.asyncio
    async def test_find_one_with_projection(self, memory_collection):
        """Test find_one with projection."""
        doc = {"player_id": "test2", "name": "Player2", "score": 200, "faction": "warband"}
        await memory_collection.insert_one(doc)

        result = await memory_collection.find_one({"player_id": "test2"}, {"_id": 0})
        assert result is not None
        assert "player_id" in result
        assert "_id" not in result  # projection works

    @pytest.mark.asyncio
    async def test_find_multiple_documents(self, memory_collection):
        """Test finding multiple documents."""
        await memory_collection.insert_one({"player_id": "p1", "score": 100})
        await memory_collection.insert_one({"player_id": "p2", "score": 200})
        await memory_collection.insert_one({"player_id": "p3", "score": 300})

        cursor = memory_collection.find({"score": {"$gte": 150}})
        results = await cursor.to_list()
        assert len(results) == 2
        assert all(doc["score"] >= 150 for doc in results)

    @pytest.mark.asyncio
    async def test_update_one_existing(self, memory_collection):
        """Test updating an existing document."""
        await memory_collection.insert_one({"player_id": "test3", "score": 100})

        await memory_collection.update_one(
            {"player_id": "test3"},
            {"$set": {"score": 150}}
        )

        result = await memory_collection.find_one({"player_id": "test3"})
        assert result["score"] == 150

    @pytest.mark.asyncio
    async def test_update_one_upsert(self, memory_collection):
        """Test upsert when document doesn't exist."""
        await memory_collection.update_one(
            {"player_id": "new_player"},
            {"$set": {"score": 500}},
            upsert=True
        )

        result = await memory_collection.find_one({"player_id": "new_player"})
        assert result is not None
        assert result["score"] == 500

    @pytest.mark.asyncio
    async def test_auto_id_generation(self, memory_collection):
        """Test that _id is auto-generated if not provided."""
        doc = {"name": "NoID"}
        await memory_collection.insert_one(doc)

        assert "_id" in doc
        assert len(doc["_id"]) > 0

    @pytest.mark.asyncio
    async def test_aggregate_match(self, memory_collection):
        """Test aggregation with $match stage."""
        await memory_collection.insert_one({"name": "A", "score": 100, "faction": "warband"})
        await memory_collection.insert_one({"name": "B", "score": 200, "faction": "scholars"})
        await memory_collection.insert_one({"name": "C", "score": 300, "faction": "warband"})

        pipeline = [{"$match": {"faction": "warband"}}]
        results = []
        async for row in memory_collection.aggregate(pipeline):
            results.append(row)

        assert len(results) == 2
        assert all(doc["faction"] == "warband" for doc in results)

    @pytest.mark.asyncio
    async def test_aggregate_group(self, memory_collection):
        """Test aggregation with $group stage."""
        await memory_collection.insert_one({"name": "P1", "score": 100, "faction": "warband", "pvp_kills": 5})
        await memory_collection.insert_one({"name": "P2", "score": 200, "faction": "warband", "pvp_kills": 3})
        await memory_collection.insert_one({"name": "P3", "score": 150, "faction": "scholars", "pvp_kills": 7})

        pipeline = [
            {"$group": {
                "_id": "$faction",
                "total_score": {"$sum": "$score"},
                "max_score": {"$max": "$score"},
                "kills": {"$sum": "$pvp_kills"},
            }}
        ]
        results = []
        async for row in memory_collection.aggregate(pipeline):
            results.append(row)

        assert len(results) == 2

        warband = next(r for r in results if r["_id"] == "warband")
        assert warband["total_score"] == 300
        assert warband["max_score"] == 200
        assert warband["kills"] == 8

        scholars = next(r for r in results if r["_id"] == "scholars")
        assert scholars["total_score"] == 150
        assert scholars["kills"] == 7


class TestFindCursor:
    """Test FindCursor operations."""

    @pytest.mark.asyncio
    async def test_sort_ascending(self):
        """Test sorting in ascending order."""
        cursor = FindCursor([
            {"score": 30},
            {"score": 10},
            {"score": 20},
        ])
        cursor.sort("score", 1)
        results = await cursor.to_list()
        assert [r["score"] for r in results] == [10, 20, 30]

    @pytest.mark.asyncio
    async def test_sort_descending(self):
        """Test sorting in descending order."""
        cursor = FindCursor([
            {"score": 30},
            {"score": 10},
            {"score": 20},
        ])
        cursor.sort("score", -1)
        results = await cursor.to_list()
        assert [r["score"] for r in results] == [30, 20, 10]

    @pytest.mark.asyncio
    async def test_to_list_with_limit(self):
        """Test limiting results."""
        cursor = FindCursor([
            {"score": 100},
            {"score": 200},
            {"score": 300},
        ])
        results = await cursor.to_list(limit=2)
        assert len(results) == 2
        assert results[0]["score"] == 100
        assert results[1]["score"] == 200


class TestAggregateCursor:
    """Test AggregateCursor async iteration."""

    @pytest.mark.asyncio
    async def test_async_iteration(self):
        """Test async iteration over aggregate results."""
        cursor = AggregateCursor([{"a": 1}, {"a": 2}, {"a": 3}])
        results = []
        async for item in cursor:
            results.append(item)
        assert len(results) == 3
        assert [r["a"] for r in results] == [1, 2, 3]


class TestMemoryDB:
    """Test MemoryDB collection management."""

    def test_lazy_collection_creation(self, memory_db):
        """Test that collections are created lazily."""
        # Access a non-existent collection
        saves = memory_db.saves
        assert isinstance(saves, MemoryCollection)

    def test_same_collection_instance(self, memory_db):
        """Test that accessing the same collection returns the same instance."""
        saves1 = memory_db.saves
        saves2 = memory_db.saves
        assert saves1 is saves2

    def test_different_collections(self, memory_db):
        """Test that different collections are separate."""
        saves = memory_db.saves
        alliances = memory_db.alliances
        assert saves is not alliances


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
