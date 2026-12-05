
from load_dataset import load_dataset

df = load_dataset()

print("Total emails:", len(df))

# Check duplicate email content
duplicate_count = df.duplicated(subset=["text"]).sum()

print("Duplicate emails:", duplicate_count)

# Check empty or whitespace-only emails
empty_count = (
    df["text"].str.strip().eq("").sum()
)

print("Empty emails:", empty_count)

# Inspect email text lengths
df["text_length"] = df["text"].str.len()

print("\nEmail length statistics:")
print(df["text_length"].describe())

# Check duplicate content with conflicting labels
label_counts = df.groupby("text")["label"].nunique()

conflicting_duplicates = (label_counts > 1).sum()

print(
    "\nDuplicate contents with conflicting labels:",
    conflicting_duplicates
)
