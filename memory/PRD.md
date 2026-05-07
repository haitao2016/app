# 星海征途 (Star Sea Expedition) - PRD

## Original Problem Statement
用 PDF 创建游戏 — 基于《星海征途》游戏设计文档(GDD)构建可玩游戏。

## User Choices (2026-01)
- 范围: 单人原型版(浓缩核心玩法)
- 视觉风格: 深空蓝紫 + 霓虹科幻
- 战斗视角: 2D 俯视星图 + 实时战术
- 后端: 是,MongoDB 存档 + 排行榜

## Architecture
- Frontend: React 19 + HTML5 Canvas (custom game engine in /app/frontend/src/game/Game.js)
- Backend: FastAPI + Motor (MongoDB async)
- Storage: MongoDB collections `saves` (player progress), `leaderboard` (submitted scores)

## User Personas
- 单人玩家:体验 30 天赛季,在三环星图中探索/采集/战斗,提交分数到全球排行榜

## Core Requirements (from GDD)
- AI 核心玩家身份与升级系统(LV.1-4)
- 三种资源:金属矿、能源矿、蓝图数据块(+远古算法密钥)
- 三环地图:外环安全区/中环湍流/内环核心深渊
- 实时战斗、敌人(腐化无人机/数据畸变体/远古数据守卫)
- 权限劫持机制(深度入侵):敌人血量 <25% 时可按 E 劫持获得额外蓝图
- 科技树解锁(武器/护盾/引擎/核心/权限 5 类)
- 30 天赛季制 + 死亡/归航结算

## Implemented (2026-01)
- ✅ 主菜单(指挥官代号输入、新赛季/继续/英雄名录)
- ✅ Canvas 游戏引擎:WASD 移动、鼠标瞄准、自动开火、碰撞、粒子效果
- ✅ 三环星图渲染(虚线边界 + 内环危险光晕 + 网格 + 星空)
- ✅ 资源采集(矿石爆破 + 物理吸附 pickup)
- ✅ 三种敌人 AI(保持射程距离,围绕玩家)
- ✅ 权限劫持(E 键,残血敌人,获得额外蓝图)
- ✅ 科技树(15 项,5 个分类,需求依赖 + 资源消耗)
- ✅ HUD:日程进度、HP/护盾、资源、AI 核心等级、当前区域、操作提示
- ✅ 小地图(右下角实时位置 + 敌人显示)
- ✅ 自动存档(每 15s + 退出方舟时)、本地存储 + 后端持久化
- ✅ 排行榜(MongoDB 持久化,按分数倒序)
- ✅ 赛季结算屏(归航/陨落/统计数据)
- ✅ 后端 4 个 API: GET /api/, POST /api/game/save, GET /api/game/load/{id}, POST/GET /api/leaderboard

## Backlog / Future
- P1: 联盟系统(同盟、共享视野、数据中继站)
- P1: 在线 PvP / 多人模式
- P2: 更丰富的 PvE Boss 战
- P2: 旗舰/克隆舰队部署(数据吞噬克隆机制)
- P2: 交易中心(玩家间拍卖)
- P2: 旁观/重放系统
- P3: 移动端触控适配

## Test Status
- Backend: 4/4 pytest (100%)
- Frontend: Playwright e2e 100% (menu→game→tech→leaderboard 全流程通过)
