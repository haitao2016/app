# 星海征途 (Star Sea Expedition) - PRD

## Original Problem Statement
用 PDF 创建游戏 — 基于《星海征途》游戏设计文档(GDD)构建可玩游戏。

## Architecture
- Frontend: React 19 + HTML5 Canvas (custom engine, ~1600 行) + WebSocket client
- Backend: FastAPI + Motor (MongoDB async) + WebSocket endpoint
- Storage: 3 MongoDB collections — `saves`, `leaderboard`, `alliances`; PvP rooms in-memory

## Iteration Log

### v1 (2026-01) - MVP
- Canvas 引擎 + 三环星图 + 三种敌人 + 资源采集
- 权限劫持 + 5 类 15 项科技树
- 30 天赛季 + 自动存档 + 排行榜

### v2 (2026-01) - 加入全部
- 6 章剧情 + 3 Boss + 联盟初版/数据中继站 + 交易中心 + 战报分享卡 + 移动端触控 + 异步 PvP

### v3 (2026-01) - 加入所有
- 战神墙 Hall of Fame + 联盟玩家协作 + 旗舰/克隆舰队(GDD §4.3) + 2 新 Boss + 4 副本 + 阵营声望/任务 + Web Audio 音效/BGM

### v4 (2026-01) - 两者都要
- ✅ **真在线 WebSocket 实时 1v1 PvP**: /api/ws/pvp 房间码匹配, 状态/子弹/伤害实时同步, 3 分钟限时, 两浏览器真实对战已验证
- ✅ **阵营赛季争霸赛**: /api/factions/standings 聚合统计, 三阵营总分/成员/击破排行 + "本赛季统治阵营"徽章 + 下赛季 +5% 奖励预告
- ✅ **阵营声望商店 (REP Shop)**: K 键打开, 8 种阵营专属解锁(基础/中级/高级阶梯), 跨赛季持久化
- ✅ shop_items 字段持久化 MongoDB (测试反馈修复)

## Current Backend Endpoints
- POST /api/game/save / GET /api/game/load/{id}
- POST /api/leaderboard / GET /api/leaderboard
- GET /api/alliances / POST /api/alliances / GET /alliances/{id} / POST /join / POST /contribute
- GET /api/factions/standings — 阵营聚合排行
- WebSocket /api/ws/pvp — 实时 1v1 房间制对战

## Test Status
- v1: 4/4, 100%
- v2: 7/7, 100%
- v3: 12/12, 100%
- v4: **18/18 pytest (包含 WebSocket 全生命周期 + 双浏览器对战), 前端 100%, 零 console 错误**

## Future Backlog
- P2: Game.js 重构(已 ~1600 行,可拆分 entities/render/online 模块)
- P2: 联盟数据中继站共享(联盟成员可使用其他成员的中继站光环)
- P2: 阵营专属技能(基于阵营选择不同技能树)
- P2: 联盟战 / 联盟 vs 联盟攻防战
- P3: WebSocket 房间扩展 4-player 团战
- P3: Redis 替换 in-memory 房间 (生产水平扩展)
- P3: 移动端触控适配验证
