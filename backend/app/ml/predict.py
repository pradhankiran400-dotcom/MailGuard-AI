import math
from pathlib import Path

import joblib

from app.services.security_rules import check_suspicious_urls

MODEL_PATH = Path(__file__).resolve().parent / "models" / "spam_classifier.pkl"

model = joblib.load(MODEL_PATH)

SPAM_THRESHOLD_PERCENT = 50.0
# Offset calibrated so neutral/short modern emails do not default above 50%
# while preserving high precision (1.00) on the SpamAssassin test set.
MARGIN_OFFSET = 0.38


def _sigmoid_probability(decision_score: float, scale: float = 3.5) -> float:
    """Map an SVM decision margin to a calibrated-style probability in [0, 1]."""
    clamped = max(-20.0, min(20.0, (decision_score - MARGIN_OFFSET) * scale))
    return 1.0 / (1.0 + math.exp(-clamped))


def predict_spam(email_text: str) -> dict:
    """
    Score email text and compute spam percentage before making the SPAM/HAM decision.
    Combines the trained TF-IDF + LinearSVC model with heuristic URL risk signals.
    """
    if not email_text or not email_text.strip():
        return {
            "spam_percentage": 0.0,
            "ml_spam_percentage": 0.0,
            "ham_percentage": 100.0,
            "threshold_percentage": SPAM_THRESHOLD_PERCENT,
            "decision_score": 0.0,
            "risk_level": "LOW",
            "prediction": "HAM",
            "label": 0,
            "security_check": {
                "total_urls": 0,
                "suspicious_urls": [],
                "reasons": [],
                "is_suspicious": False,
            },
        }

    decision_score = float(model.decision_function([email_text])[0])
    ml_prob = _sigmoid_probability(decision_score)
    ml_spam_percentage = round(min(99.99, max(0.01, ml_prob * 100.0)), 2)

    security_check = check_suspicious_urls(email_text)

    url_risk_boost = 0.0
    if security_check["is_suspicious"]:
        reason_count = len(security_check["reasons"])
        url_risk_boost = min(25.0, 12.0 + max(0, reason_count - 1) * 5.0)

    spam_percentage = round(min(99.99, ml_spam_percentage + url_risk_boost), 2)
    ham_percentage = round(max(0.01, 100.0 - spam_percentage), 2)

    is_spam = spam_percentage >= SPAM_THRESHOLD_PERCENT

    if spam_percentage >= 75.0:
        risk_level = "HIGH"
    elif spam_percentage >= SPAM_THRESHOLD_PERCENT:
        risk_level = "MEDIUM"
    else:
        risk_level = "LOW"

    return {
        "spam_percentage": spam_percentage,
        "ml_spam_percentage": ml_spam_percentage,
        "ham_percentage": ham_percentage,
        "threshold_percentage": SPAM_THRESHOLD_PERCENT,
        "decision_score": round(decision_score, 4),
        "risk_level": risk_level,
        "prediction": "SPAM" if is_spam else "HAM",
        "label": 1 if is_spam else 0,
        "security_check": security_check,
    }
