
import mlflow

# Set tracking server
mlflow.set_tracking_uri("http://127.0.0.1:5000")

# Create or select experiment
experiment_name = "MailGuard-Spam-Detection"

mlflow.set_experiment(experiment_name)

print("Experiment:", experiment_name)
print("Tracking URI:", mlflow.get_tracking_uri())
print("Experiment setup successful!")
