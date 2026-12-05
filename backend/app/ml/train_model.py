
import mlflow
import mlflow.sklearn

from mlflow.models import infer_signature

from sklearn.model_selection import train_test_split
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import Pipeline

from sklearn.naive_bayes import MultinomialNB
from sklearn.linear_model import LogisticRegression
from sklearn.svm import LinearSVC
from sklearn.ensemble import RandomForestClassifier

from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix
)

from load_dataset import load_dataset


# 1. MLflow configuration
mlflow.set_tracking_uri("http://127.0.0.1:5000")
mlflow.set_experiment("MailGuard-Spam-Detection")


# 2. Load dataset
df = load_dataset()

X = df["text"]
y = df["label"]


# 3. Train-test split
X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.2,
    random_state=42,
    stratify=y
)


# 4. Define models
models = {
    "Naive_Bayes": MultinomialNB(),
    "Logistic_Regression": LogisticRegression(
        max_iter=1000,
        random_state=42
    ),
    "Linear_SVM": LinearSVC(
        random_state=42
    ),
    "Random_Forest": RandomForestClassifier(
        n_estimators=100,
        random_state=42,
        n_jobs=-1
    )
}


# 5. Train and compare
for model_name, classifier in models.items():

    pipeline = Pipeline([
        ("tfidf", TfidfVectorizer(
            lowercase=True,
            stop_words="english",
            max_features=10000,
            ngram_range=(1, 2)
        )),
        ("classifier", classifier)
    ])

    with mlflow.start_run(run_name=model_name):

        pipeline.fit(X_train, y_train)

        predictions = pipeline.predict(X_test)

        accuracy = accuracy_score(y_test, predictions)
        precision = precision_score(
            y_test, predictions, zero_division=0
        )
        recall = recall_score(
            y_test, predictions, zero_division=0
        )
        f1 = f1_score(
            y_test, predictions, zero_division=0
        )

        # Log metrics
        mlflow.log_metrics({
            "accuracy": accuracy,
            "precision": precision,
            "recall": recall,
            "f1_score": f1
        })

        # Log parameters
        mlflow.log_params({
            "model": model_name,
            "tfidf_max_features": 10000,
            "ngram_range": "(1, 2)",
            "test_size": 0.2
        })

        # Log confusion matrix
        cm = confusion_matrix(y_test, predictions)

        mlflow.log_dict(
            {"confusion_matrix": cm.tolist()},
            "confusion_matrix.json"
        )

        # Log model with signature
        signature = infer_signature(
            X_train.iloc[:5],
            pipeline.predict(X_train.iloc[:5])
        )

        mlflow.sklearn.log_model(
        sk_model=pipeline,
        name="spam_detection_pipeline",
        signature=signature,
        skops_trusted_types=(
            ["sklearn.tree._tree.Tree"]
            if model_name == "Random_Forest"
            else []
        )
    )

        print(f"\nModel: {model_name}")
        print(f"Accuracy: {accuracy:.4f}")
        print(f"Precision: {precision:.4f}")
        print(f"Recall: {recall:.4f}")
        print(f"F1 Score: {f1:.4f}")
        print("Confusion Matrix:\n", cm)

print("\nAll experiments completed!")

