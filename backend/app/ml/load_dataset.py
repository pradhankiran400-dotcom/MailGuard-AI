
from pathlib import Path
from email import policy
from email.parser import BytesParser

import pandas as pd


BASE_DIR = Path(__file__).resolve().parent
DATASET_DIR = BASE_DIR / "datasets"


def extract_email_text(file_path):
    """Read an email and extract its subject and text body."""

    try:
        with open(file_path, "rb") as f:
            message = BytesParser(
                policy=policy.default
            ).parse(f)

        subject = str(message.get("subject", ""))

        body = message.get_body(
            preferencelist=("plain",)
        )

        if body is None:
            body = message

        content = body.get_content()

        if not isinstance(content, str):
            return None

        return f"{subject}\n{content}".strip()

    except Exception:
        return None


def load_dataset():
    records = []

    folders = {
        "easy_ham_2": 0,
        "spam_2": 1
    }

    for folder_name, label in folders.items():

        folder = DATASET_DIR / folder_name

        for file_path in folder.iterdir():

            if not file_path.is_file():
                continue

            text = extract_email_text(file_path)

            if text:
                records.append({
                    "text": text,
                    "label": label
                })

    df = pd.DataFrame(records)

# Remove exact duplicate email content
    df = df.drop_duplicates(
    subset=["text"],
    keep="first"
)

    return df.reset_index(drop=True)




if __name__ == "__main__":

    df = load_dataset()

    print("Dataset shape:", df.shape)
    print("\nLabel distribution:")
    print(df["label"].value_counts())
    print("\nMissing values:")
    print(df.isnull().sum())
