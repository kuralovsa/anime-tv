"use strict";

var guide = {
  version: 1,
  timezone: "local",
  channels: [
    {
      id: "aniliberty-live",
      name: "ANIME TV",
      logo: "A",
      glyph: "星",
      accent: "#bd8cff",
      background: "linear-gradient(145deg, #382d61, #171827)",
      programs: [
        {
          id: "demo-1",
          title: "Демо-ролик",
          genre: "Демо",
          ageRating: "0+",
          posterUrl: "",
          playbackUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
          episodeName: "Тест",
          episode: 1,
          startMinute: 0,
          durationMinutes: 1440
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