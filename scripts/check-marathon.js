"use strict";

const assert = require("node:assert/strict");
const marathon = require("../marathon-core.js");

const series = {
  id: "star-archive",
  parts: [
    { id: "season-1", title: "Сезон 1", episodeCount: 12 },
    { id: "season-2", title: "Сезон 2", episodeCount: 6 }
  ]
};
assert.strictEqual(marathon.getEpisodeCount(series, 0), 12);
assert.strictEqual(marathon.getEpisodeCount(series, 1), 6);
assert.deepStrictEqual(marathon.getNextEpisode(series, 0, 12), { part: 1, episode: 1 });
assert.deepStrictEqual(marathon.getNextEpisode(series, 1, 5), { part: 1, episode: 6 });
assert.strictEqual(marathon.getNextEpisode(series, 1, 6), null);
assert.strictEqual(marathon.getNextEpisode(series, 1, 7), null);

assert.strictEqual(marathon.getEpisodeCount({ episodes: "10 серий" }, 0), 10);
assert.deepStrictEqual(
  marathon.getNextEpisode({ episodes: "10 серий" }, 0, 10),
  null,
  "one-part series should retain the existing episode-count fallback"
);

console.log("Marathon counts match; part transitions are valid.");
