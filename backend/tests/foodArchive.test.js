const test = require("node:test");
const assert = require("node:assert/strict");
const { searchArchive } = require("../services/foodArchive");

test("everyday queries rank the intended USDA record first", () => {
  for (const [query, id] of [
    ["rolled oats", 173904], ["oats rolled", 173904], ["whole milk", 171265],
    ["milk whole", 171265], ["curd", 171284], ["boiled eggs", 173424],
    ["cooked rice", 169757], ["grilled chicken", 171534], ["chapati", 171844],
  ]) assert.equal(searchArchive(query)[0].id, id, query);
});

test("four-food muscle gain plan uses USDA edible portion weights", () => {
  const totals = [0, 0, 0, 0];
  for (const [query, unit, quantity, expected] of [
    ["rolled oats", "g", 60, [227.4, 7.9, 40.6, 3.9]],
    ["whole milk", "ml", 250, [157.3, 8.1, 12.4, 8.4]],
    ["boiled eggs", "piece", 2, [155, 12.6, 1.1, 10.6]],
    ["cooked rice", "g", 250, [325, 6.7, 70.4, 0.7]],
  ]) {
    const food = searchArchive(query)[0];
    const grams = quantity * (unit === "g" ? 1 : food.portions[unit]);
    const values = ["kcal","protein","carbs","fat"].map(k => Math.round(food.reference[k] * grams / 10) / 10);
    assert.deepEqual(values, expected, query);
    values.forEach((v,i) => { totals[i] += v; });
  }
  assert.deepEqual(totals.map(v => Number(v.toFixed(1))), [864.7,35.3,124.5,23.6]);
  assert.equal(searchArchive("grilled chicken")[0].portions.ml, undefined);
});
