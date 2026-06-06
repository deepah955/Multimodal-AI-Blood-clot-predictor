import torch
import os
from monai.networks.nets import UNet
from monai.transforms import (
    Compose,
    LoadImaged,
    ScaleIntensityRanged,
    Resized,
    ToTensord,
)
import numpy as np

class VesselSegmentor:
    def __init__(self, model_path="ml_modules/image_processing/segmentation_model.pth"):
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.model = UNet(
            spatial_dims=3,
            in_channels=1,
            out_channels=2, # Background vs Vessel
            channels=(16, 32, 64, 128, 256),
            strides=(2, 2, 2, 2),
            num_res_units=2,
        ).to(self.device)
        
        if os.path.exists(model_path):
            self.model.load_state_dict(torch.load(model_path, map_location=self.device))
            print(f"U-Net: Loaded weights from {model_path}")
        self.model.eval()

    def preprocess(self, image_data: np.ndarray):
        """
        Prepares 3D numpy volume for UNet inference using MONAI transforms.
        Expected input shape: (D, H, W)
        """
        # Ensure channel dimension is first and present
        data = {"image": image_data[np.newaxis, ...]} 
        
        transforms = Compose([
            ScaleIntensityRanged(
                keys=["image"], a_min=-200, a_max=400,
                b_min=0.0, b_max=1.0, clip=True,
            ),
            Resized(keys=["image"], spatial_size=(128, 128, 128)),
            ToTensord(keys=["image"]),
        ])
        
        preprocessed = transforms(data)
        return preprocessed["image"].unsqueeze(0).to(self.device) # Add batch dim

    def segment(self, input_tensor):
        with torch.no_grad():
            outputs = self.model(input_tensor)
            probabilities = torch.softmax(outputs, dim=1)
            segmentation = torch.argmax(probabilities, dim=1)
        return segmentation.cpu().numpy()[0]

# Example usage
if __name__ == "__main__":
    segmentor = VesselSegmentor()
    print("UNet Segmentor Initialized on", segmentor.device)
