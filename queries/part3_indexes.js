db = db.getSiblingDB("spotify");

// У планах SBE дерево стадій міститься в queryPlan.
function planStages(plan) {
  const node = plan.queryPlan || plan;
  const label = node.indexName ? node.stage + "(" + node.indexName + ")" : node.stage;
  const children = node.inputStages || (node.inputStage ? [node.inputStage] : []);
  return children.reduce((acc, child) => acc.concat(planStages(child)), [label]);
}

function report(title, explainOutput) {
  const stats = explainOutput.executionStats;
  print("\n--- " + title + " ---");
  print("стадії плану:        " + planStages(explainOutput.queryPlanner.winningPlan).join(" <- "));
  print("nReturned:           " + stats.nReturned);
  print("totalKeysExamined:   " + stats.totalKeysExamined);
  print("totalDocsExamined:   " + stats.totalDocsExamined);
  print("executionTimeMillis: " + stats.executionTimeMillis);
}

// 1. Жанр, популярність і танцювальність
const q1Filter = {
  track_genre: "pop",
  "audio_features.danceability": { $gte: 0.7 }
};
const q1Sort = { popularity: -1 };
const explainQ1 = (hint) => db.tracks.find(q1Filter).sort(q1Sort)
  .hint(hint).explain("executionStats");

print("=== Завдання 1. Аналіз запиту та індексація ===");
report("Без індексу (COLLSCAN)", explainQ1({ $natural: 1 }));

db.tracks.createIndex(
  { track_genre: 1, popularity: -1, "audio_features.danceability": 1 },
  { name: "genre_popularity_danceability" }
);

report("З індексом", explainQ1("genre_popularity_danceability"));

// 2. Музика для роботи
const q2Filter = {
  explicit: false,
  "audio_features.instrumentalness": { $gt: 0.5 },
  "audio_features.speechiness": { $lt: 0.1 }
};
const explainQ2 = (hint) => db.tracks.find(q2Filter).hint(hint).explain("executionStats");

print("\n=== Завдання 2. Індекс для пошуку музики для роботи ===");
report("Без індексу (COLLSCAN)", explainQ2({ $natural: 1 }));

db.tracks.createIndex(
  { explicit: 1, "audio_features.instrumentalness": 1, "audio_features.speechiness": 1 },
  { name: "explicit_instrumentalness_speechiness" }
);

report("З індексом", explainQ2("explicit_instrumentalness_speechiness"));

// 3. Перевірка покриття запиту
const q3Filter = { track_genre: "pop", popularity: { $gte: 70 } };

print("\n=== Завдання 3. Покривний запит ===");

report("Запит як у завданні (без проєкції)",
       db.tracks.find(q3Filter).explain("executionStats"));

report("Варіант із проєкцією лише на поля індексу",
       db.tracks.find(q3Filter, { _id: 0, track_genre: 1, popularity: 1 })
         .explain("executionStats"));

print("\nІндекси колекції tracks:");
printjson(db.tracks.getIndexes());
