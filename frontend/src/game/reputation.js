// 星海征途 - 阵营声望 + 阵营专属任务 + 解锁
export const REP_THRESHOLDS = [
  { rep: 20,  unlock: 'badge1', name: '基础徽章', desc: '识别为忠诚成员' },
  { rep: 50,  unlock: 'skin1',  name: '阵营涂装', desc: '舰船染色' },
  { rep: 100, unlock: 'gear1',  name: '专属载具', desc: '阵营特殊武器外观' },
  { rep: 200, unlock: 'crown',  name: '阵营冠冕', desc: '顶级象征 — 仅授予功臣' },
];

// faction-specific quests (unlocked at day >= 4)
export const FACTION_QUESTS = {
  merchants: [
    { id: 'fm1', name: '商盟 · 累积贸易', desc: '在交易中心累计交易 80 单位资源', target: 80, type: 'trade_volume', rep: 25, reward: { blueprint: 6 } },
    { id: 'fm2', name: '商盟 · 蓝图收集', desc: '持有 30 蓝图', target: 30, type: 'blueprint_hold', rep: 40, reward: { ancient_key: 1, blueprint: 8 } },
    { id: 'fm3', name: '商盟 · 富甲一方', desc: '总分突破 5000', target: 5000, type: 'score', rep: 60, reward: { metal: 50, energy: 50 } },
  ],
  warband: [
    { id: 'fw1', name: '战团 · 血战十方', desc: '击破任意 25 名敌人', target: 25, type: 'kills', rep: 25, reward: { blueprint: 6 } },
    { id: 'fw2', name: '战团 · 劫持狂热', desc: '权限劫持 8 次', target: 8, type: 'hijacks', rep: 40, reward: { ancient_key: 1, blueprint: 6 } },
    { id: 'fw3', name: '战团 · 屠龙', desc: '击破任意 Boss 1 个', target: 1, type: 'bosses_killed', rep: 60, reward: { blueprint: 12, ancient_key: 2 } },
  ],
  scholars: [
    { id: 'fs1', name: '学者会 · 探索者', desc: '建造 1 座数据中继站', target: 1, type: 'relays_built', rep: 25, reward: { blueprint: 6 } },
    { id: 'fs2', name: '学者会 · 知识积累', desc: '解锁 6 项科技', target: 6, type: 'tech_unlocked', rep: 40, reward: { blueprint: 8 } },
    { id: 'fs3', name: '学者会 · 数据吞噬', desc: '克隆 2 艘僚机加入舰队', target: 2, type: 'clones_collected', rep: 60, reward: { ancient_key: 2, blueprint: 10 } },
  ],
};

export const getFactionQuests = (factionId) => FACTION_QUESTS[factionId] || [];

export const checkFactionQuest = (q, ctx) => {
  switch (q.type) {
    case 'trade_volume':     return (ctx.tradeVolume || 0) >= q.target;
    case 'blueprint_hold':   return (ctx.resources?.blueprint || 0) >= q.target;
    case 'score':            return (ctx.score || 0) >= q.target;
    case 'kills':            return (ctx.kills || 0) >= q.target;
    case 'hijacks':          return (ctx.hijacks || 0) >= q.target;
    case 'bosses_killed':    return (ctx.bossesKilled?.length || 0) >= q.target;
    case 'relays_built':     return (ctx.relayBuilt || 0) >= q.target;
    case 'tech_unlocked':    return (ctx.ownedTech?.length || 0) >= q.target;
    case 'clones_collected': return (ctx.cloneCount || 0) >= q.target;
    default: return false;
  }
};

export const getRepUnlocks = (rep) => REP_THRESHOLDS.filter(t => rep >= t.rep);
export const nextRepThreshold = (rep) => REP_THRESHOLDS.find(t => rep < t.rep);
