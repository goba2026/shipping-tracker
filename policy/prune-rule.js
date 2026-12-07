"use strict";

// Pre-registered decision rule for the instruction ablation.
// Keep the larger instruction set only when its primary score beats the
// smaller set by at least 2 points. Otherwise drop the larger set.

function median(values) {
  const nums = values.filter((v) => typeof v === "number" && Number.isFinite(v));
  if (nums.length === 0) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function mean(values) {
  const nums = values.filter((v) => typeof v === "number" && Number.isFinite(v));
  if (nums.length === 0) return null;
  return nums.reduce((sum, value) => sum + value, 0) / nums.length;
}

function shouldKeepLarger(medianLarge, medianSmall) {
  if (typeof medianLarge !== "number" || typeof medianSmall !== "number") return false;
  if (!Number.isFinite(medianLarge) || !Number.isFinite(medianSmall)) return false;
  return medianLarge - medianSmall >= 2;
}

function primaryScore(taskMedians) {
  return mean(taskMedians);
}

module.exports = { median, mean, shouldKeepLarger, primaryScore };
