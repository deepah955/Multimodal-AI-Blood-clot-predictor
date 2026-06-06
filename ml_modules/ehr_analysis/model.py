import torch
import torch.nn as nn
import torch.nn.functional as F
import os
import numpy as np

class EHRRiskModel(nn.Module):
    """
    Analyzes Electronic Health Records (EHR) to predict baseline clinical risk.
    Inputs: Demographic data (Age, BMI), Comorbidities, and surgical history.
    """
    def __init__(self, input_size=16, hidden_size=32, output_size=1):
        super(EHRRiskModel, self).__init__()
        self.fc1 = nn.Linear(input_size, hidden_size)
        self.bn1 = nn.BatchNorm1d(hidden_size)
        self.fc2 = nn.Linear(hidden_size, hidden_size // 2)
        self.fc3 = nn.Linear(hidden_size // 2, output_size)
        self.dropout = nn.Dropout(0.2)
        self.sigmoid = nn.Sigmoid()

    def forward(self, x):
        x = F.relu(self.bn1(self.fc1(x)))
        x = self.dropout(x)
        x = F.relu(self.fc2(x))
        x = self.fc3(x)
        return self.sigmoid(x)

class EHRRiskPredictor:
    def __init__(self, model_path="ml_modules/ehr_analysis/ehr_model.pth"):
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.model = EHRRiskModel().to(self.device)
        if os.path.exists(model_path):
            self.model.load_state_dict(torch.load(model_path, map_location=self.device))
        self.model.eval()

    def predict(self, ehr_data: np.ndarray):
        # Ensure batch dim
        if len(ehr_data.shape) == 1:
            ehr_data = ehr_data[np.newaxis, :]
            
        tensor_in = torch.from_numpy(ehr_data).float().to(self.device)
        with torch.no_grad():
            risk = self.model(tensor_in)
        return risk.item()

if __name__ == "__main__":
    predictor = EHRRiskPredictor()
    # 16 features: Age, BMI, Smoking, Surgery, etc.
    sample = np.random.rand(1, 16)
    risk = predictor.predict(sample)
    print(f"EHR Clinical Risk Assessment: {risk:.4f}")
