import sys
import os
# Add current directory and backend/app to sys.path
sys.path.append(os.path.abspath("backend"))
sys.path.append(os.path.abspath("."))

try:
    from app.services.prediction_engine import MultimodalPredictionSystem
    predictor = MultimodalPredictionSystem()
    print("Success: Prediction system initialized locally!")
except Exception as e:
    print(f"Error during initialization: {e}")
