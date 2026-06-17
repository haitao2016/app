# 测试验证计划

## 测试目标
验证 `trae/solo-agent-f3Jk4O` 分支合并到 `origin/main` 后所做的更改

## 主要更改
1. 新增 `.env` 配置文件（MONGO_URL, DB_NAME, CORS_ORIGINS）
2. server.py 引入内存存储降级机制（MemoryDB, MemoryCollection）
3. MongoDB 连接失败时自动切换到内存存储

## 测试范围

### 1. 环境准备
- [x] 检查 Python 版本 (3.14.4)
- [x] 安装依赖 (requirements.txt)
- [x] 验证环境变量配置

### 2. 内存存储降级功能测试
- [ ] 测试 MemoryCollection.find_one()
- [ ] 测试 MemoryCollection.find()
- [ ] 测试 MemoryCollection.insert_one()
- [ ] 测试 MemoryCollection.update_one()
- [ ] 测试 MemoryCollection.aggregate()
- [ ] 测试 FindCursor 和 AggregateCursor

### 3. 数据库回退机制测试
- [ ] 验证 MongoDB 不可用时自动降级
- [ ] 验证降级模式下所有 API 功能正常

### 4. 现有功能回归测试
- [ ] 游戏保存/加载 API (test_save_and_load)
- [ ] 扩展字段保存测试 (test_save_with_extended_fields_and_persistence)
- [ ] 排行榜 API (test_leaderboard_basic_sort)
- [ ] 公会系统 (test_alliance_create_get_join_contribute_full_flow)
- [ ] WebSocket PvP (test_ws_create_returns_4char_code)

## 测试环境配置
```bash
# 环境变量
REACT_APP_BACKEND_URL=http://localhost:8000
MONGO_URL=mongodb://localhost:27017/
DB_NAME=starsea_test
CORS_ORIGINS=http://localhost:3000,http://localhost:8000
```

## 预期结果
- 内存存储功能正常工作
- MongoDB 可用时优先使用 MongoDB
- MongoDB 不可用时自动降级到内存存储
- 所有现有 API 功能保持正常
