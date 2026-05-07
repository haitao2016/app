// 星海征途 - 阵营声望商店
// REP-based cosmetic & permanent unlocks per faction

export const SHOP_ITEMS = [
  // Universal items (any faction)
  {
    id: 'badge_basic',
    name: '基础徽章',
    desc: '舰船头部显示阵营徽章',
    type: 'badge',
    cost: 15,
    minRep: 0,
    factions: ['merchants', 'warband', 'scholars'],
  },
  {
    id: 'engine_glow',
    name: '强化引擎光效',
    desc: '尾焰更亮 + 移动 +5%',
    type: 'effect',
    cost: 25,
    minRep: 20,
    factions: ['merchants', 'warband', 'scholars'],
    bonus: { speedMul: 1.05 },
  },
  // Merchant-specific
  {
    id: 'merchant_skin',
    name: '商盟金箔涂装',
    desc: '舰体金色描边 + 蓝图掉落 +5%',
    type: 'skin',
    cost: 40,
    minRep: 50,
    factions: ['merchants'],
    bonus: { blueprintMul: 1.05 },
  },
  {
    id: 'merchant_crown',
    name: '商盟冠冕',
    desc: '永久 +1 蓝图 / 击杀',
    type: 'gear',
    cost: 80,
    minRep: 100,
    factions: ['merchants'],
    bonus: { blueprintBonus: 1 },
  },
  // Warband-specific
  {
    id: 'warband_skin',
    name: '战团血焰涂装',
    desc: '舰体猩红 + 伤害 +5%',
    type: 'skin',
    cost: 40,
    minRep: 50,
    factions: ['warband'],
    bonus: { dmgMul: 1.05 },
  },
  {
    id: 'warband_crown',
    name: '战团之冠',
    desc: '权限劫持范围 +50%',
    type: 'gear',
    cost: 80,
    minRep: 100,
    factions: ['warband'],
    bonus: { hijackRangeMul: 1.5 },
  },
  // Scholars-specific
  {
    id: 'scholars_skin',
    name: '学者会数据涂装',
    desc: '舰体数据流路径 + 护盾 +20',
    type: 'skin',
    cost: 40,
    minRep: 50,
    factions: ['scholars'],
    bonus: { shieldBonus: 20 },
  },
  {
    id: 'scholars_crown',
    name: '学者之冕',
    desc: '克隆舰队上限 +1',
    type: 'gear',
    cost: 80,
    minRep: 100,
    factions: ['scholars'],
    bonus: { cloneMaxBonus: 1 },
  },
];

export const getShopForFaction = (factionId) => {
  if (!factionId) return [];
  return SHOP_ITEMS.filter(i => i.factions.includes(factionId));
};

export const computeShopBonuses = (ownedIds) => {
  const result = {
    speedMul: 1, blueprintMul: 1, dmgMul: 1, blueprintBonus: 0,
    hijackRangeMul: 1, shieldBonus: 0, cloneMaxBonus: 0,
  };
  for (const id of ownedIds) {
    const it = SHOP_ITEMS.find(s => s.id === id);
    if (!it || !it.bonus) continue;
    for (const [k, v] of Object.entries(it.bonus)) {
      if (k.endsWith('Mul')) result[k] *= v;
      else result[k] += v;
    }
  }
  return result;
};
