"use strict";

// Проверка готовой сетки: node scripts/check-guide.js [dist/api/v1/guide.json]
// Используется и локально, и в GitHub Actions перед публикацией.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const file = path.resolve(process.argv[2] || "dist/api/v1/guide.json");
const guide = JSON.parse(fs.readFileSync(file, "utf8"));

function isHttps(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

assert.strictEqual(guide.version, 1, "version должен быть 1");
assert.strictEqual(guide.timezone, "local");
assert.ok(Array.isArray(guide.channels) && guide.channels.length > 0, "в сетке нет каналов");

const channelIds = new Set();
const programIds = new Set();
guide.channels.forEach((channel) => {
  assert.ok(channel.id && channel.name && channel.logo, "у канала нет id/name/logo");
  assert.ok(!channelIds.has(channel.id), "повторяющийся id канала: " + channel.id);
  channelIds.add(channel.id);
  assert.ok(Array.isArray(channel.programs) && channel.programs.length > 0, "пустой канал: " + channel.name);

  let expectedStart = 0;
  channel.programs.forEach((program) => {
    assert.ok(!programIds.has(program.id), "повторяющийся id передачи: " + program.id);
    programIds.add(program.id);
    assert.ok(program.title, "у передачи нет названия");
    assert.strictEqual(program.startMinute, expectedStart, channel.name + ": передачи должны идти подряд");
    assert.ok(program.durationMinutes > 0, "нулевая длительность");
    assert.ok(isHttps(program.playbackUrl) || isHttps(program.embedUrl),
      channel.name + ": нет HTTPS-ссылки на видео или плеер у «" + program.title + "»");
    expectedStart += program.durationMinutes;
  });
  assert.strictEqual(expectedStart, 1440, channel.name + ": сетка должна покрывать ровно сутки");
});

const names = guide.channels.map((channel) => channel.name);
["Онгоинги", "Топ аниме", "Фильмы"].forEach((required) => {
  if (!names.includes(required)) {
    console.warn("Внимание: нет канала «" + required + "»");
  }
});

console.log("Сетка корректна: " + guide.channels.length + " каналов — " + names.join(", "));
