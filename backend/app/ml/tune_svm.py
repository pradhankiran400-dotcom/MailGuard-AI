
import mlflow
import mlflow.sklearn
import joblib
from pathlib import Path

from sklearn.model_selection import (
    train_test_split,
    RandomizedSearchCV,
    StratifiedKFold
)

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix
)

from scipy.stats import loguniform

from load_dataset import load_dataset


# ==========================================
# 1. LOAD DATASET
# ==========================================

df = load_dataset()

X = df["text"]
y = df["label"]

print("Dataset loaded:", len(df))


# ==========================================
# 2. TRAIN-TEST SPLIT
# ==========================================

X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.2,
    random_state=42,
    stratify=y
)

print("Training samples:", len(X_train))
print("Testing samples:", len(X_test))


# ==========================================
# 3. CREATE ML PIPELINE
# ==========================================

pipeline = Pipeline([
    (
        "tfidf",
        TfidfVectorizer(
            lowercase=True,
            stop_words="english"
        )
    ),
    ("classifier", LinearSVC(
    random_state=42,
    max_iter=10000
))
])


# ==========================================
# 4. HYPERPARAMETER SEARCH SPACE
# ==========================================

param_distributions = {
    "tfidf__max_features": [
        5000, 10000, 15000, 20000
    ],

    "tfidf__ngram_range": [
        (1, 1), (1, 2), (1, 3)
    ],

    "tfidf__min_df": [
        1, 2, 3
    ],

    "classifier__C": loguniform(
        0.01, 100
    )
}


# ==========================================
# 5. CROSS VALIDATION
# ==========================================

cv = StratifiedKFold(
    n_splits=5,
    shuffle=True,
    random_state=42
)


# ==========================================
# 6. RANDOMIZED SEARCH
# ==========================================

random_search = RandomizedSearchCV(
    estimator=pipeline,
    param_distributions=param_distributions,
    n_iter=20,
    scoring="f1",
    cv=cv,
    random_state=42,
    n_jobs=-1,
    verbose=2
)


# ==========================================
# 7. MLFLOW CONFIGURATION
# ==========================================

mlflow.set_tracking_uri(
    "http://127.0.0.1:5000"
)

mlflow.set_experiment(
    "MailGuard-Spam-Detection"
)


# ==========================================
# 8. RUN EXPERIMENT
# ==========================================

with mlflow.start_run(
    run_name="Linear_SVM_Hyperparameter_Tuning"
):

    # Train and tune
    random_search.fit(X_train, y_train)

    # Best parameters
    print("\nBest Parameters:")
    print(random_search.best_params_)

    print("\nBest Cross-validation F1:")
    print(random_search.best_score_)

    # Log parameters
    mlflow.log_params({
        key: str(value)
        for key, value in random_search.best_params_.items()
    })

    # Log CV score
    mlflow.log_metric(
        "best_cv_f1",
        random_search.best_score_
    )

    # ======================================
    # 9. TEST SET EVALUATION
    # ======================================

    best_model = random_search.best_estimator_
    MODEL_DIR = Path(__file__).resolve().parent / "models"
    MODEL_DIR.mkdir(exist_ok=True)

    model_path = MODEL_DIR / "spam_classifier.pkl"

    joblib.dump(best_model, model_path)

    print(f"\nModel saved at: {model_path}")

    test_predictions = best_model.predict(X_test)

    accuracy = accuracy_score(
        y_test, test_predictions
    )

    precision = precision_score(
        y_test, test_predictions,
        zero_division=0
    )

    recall = recall_score(
        y_test, test_predictions,
        zero_division=0
    )

    f1 = f1_score(
        y_test, test_predictions,
        zero_division=0
    )

    cm = confusion_matrix(
        y_test, test_predictions
    )

    print("\n========== TUNED MODEL RESULTS ==========")

    print(f"Accuracy:  {accuracy:.4f}")
    print(f"Precision: {precision:.4f}")
    print(f"Recall:    {recall:.4f}")
    print(f"F1 Score:  {f1:.4f}")

    print("\nConfusion Matrix:")
    print(cm)

    # ======================================
    # 10. LOG TEST METRICS
    # ======================================

    mlflow.log_metrics({
        "test_accuracy": accuracy,
        "test_precision": precision,
        "test_recall": recall,
        "test_f1_score": f1
    })

    # Log confusion matrix
    mlflow.log_dict(
        {
            "confusion_matrix": cm.tolist()
        },
        "confusion_matrix.json"
    )

    # ======================================
    # 11. SAVE TRAINED MODEL
    # ======================================

    mlflow.sklearn.log_model(
        sk_model=best_model,
        name="tuned_svm_pipeline"
    )


# ==========================================
# 12. COMPLETION
# ==========================================

print("\nHyperparameter tuning completed!")
print("Test metrics logged to MLflow!")
print("Tuned pipeline saved successfully!")