"use strict";

const assert = require("node:assert/strict");
const guide = require("../lineup-data.js");

assert.strictEqual(guide.version, 1);
assert.strictEqual(guide.timezone, "local");
assert.ok(guide.channels.length >= 2, "guide should contain multiple channels");
assert.ok(Array.isArray(guide.series) && guide.series.length > 0, "guide should contain series metadata");

const seriesById = new Map();
guide.series.forEach((series) => {
  assert.ok(series.id && series.title, "series need an ID and title");
  assert.ok(!seriesById.has(series.id), "series IDs must be unique");
  seriesById.set(series.id, series);
  assert.ok(Array.isArray(series.parts) && series.parts.length > 0, "series need at least one part");
  series.parts.forEach((part) => {
    assert.ok(part.id && part.title, "parts need an ID and title");
    assert.ok(Number.isInteger(part.episodeCount) && part.episodeCount > 0, "parts need a positive episode count");
  });
});

const ids = new Set();
guide.channels.forEach((channel) => {
  assert.ok(channel.id && channel.name && channel.logo, "each channel needs an identity and logo");
  assert.ok(Array.isArray(channel.programs) && channel.programs.length > 0, "each channel needs a schedule");
  let expectedStart = 0;
  channel.programs.forEach((program) => {
    assert.ok(!ids.has(program.id), "program IDs must be unique");
    ids.add(program.id);
    assert.strictEqual(program.startMinute, expectedStart, "schedule entries should be contiguous");
    assert.ok(program.durationMinutes > 0, "each schedule entry needs a duration");
    assert.ok(program.title && program.seriesId && program.partId, "programs need series metadata");
    const series = seriesById.get(program.seriesId);
    assert.ok(series, "programs must reference a known series");
    const part = series.parts.find((entry) => entry.id === program.partId);
    assert.ok(part, "programs must reference a known part");
    assert.strictEqual(program.partTitle, part.title, "program and series part titles should match");
    assert.ok(program.episodeStart >= 1 && program.episodeEnd <= part.episodeCount, "program episode range must fit its part");
    if (program.playbackUrl) {
      assert.match(program.playbackUrl, /^https:\/\//i, "playback URLs should use HTTPS");
      assert.ok(program.source, "playback URLs need source attribution");
    }
    if (program.embedUrl) {
      assert.match(program.embedUrl, /^https:\/\//i, "embed URLs should use HTTPS");
      assert.ok(program.source, "embed URLs need source attribution");
    }
    expectedStart += program.durationMinutes;
  });
  assert.strictEqual(expectedStart, 1440, "each channel schedule should cover a full local day");
});

const demoProgram = guide.channels
  .flatMap((channel) => channel.programs)
  .find((program) => program.id === "open-demo-clip");
assert.ok(demoProgram, "guide should contain the open video demo");
assert.strictEqual(demoProgram.source, "MDN · CC0", "demo video should identify its license/source");
assert.strictEqual(demoProgram.loopPlayback, true, "the demo channel should repeat its short clip");

console.log("Guide contract is valid: " + guide.channels.length + " channels.");
