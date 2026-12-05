import joblib
from pathlib import Path

from app.ml.load_dataset import load_dataset
from sklearn.model_selection import train_test_split

MODEL_PATH = Path(__file__).resolve().parent / "models" / "spam_classifier.pkl"

model = joblib.load(MODEL_PATH)

df = load_dataset()

X_train, X_test, y_train, y_test = train_test_split(
    df["text"],
    df["label"],
    test_size=0.2,
    random_state=42,
    stratify=df["label"]
)

predictions = model.predict(X_test)

# False positives: HAM predicted as SPAM
false_positives = X_test[
    (y_test == 0) & (predictions == 1)
]

print("Total False Positives:", len(false_positives))

for i, email in enumerate(false_positives.head(5), 1):
    print(f"\n--- False Positive {i} ---")
    print(email[:400])