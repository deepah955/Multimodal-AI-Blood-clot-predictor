import pytest
import numpy as np
import torch
from ml_modules.wearable_signal.lstm_model import WearableRiskPredictor, WearableLSTM

def test_wearable_lstm_architecture():
    model = WearableLSTM(input_size=7, hidden_size=64)
    dummy_input = torch.randn(1, 50, 7) # Batch 1, Seq 50, Features 7
    output = model(dummy_input)
    assert output.shape == (1, 1)
    assert 0 <= output.item() <= 1

def test_wearable_predictor_flow():
    predictor = WearableRiskPredictor()
    mock_signal = np.random.rand(100, 7)
    
    risk_score = predictor.predict_risk(mock_signal)
    
    assert isinstance(risk_score, float)
    assert 0 <= risk_score <= 1

def test_wearable_preprocess():
    predictor = WearableRiskPredictor()
    mock_signal = np.random.rand(30, 7)
    tensor = predictor.preprocess(mock_signal)
    
    # Shape should be (1, 30, 7)
    assert tensor.shape == (1, 30, 7)
    assert tensor.dtype == torch.float32
