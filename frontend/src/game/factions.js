// 星海征途 - 联盟阵营 + 市场系统
export const FACTIONS = [
  {
    id: 'merchants',
    name: '商盟 · Merchant Guild',
    motto: '财富即数据。',
    color: '#ffb84d',
    bonuses: { tradeDiscount: 0.15, blueprintMul: 1.10 },
    desc: '深谙数据流通之道。交易价格降低 15%, 蓝图掉落率提升 10%。',
  },
  {
    id: 'warband',
    name: '战团 · War Band',
    motto: '以炮火铭刻边界。',
    color: '#ff3a5c',
    bonuses: { dmgMul: 1.20, fireRateMul: 1.15 },
    desc: '永远战斗在前线。武器伤害 +20%, 射速 +15%。',
  },
  {
    id: 'scholars',
    name: '学者会 · Scholars Circle',
    motto: '理解,即胜利。',
    color: '#00f0ff',
    bonuses: { hijackBlueprint: 0.25, shieldRegenAdd: 3 },
    desc: '权限劫持额外蓝图 +25%, 护盾恢复速度 +3/秒。',
  },
];

export const getFaction = (id) => FACTIONS.find(f => f.id === id);

// Market: pseudo-random price fluctuation per day, seed = day
const seededRand = (seed) => {
  let x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
};

export const getMarketPrices = (day, faction) => {
  // Base prices: how many metal/energy/blueprint NPCs charge per unit
  const base = {
    metal:     { buy: 5,  sell: 3 },
    energy:    { buy: 6,  sell: 4 },
    blueprint: { buy: 28, sell: 18 },
  };
  const result = {};
  const discount = (faction && faction.bonuses.tradeDiscount) || 0;
  for (const k of Object.keys(base)) {
    const dayJitter = (seededRand(day * (k.length + 7)) - 0.5) * 0.4; // ±20%
    result[k] = {
      buy:  Math.max(1, Math.round(base[k].buy  * (1 + dayJitter) * (1 - discount))),
      sell: Math.max(1, Math.round(base[k].sell * (1 + dayJitter) * (1 + discount * 0.5))),
    };
  }
  return result;
};
