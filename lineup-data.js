"use strict";

var guide = {
  version: 1,
  timezone: "local",
  series: [
    { id: "star-archive", title: "Звёздный архив", parts: [{ id: "season-1", title: "Сезон 1", episodeCount: 12 }, { id: "season-2", title: "Сезон 2", episodeCount: 6 }] },
    { id: "wind-garden", title: "Сад ветров", parts: [{ id: "season-1", title: "Сезон 1", episodeCount: 10 }] },
    { id: "paper-moon", title: "Бумажная луна", parts: [{ id: "season-1", title: "Сезон 1", episodeCount: 8 }, { id: "season-2", title: "Сезон 2", episodeCount: 6 }] },
    { id: "blue-comet", title: "Синий комет", parts: [{ id: "season-1", title: "Сезон 1", episodeCount: 13 }, { id: "season-2", title: "Сезон 2", episodeCount: 6 }] },
    { id: "quiet-signal", title: "Тихий сигнал", parts: [{ id: "season-1", title: "Сезон 1", episodeCount: 9 }] },
    { id: "summer-station", title: "Летняя станция", parts: [{ id: "season-1", title: "Сезон 1", episodeCount: 11 }] },
    { id: "ember-fox", title: "Лисёнок и искра", parts: [{ id: "season-1", title: "Сезон 1", episodeCount: 7 }] },
    { id: "cloud-notes", title: "Записки облаков", parts: [{ id: "season-1", title: "Сезон 1", episodeCount: 10 }] },
    { id: "sample-clip", title: "Цветы · демо-ролик", parts: [{ id: "clip", title: "Ролик", episodeCount: 1 }] }
  ],
  channels: [
    {
      id: "hoshi",
      name: "Звёздный эфир",
      logo: "星",
      glyph: "星",
      accent: "#d3a9ff",
      background: "linear-gradient(145deg, #382d61, #171827)",
      programs: [
        { id: "hoshi-00", startMinute: 0, durationMinutes: 180, title: "Ночные истории", seriesId: "star-archive", partId: "season-1", partTitle: "Сезон 1", episodeStart: 1, episodeEnd: 4, genre: "Фантастика" },
        { id: "hoshi-03", startMinute: 180, durationMinutes: 180, title: "Звёздный архив", seriesId: "star-archive", partId: "season-1", partTitle: "Сезон 1", episodeStart: 5, episodeEnd: 8, genre: "Фантастика" },
        { id: "hoshi-06", startMinute: 360, durationMinutes: 180, title: "Сигнал с орбиты", seriesId: "quiet-signal", partId: "season-1", partTitle: "Сезон 1", episodeStart: 1, episodeEnd: 4, genre: "Фантастика" },
        { id: "hoshi-09", startMinute: 540, durationMinutes: 180, title: "Звёздный архив", seriesId: "star-archive", partId: "season-1", partTitle: "Сезон 1", episodeStart: 9, episodeEnd: 12, genre: "Фантастика" },
        { id: "hoshi-12", startMinute: 720, durationMinutes: 180, title: "Записки облаков", seriesId: "cloud-notes", partId: "season-1", partTitle: "Сезон 1", episodeStart: 1, episodeEnd: 5, genre: "Фантастика" },
        { id: "hoshi-15", startMinute: 900, durationMinutes: 180, title: "Сигнал с орбиты", seriesId: "quiet-signal", partId: "season-1", partTitle: "Сезон 1", episodeStart: 5, episodeEnd: 9, genre: "Фантастика" },
        { id: "hoshi-18", startMinute: 1080, durationMinutes: 180, title: "Звёздный архив", seriesId: "star-archive", partId: "season-2", partTitle: "Сезон 2", episodeStart: 1, episodeEnd: 6, genre: "Фантастика" },
        { id: "hoshi-21", startMinute: 1260, durationMinutes: 180, title: "Записки облаков", seriesId: "cloud-notes", partId: "season-1", partTitle: "Сезон 1", episodeStart: 6, episodeEnd: 10, genre: "Фантастика" }
      ]
    },
    {
      id: "kaze",
      name: "Ветер приключений",
      logo: "風",
      glyph: "風",
      accent: "#8ce0c1",
      background: "linear-gradient(145deg, #235c5b, #142426)",
      programs: [
        { id: "kaze-00", startMinute: 0, durationMinutes: 180, title: "Острова после заката", seriesId: "wind-garden", partId: "season-1", partTitle: "Сезон 1", episodeStart: 1, episodeEnd: 4, genre: "Приключения" },
        { id: "kaze-03", startMinute: 180, durationMinutes: 180, title: "Лисёнок и искра", seriesId: "ember-fox", partId: "season-1", partTitle: "Сезон 1", episodeStart: 1, episodeEnd: 4, genre: "Приключения" },
        { id: "kaze-06", startMinute: 360, durationMinutes: 180, title: "Сад ветров", seriesId: "wind-garden", partId: "season-1", partTitle: "Сезон 1", episodeStart: 5, episodeEnd: 8, genre: "Приключения" },
        { id: "kaze-09", startMinute: 540, durationMinutes: 180, title: "Синий комет", seriesId: "blue-comet", partId: "season-1", partTitle: "Сезон 1", episodeStart: 1, episodeEnd: 4, genre: "Приключения" },
        { id: "kaze-12", startMinute: 720, durationMinutes: 180, title: "По ту сторону карты", seriesId: "wind-garden", partId: "season-1", partTitle: "Сезон 1", episodeStart: 9, episodeEnd: 10, genre: "Приключения" },
        { id: "kaze-15", startMinute: 900, durationMinutes: 180, title: "Лисёнок и искра", seriesId: "ember-fox", partId: "season-1", partTitle: "Сезон 1", episodeStart: 5, episodeEnd: 7, genre: "Приключения" },
        { id: "kaze-18", startMinute: 1080, durationMinutes: 180, title: "Синий комет", seriesId: "blue-comet", partId: "season-2", partTitle: "Сезон 2", episodeStart: 1, episodeEnd: 6, genre: "Приключения" },
        { id: "kaze-21", startMinute: 1260, durationMinutes: 180, title: "Сад ветров", seriesId: "wind-garden", partId: "season-1", partTitle: "Сезон 1", episodeStart: 9, episodeEnd: 10, genre: "Приключения" }
      ]
    },
    {
      id: "tsuki",
      name: "Лунная пауза",
      logo: "月",
      glyph: "月",
      accent: "#ffcf9b",
      background: "linear-gradient(145deg, #665044, #24202b)",
      programs: [
        { id: "tsuki-00", startMinute: 0, durationMinutes: 180, title: "Бумажная луна", seriesId: "paper-moon", partId: "season-1", partTitle: "Сезон 1", episodeStart: 1, episodeEnd: 4, genre: "Повседневность" },
        { id: "tsuki-03", startMinute: 180, durationMinutes: 180, title: "Летняя станция", seriesId: "summer-station", partId: "season-1", partTitle: "Сезон 1", episodeStart: 1, episodeEnd: 4, genre: "Повседневность" },
        { id: "tsuki-06", startMinute: 360, durationMinutes: 180, title: "Время мастерской", seriesId: "paper-moon", partId: "season-1", partTitle: "Сезон 1", episodeStart: 5, episodeEnd: 8, genre: "Повседневность" },
        { id: "tsuki-09", startMinute: 540, durationMinutes: 180, title: "Летняя станция", seriesId: "summer-station", partId: "season-1", partTitle: "Сезон 1", episodeStart: 5, episodeEnd: 8, genre: "Повседневность" },
        { id: "tsuki-12", startMinute: 720, durationMinutes: 180, title: "Бумажная луна", seriesId: "paper-moon", partId: "season-1", partTitle: "Сезон 1", episodeStart: 1, episodeEnd: 4, genre: "Повседневность" },
        { id: "tsuki-15", startMinute: 900, durationMinutes: 180, title: "Соседний перрон", seriesId: "summer-station", partId: "season-1", partTitle: "Сезон 1", episodeStart: 9, episodeEnd: 11, genre: "Повседневность" },
        { id: "tsuki-18", startMinute: 1080, durationMinutes: 180, title: "Бумажная луна", seriesId: "paper-moon", partId: "season-2", partTitle: "Сезон 2", episodeStart: 1, episodeEnd: 6, genre: "Повседневность" },
        { id: "tsuki-21", startMinute: 1260, durationMinutes: 180, title: "Летняя станция", seriesId: "summer-station", partId: "season-1", partTitle: "Сезон 1", episodeStart: 9, episodeEnd: 11, genre: "Повседневность" }
      ]
    },
    {
      id: "open-demo",
      name: "Открытый ролик",
      logo: "映",
      glyph: "映",
      accent: "#8fc7ff",
      background: "linear-gradient(145deg, #23476a, #111b2d)",
      programs: [
        {
          id: "open-demo-clip",
          startMinute: 0,
          durationMinutes: 1440,
          title: "Цветы · демо-ролик",
          seriesId: "sample-clip",
          partId: "clip",
          partTitle: "Ролик",
          episodeStart: 1,
          episodeEnd: 1,
          genre: "Демо · CC0",
          source: "MDN · CC0",
          playbackUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
          loopPlayback: true
        }
      ]
    }
  ]
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = guide;
}
if (typeof window !== "undefined") {
  window.ANIME_TV_LINEUP = guide;
}
