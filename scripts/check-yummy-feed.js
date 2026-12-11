"use strict";

const assert = require("node:assert/strict");
const { buildGuideFromData, getEmbedUrl } = require("./build-guide.js");

const schedule = [{
  anime_id: 42,
  anime_url: "sample-anime",
  title: "Проверка",
  episodes: { aired: 2, count: 2 }
}];
const details = [{
  id: 42,
  title: "Проверка",
  genres: [{ title: "Фантастика" }],
  videos: [
    { number: "1", duration: 1200, iframe_url: "https://embed.example/episode/1" },
    { number: "2", duration: 1200, iframe_url: "https://embed.example/episode/2" },
    { number: "3", duration: 1200, iframe_url: "https://embed.example/episode/3" }
  ]
}];

const guide = buildGuideFromData(schedule, details);
assert.strictEqual(guide.channels.length, 1);
assert.strictEqual(guide.channels[0].id, "yummy-ongoing");
assert.strictEqual(guide.channels[0].programs.reduce((sum, item) => sum + item.durationMinutes, 0), 1440);
assert.ok(guide.channels[0].programs.every((item) => item.embedUrl && !item.playbackUrl));
assert.ok(guide.channels[0].programs.every((item) => item.episodeEnd <= 2));
assert.strictEqual(guide.series[0].parts[0].episodeCount, 2);
assert.strictEqual(getEmbedUrl("http://embed.example/video"), null);

console.log("YummyAnime feed maps documented iframe URLs into a full-day guide.");
