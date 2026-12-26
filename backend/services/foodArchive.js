// USDA FoodData Central SR Legacy, April 2018. Values are per 100 g edible portion.
// https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
const foods = require("../data/usda-sr-legacy.json");
function tokens(name) {
  return name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((word) => word.replace(/s$/, ""));
}
const index = foods.map((row) => ({ row, words: tokens(row[1]) }));
function searchArchive(query) {
  const terms = tokens(query);
  if (!terms.length) return [];
  return index
    .filter(({ words }) =>
      terms.every((term) => words.some((word) => word.startsWith(term))),
    )
    .sort(
      (a, b) =>
        Number(b.words[0] === terms[0]) - Number(a.words[0] === terms[0]) ||
        a.words.length - b.words.length,
    )
    .slice(0, 20)
    .map(({ row: [id, name, kcal, protein, carbs, fat] }) => ({
      id,
      name,
      reference: { kcal, protein, carbs, fat },
      source: "USDA SR Legacy",
    }));
}
module.exports = { searchArchive };
