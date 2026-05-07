# 星海征途 (Star Sea Expedition) - PRD

## Original Problem Statement
用 PDF 创建游戏 — 基于《星海征途》游戏设计文档(GDD)构建可玩游戏。

## Architecture
- Frontend: React 19 + HTML5 Canvas (custom engine, ~1380 行)
- Backend: FastAPI + Motor (MongoDB async)
- Storage: 3 MongoDB collections — `saves`, `leaderboard`, `alliances`

## Iterations Summary

### v1 (2026-01) - MVP
- 主菜单 + Canvas 引擎(WASD/鼠标自动开火)
- 三环星图 + 三种敌人 + 资源采集
- 权限劫持(E)+ 5 类 15 项科技树(T)
- 30 天赛季 + 自动存档 + 排行榜 + 归航/陨落结算

### v2 (2026-01) - 加入全部扩展
- ✅ 剧情 + Boss 战(6 章节绑定天数,3 个 Boss)
- ✅ 联盟初版 + 数据中继站(3 阵营选择,B 键建造光环)
- ✅ 交易中心(J 键, 价格按日波动)
- ✅ 赛季战报分享卡(1200×675 PNG 一键下载)
- ✅ 移动端触控(虚拟摇杆 + 按钮)
- ✅ 异步 PvP 突袭(从排行榜选对手)

### v3 (2026-01) - 加入所有扩展
- ✅ **战神墙 Hall of Fame**: 排行榜 Top 3 金/银/铜边框 + "⚔ 挑战此神" 直跳 PvP
- ✅ **联盟玩家协作**: 创建 / 加入 / 贡献(metal×1+energy×2+blueprint×10), 成员贡献排行,联盟级排行榜
- ✅ **旗舰/克隆舰队 (GDD §4.3)**: 数据吞噬(劫持/Boss掉落 data fragment), 最多 3 艘僚机环绕, 自动锁敌开火
- ✅ **更多 Boss + 副本**: 新增 Boss(数据虫巢 D11、湍流之心 D21), 副本模式(4 种 raid_echo/swarm/storm/eye 重复挑战)
- ✅ **阵营声望 + 专属任务**: REP 系统 + 4 阶段解锁 + 9 个阵营专属任务
- ✅ **音效 / BGM**: Web Audio API 自合成(11 种 SFX + 3 层叠加 BGM), 全局静音切换

## Backend Endpoints
- `POST /api/game/save` — 全字段存档
- `GET /api/game/load/{player_id}`
- `POST /api/leaderboard` — 含 PvP/Raid 标记
- `GET /api/leaderboard`
- `GET /api/alliances`
- `POST /api/alliances`
- `GET /api/alliances/{id}`
- `POST /api/alliances/{id}/join`
- `POST /api/alliances/{id}/contribute`

## Test Status
- v1: 后端 4/4, 前端 100%
- v2: 后端 7/7, 前端 100%
- v3: **后端 12/12, 前端 100%, 零 console 错误**

## Future Backlog
- P1: 真正在线 PvP(WebSocket 实时对战 — 用户请求过,作为 B 选项延迟到下次迭代)
- P2: 阵营声望商店(用 REP 兑换专属武器外观)
- P2: 联盟数据中继站共享(联盟成员可使用其他成员的中继站光环)
- P2: 阵营专属技能 / Boss 副本排行榜
- P3: 音效自定义 + 背景音乐切换
