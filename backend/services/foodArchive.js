// Names refer to individual SR Legacy records. Nutrition and portion weights are keyed by FDC ID.
const foods = require("../data/usda-sr-legacy.json");
const portions = require("../data/usda-portions.json");
const common = {
  173904: [
    "Rolled oats (dry)",
    "rolled oats",
    "oats",
    "oatmeal dry",
    "old fashioned oats",
  ],
  171265: ["Whole milk", "full fat milk", "milk"],
  171284: [
    "Curd (plain whole-milk yogurt)",
    "curd",
    "dahi",
    "plain yogurt",
    "plain yoghurt",
  ],
  173424: ["Boiled egg (large)", "boiled eggs", "hard boiled eggs"],
  169757: ["Cooked white rice", "cooked rice", "steamed rice"],
  171534: ["Grilled chicken breast", "grilled chicken"],
  171844: ["Chapati (plain roti)", "chapati", "roti", "chapatti"],
};
function words(name) {
  return (name.toLowerCase().match(/[a-z0-9]+/g) || []).map((w) =>
    w.length > 3 ? w.replace(/s$/, "") : w,
  );
}
const index = foods.map((row) => ({
  row,
  names: [row[1], ...(common[row[0]] || [])].map(words),
}));
function score(name, terms) {
  if (name.length === terms.length && terms.every((word, i) => word === name[i])) return 1000;
  if (!terms.every((t) => name.some((w) => w.startsWith(t)))) return 0;
  return (
    100 +
    terms.filter((t) => name.includes(t)).length * 20 +
    (name.includes(terms[0]) && name.length === terms.length ? 50 : 0) +
    (name[0] === terms[0] ? 8 : 0) -
    Math.min(name.length, 60)
  );
}
function conversions(id) {
  const result = { ...portions[id] };
  // A US customary cup contains 16 tablespoons, 48 teaspoons and 236.5882365 ml.
  if (result.cup) {
    result.tbsp ??= result.cup / 16;
    result.tsp ??= result.cup / 48;
  }
  if (result.tbsp) result.tsp ??= result.tbsp / 3;
  if (result.tsp) result.tbsp ??= result.tsp * 3;
  if (result.tbsp) result.cup ??= result.tbsp * 16;
  if (result.cup) {
    result.ml = result.cup / 236.5882365;
    result.L = result.ml * 1000;
  }
  return result;
}
function searchArchive(query) {
  const terms = [...new Set(words(query))];
  if (!terms.length) return [];
  return index
    .map(({ row, names }) => ({
      row,
      rank: Math.max(...names.map((n) => score(n, terms))),
    }))
    .filter((hit) => hit.rank)
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 20)
    .map(({ row: [id, description, kcal, protein, carbs, fat] }) => ({
      id,
      name: common[id]?.[0] || description,
      description,
      reference: { kcal, protein, carbs, fat },
      portions: conversions(id),
      source: "USDA SR Legacy",
    }));
}
module.exports = { searchArchive };
