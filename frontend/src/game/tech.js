// Tech tree definition for 星海征途
export const TECH_TREE = [
  // Weapons
  { id: 'w1', cat: '武器', name: '量子脉冲炮 I', effect: '基础脉冲, 伤害 +0', cost: { blueprint: 0 }, requires: [], starter: true },
  { id: 'w2', cat: '武器', name: '量子脉冲炮 II', effect: '伤害 +25%, 射速 +20%', cost: { blueprint: 4 }, requires: ['w1'] },
  { id: 'w3', cat: '武器', name: '裂变射线', effect: '射程 +40%, 穿透 +1', cost: { blueprint: 8 }, requires: ['w2'] },
  { id: 'w4', cat: '武器', name: '湮灭主炮', effect: '伤害 +60%, 子弹分裂', cost: { blueprint: 14, ancient_key: 1 }, requires: ['w3'] },

  // Defense
  { id: 'd1', cat: '护盾', name: '基础能量护盾', effect: '护盾 +60', cost: { blueprint: 3 }, requires: [] },
  { id: 'd2', cat: '护盾', name: '相位护盾', effect: '护盾 +120, 自动回复', cost: { blueprint: 7 }, requires: ['d1'] },
  { id: 'd3', cat: '护盾', name: '维度屏障', effect: '护盾 +220, 减伤 20%', cost: { blueprint: 12, ancient_key: 1 }, requires: ['d2'] },

  // Engine
  { id: 'e1', cat: '引擎', name: '离子推进', effect: '速度 +25%', cost: { blueprint: 3 }, requires: [] },
  { id: 'e2', cat: '引擎', name: '曲速引擎', effect: '速度 +50%, 转向 +30%', cost: { blueprint: 8 }, requires: ['e1'] },

  // Core
  { id: 'c1', cat: '核心', name: 'AI核心 LV.2', effect: 'HP +80, 解锁中环', cost: { blueprint: 5 }, requires: [] },
  { id: 'c2', cat: '核心', name: 'AI核心 LV.3', effect: 'HP +160, 解锁内环', cost: { blueprint: 10 }, requires: ['c1'] },
  { id: 'c3', cat: '核心', name: 'AI核心 LV.4', effect: 'HP +280, 全属性 +10%', cost: { blueprint: 18, ancient_key: 2 }, requires: ['c2'] },

  // Special - hijacking
  { id: 's1', cat: '权限', name: '深度入侵 I', effect: '解锁 [E] 权限劫持', cost: { blueprint: 6 }, requires: [], hijack: 1 },
  { id: 's2', cat: '权限', name: '深度入侵 II', effect: '劫持范围 +50%, 蓝图掉落 +1', cost: { blueprint: 12 }, requires: ['s1'], hijack: 2 },
];

export const getTech = (id) => TECH_TREE.find(t => t.id === id);

export const techStats = (owned) => {
  const s = {
    dmgMul: 1, fireRateMul: 1, range: 460, pierce: 0, splitShot: false,
    shieldMax: 0, shieldRegen: 0, dmgReduce: 0,
    speedMul: 1, turnMul: 1,
    hpBonus: 0, allBonus: 1,
    hijackUnlocked: false, hijackRange: 90, blueprintBonus: 0,
    aiCoreLevel: 1,
  };
  for (const id of owned) {
    const t = getTech(id);
    if (!t) continue;
    if (id === 'w2') { s.dmgMul *= 1.25; s.fireRateMul *= 1.2; }
    if (id === 'w3') { s.dmgMul *= 1.25; s.fireRateMul *= 1.2; s.range = 640; s.pierce = 1; }
    if (id === 'w4') { s.dmgMul *= 1.6 * 1.25; s.fireRateMul *= 1.2; s.range = 640; s.pierce = 1; s.splitShot = true; }
    if (id === 'd1') s.shieldMax += 60;
    if (id === 'd2') { s.shieldMax += 120; s.shieldRegen = 4; }
    if (id === 'd3') { s.shieldMax += 220; s.shieldRegen = 6; s.dmgReduce = 0.2; }
    if (id === 'e1') s.speedMul *= 1.25;
    if (id === 'e2') { s.speedMul *= 1.5; s.turnMul = 1.3; }
    if (id === 'c1') { s.hpBonus += 80; s.aiCoreLevel = Math.max(s.aiCoreLevel, 2); }
    if (id === 'c2') { s.hpBonus += 160; s.aiCoreLevel = Math.max(s.aiCoreLevel, 3); }
    if (id === 'c3') { s.hpBonus += 280; s.allBonus = 1.1; s.aiCoreLevel = Math.max(s.aiCoreLevel, 4); }
    if (id === 's1') s.hijackUnlocked = true;
    if (id === 's2') { s.hijackRange = 135; s.blueprintBonus = 1; }
  }
  return s;
};

export const canAfford = (cost, resources) => {
  for (const k of Object.keys(cost)) {
    if ((resources[k] || 0) < cost[k]) return false;
  }
  return true;
};

export const requirementsMet = (tech, owned) => {
  return tech.requires.every(r => owned.includes(r));
};
