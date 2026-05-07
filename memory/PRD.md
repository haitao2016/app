# 星海征途 (Star Sea Expedition) - PRD

## Original Problem Statement
用 PDF 创建游戏 — 基于《星海征途》游戏设计文档(GDD)构建可玩游戏。

## User Choices (2026-01)
- 范围: 单人原型版 → 加入全部扩展(v2)
- 视觉风格: 深空蓝紫 + 霓虹科幻
- 战斗视角: 2D 俯视星图 + 实时战术
- 后端: 是,MongoDB 存档 + 排行榜

## Architecture
- Frontend: React 19 + HTML5 Canvas (custom engine in /app/frontend/src/game/Game.js, ~890+ 行)
- Backend: FastAPI + Motor (MongoDB async)
- Storage: MongoDB collections `saves` (含 faction/quests/bosses), `leaderboard` (含 PvP 字段)

## v1 (2026-01) - MVP
- 主菜单/输入指挥官代号 + Canvas 引擎(WASD + 鼠标自动开火)
- 三环星图(外环/中环/内环)+ 三种敌人 + 资源采集
- 权限劫持(E)+ 5 类 15 项科技树(T)
- 30 天赛季 + 自动存档 + 排行榜 + 归航/陨落结算

## v2 (2026-01) - 加入全部扩展
- ✅ **剧情 + Boss 战**: 6 章节主线绑定天数, 3 个 Boss(湍流尸骸 D6 / 畸变源核 D15 / 深渊之眼 D26), Boss 多重弹幕模式(ring/spread/omni), Q 键查看任务日志
- ✅ **联盟 + 数据中继站**: 第 1 日选 3 阵营(商盟/战团/学者会), 各有专属加成; B 键消耗 20 金属+15 能源+3 蓝图建造中继站, 200 半径光环(伤害 +20%, 护盾恢复 +50%)
- ✅ **交易中心**: J 键开启, 价格按日波动(种子伪随机), 阵营商盟自动 -15% 折扣
- ✅ **赛季战报分享卡**: 1200×675 Canvas 渲染 PNG 一键下载, 含分数/天数/AI 核心/势力徽记/飞船图标 + Web Share API 集成
- ✅ **移动端触控**: 自动检测触屏, 左下虚拟摇杆 + 右下开火/劫持按钮 + 顶部任务/科技/交易/建造/方舟按钮
- ✅ **异步 PvP 突袭**: 主菜单"异步突袭"按钮, 从排行榜选对手, 5 分钟限时精英波次(基于对手 LV 增强敌人), 胜利获得蓝图与额外积分

## Backend Endpoints (v2)
- POST /api/game/save - 存档(扩展字段 faction/completed_quests/bosses_killed/pvpMode/pvp_win/pvp_kills)
- GET /api/game/load/{player_id} - 读档
- POST /api/leaderboard - 提交战绩(支持 PvP 标记)
- GET /api/leaderboard - 排行榜(按分数倒序)

## Test Status
- v1: 后端 4/4 pytest, 前端 100%
- v2: 后端 7/7 pytest, 前端 100% (alliance/quest/trade/relay/pvp/share 全流程)
- 零 console 错误

## Future Backlog (持续收口)
- P1: 联盟玩家协作(目前 NPC 阵营,GDD 第 8 章描述的同盟实时协作待做)
- P1: 真正在线 PvP(WebSocket 实时对战)
- P2: 旗舰/克隆舰队部署(数据吞噬克隆机制 GDD §4.3)
- P2: 更多 Boss 战 + 内环远古守卫副本
- P2: 阵营声望系统 + 阵营专属任务
- P3: 音效/BGM
