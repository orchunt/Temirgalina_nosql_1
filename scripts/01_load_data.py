import os
import pandas as pd
from pymongo import MongoClient
from tqdm import tqdm
from dotenv import load_dotenv

load_dotenv()

MONGO_URI = os.environ["MONGO_URI"]
DB_NAME = "spotify"
CSV_PATH = "dataset.csv"     # шлях до завантаженого файлу з Kaggle
BATCH_SIZE = 1000

client = MongoClient(MONGO_URI)
db = client[DB_NAME]

df = pd.read_csv(CSV_PATH)
source_count = len(df)
print(f"Прочитано {source_count} рядків...")

# У CSV є службовий індекс; він не є атрибутом треку.
df = df.loc[:, ~df.columns.str.match(r"^Unnamed:")]

# Пропуски у полях, потрібних для запитів та обчислень, не мають
# потрапляти в агрегації як NaN або порожні імена виконавців.
required_text = ["track_id", "track_name", "artists", "track_genre"]
df = df.dropna(subset=required_text)
for col in required_text:
    df = df[df[col].astype(str).str.strip().ne("")]
df = df.dropna(subset=["explicit"])

df["explicit"] = df["explicit"].astype(bool)

int_cols = ["popularity", "duration_ms", "key", "mode", "time_signature"]
float_cols = [
    "danceability", "energy", "loudness", "speechiness",
    "acousticness", "instrumentalness", "liveness",
    "valence", "tempo"
]
for col in int_cols + float_cols:
    df[col] = pd.to_numeric(df[col], errors="coerce")
df = df.dropna(subset=int_cols + float_cols)
for col in int_cols:
    df[col] = df[col].astype(int)

for col in float_cols:
    df[col] = df[col].astype(float)

print(f"Валідних рядків: {len(df)}; відкинуто: {source_count - len(df)}")
records = df.to_dict("records")

# Повторний запуск не дублює записи. За відсутності CSV попередні дані зберігаються.
db["tracks_raw"].drop()

for i in tqdm(range(0, len(records), BATCH_SIZE)):
    db["tracks_raw"].insert_many(records[i : i + BATCH_SIZE])

print(f"Завантажено документів: {db['tracks_raw'].count_documents({})}")
print(f"Приклад документа:")
print(db["tracks_raw"].find_one())
