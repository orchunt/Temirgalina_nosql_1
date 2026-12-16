db = db.getSiblingDB("spotify");

const PREVIEW_LIMIT = 10;

// 1. Треки для вечірки
const partyFilter = {
  "audio_features.danceability": { $gt: 0.7 },
  "audio_features.energy": { $gt: 0.7 },
  duration_ms: { $gte: 180000, $lte: 300000 }
};

const partyTracks = db.tracks
  .find(partyFilter, {
    _id: 0,
    track_name: 1,
    artists: 1,
    track_genre: 1,
    popularity: 1,
    duration_sec: 1,
    "audio_features.danceability": 1,
    "audio_features.energy": 1
  })
  .sort({ popularity: -1, track_name: 1 })
  .limit(PREVIEW_LIMIT)
  .toArray();

print("=== Завдання 1. Треки для вечірки ===");
print("Усього знайдено: " + db.tracks.countDocuments(partyFilter));
print("Топ-" + PREVIEW_LIMIT + " за популярністю:");
printjson(partyTracks);

// 2. Популярні виконавці
const popularArtists = db.tracks.aggregate([
  { $unwind: "$artists" },

  // Один track_id може трапитися в кількох жанрах.

  {
    $group: {
      _id: { artist: "$artists", track_id: "$track_id" },
      popularity: { $min: "$popularity" }
    }
  },

  {
    $group: {
      _id: "$_id.artist",
      track_count: { $sum: 1 },
      min_popularity: { $min: "$popularity" },
      avg_popularity: { $avg: "$popularity" }
    }
  },

  { $match: { track_count: { $gte: 3 }, min_popularity: { $gte: 60 } } },

  {
    $project: {
      _id: 0,
      artist: "$_id",
      track_count: 1,
      min_popularity: { $round: ["$min_popularity", 1] },
      avg_popularity: { $round: ["$avg_popularity", 1] }
    }
  },

  { $sort: { avg_popularity: -1, track_count: -1, artist: 1 } },
  { $limit: 20 }
]).toArray();

print("\n=== Завдання 2. Виконавці, у яких усі треки популярні (топ-20) ===");
printjson(popularArtists);

// 3. Нетиповий темп у межах жанру
const tempoOutliers = db.tracks.aggregate([
  {
    $group: {
      _id: "$track_genre",
      avg_tempo: { $avg: "$audio_features.tempo" },
      std_tempo: { $stdDevPop: "$audio_features.tempo" }
    }
  },

  {
    $addFields: {
      outlier_threshold: { $add: ["$avg_tempo", { $multiply: [2, "$std_tempo"] }] }
    }
  },

  // Порівнюємо з точним порогом, округлюємо лише у фінальній проєкції.
  {
    $lookup: {
      from: "tracks",
      let: { genre: "$_id", threshold: "$outlier_threshold" },
      pipeline: [
        {
          $match: {
            $expr: {
              $and: [
                { $eq: ["$track_genre", "$$genre"] },
                { $gt: ["$audio_features.tempo", "$$threshold"] }
              ]
            }
          }
        },
        { $sort: { "audio_features.tempo": -1, _id: 1 } },
        {
          $project: {
            track_name: 1,
            popularity: 1,
            artists: 1,
            "audio_features.tempo": 1
          }
        }
      ],
      as: "outlier_tracks"
    }
  },

  {
    $project: {
      _id: 0,
      genre: "$_id",
      avg_tempo: { $round: ["$avg_tempo", 1] },
      outlier_threshold: { $round: ["$outlier_threshold", 1] },
      outlier_count: { $size: "$outlier_tracks" },
      outlier_tracks: 1
    }
  },

  { $sort: { genre: 1 } }
]).toArray();

print("\n=== Завдання 3. Нетипові треки (темп > середнє + 2σ по жанру) ===");
print("Жанрів: " + tempoOutliers.length +
      ", нетипових треків усього: " +
      tempoOutliers.reduce((acc, g) => acc + g.outlier_count, 0));
print("Зведення по жанрах:");
tempoOutliers.forEach((g) =>
  print("  " + g.genre + ": avg_tempo=" + g.avg_tempo +
        ", outlier_threshold=" + g.outlier_threshold +
        ", outlier_tracks=" + g.outlier_count)
);
print("Повний документ для першого жанру:");
printjson(tempoOutliers[0]);

// 4. Музика для роботи
const focusFilter = {
  "audio_features.loudness": { $lt: -10 },
  "audio_features.speechiness": { $lt: 0.1 },
  "audio_features.instrumentalness": { $gt: 0.5 },
  explicit: false
};

const focusTracks = db.tracks
  .find(focusFilter, {
    _id: 0,
    track_name: 1,
    artists: 1,
    track_genre: 1,
    popularity: 1,
    explicit: 1,
    "audio_features.loudness": 1,
    "audio_features.speechiness": 1,
    "audio_features.instrumentalness": 1
  })
  .sort({ popularity: -1, track_name: 1 })
  .limit(PREVIEW_LIMIT)
  .toArray();

print("\n=== Завдання 4. Треки для фонової роботи ===");
print("Усього знайдено: " + db.tracks.countDocuments(focusFilter));
print("Топ-" + PREVIEW_LIMIT + " за популярністю:");
printjson(focusTracks);
