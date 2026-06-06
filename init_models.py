import torch
import os
from ml_modules.fusion_engine.model import ClotRiskEngine
from ml_modules.wearable_signal.lstm_model import WearableLSTM
from monai.networks.nets import UNet

def init_models():
    print("Initializing weights for multimodal models...")
    os.makedirs("models", exist_ok=True)
    
    # Fusion Engine
    fusion = ClotRiskEngine()
    torch.save(fusion.state_dict(), "models/fusion_engine.pt")
    print(" - Fusion Engine weights initialized.")
    
    # LSTM Wearable Signal
    lstm = WearableLSTM()
    torch.save(lstm.state_dict(), "models/wearable_lstm.pt")
    print(" - Wearable LSTM weights initialized.")
    
    # 3D UNet Segmentation
    unet = UNet(
        spatial_dims=3,
        in_channels=1,
        out_channels=2,
        channels=(16, 32, 64, 128, 256),
        strides=(2, 2, 2, 2),
        num_res_units=2,
    )
    torch.save(unet.state_dict(), "models/vessel_unet.pt")
    print(" - 3D UNet weights initialized.")

if __name__ == "__main__":
    init_models()
