import torch
import torch.nn as nn
import torch.optim as optim
from torch.utils.data import DataLoader, Dataset
import numpy as np
from ml_modules.fusion_engine.model import ClotRiskEngine

class SyntheticMultimodalDataset(Dataset):
    def __init__(self, num_samples=100):
        self.num_samples = num_samples

    def __len__(self):
        return self.num_samples

    def __getitem__(self, idx):
        # Return mock features for all modalities
        return {
            "img": torch.randn(512),
            "sig": torch.randn(64),
            "ehr": torch.randn(16),
            "cfd": torch.randn(10),
            "label": torch.tensor([0.8, 0.4, 0.9]) # Risk, Time, Loc
        }

def train_fusion_model():
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = ClotRiskEngine().to(device)
    optimizer = optim.Adam(model.parameters(), lr=1e-4)
    criterion = nn.MSELoss()
    
    dataset = SyntheticMultimodalDataset(200)
    dataloader = DataLoader(dataset, batch_size=16, shuffle=True)
    
    print(f"Starting Training on {device}...")
    
    for epoch in range(10):
        epoch_loss = 0
        for batch in dataloader:
            img = batch["img"].to(device)
            sig = batch["sig"].to(device)
            ehr = batch["ehr"].to(device)
            cfd = batch["cfd"].to(device)
            labels = batch["label"].to(device)
            
            optimizer.zero_grad()
            outputs = model(img, sig, ehr, cfd)
            loss = criterion(outputs, labels)
            loss.backward()
            optimizer.step()
            
            epoch_loss += loss.item()
            
        print(f"Epoch {epoch+1}/10, Loss: {epoch_loss/len(dataloader):.4f}")
    
    # Save the model
    torch.save(model.state_dict(), "ml_modules/fusion_engine/fusion_model.pth")
    print("Training Complete. Model Saved to ml_modules/fusion_engine/fusion_model.pth")

if __name__ == "__main__":
    train_fusion_model()
