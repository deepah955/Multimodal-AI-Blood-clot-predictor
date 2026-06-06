import pytest
import numpy as np
import torch
from ml_modules.image_processing.segmentation import VesselSegmentor

def test_vessel_segmentor_initialization():
    segmentor = VesselSegmentor()
    assert segmentor.model is not None
    assert isinstance(segmentor.device, torch.device)

def test_vessel_segmentor_preprocess():
    segmentor = VesselSegmentor()
    # Create a dummy 3D volume (D, H, W)
    dummy_volume = np.random.randint(-1000, 1000, (64, 64, 64)).astype(np.float32)
    
    input_tensor = segmentor.preprocess(dummy_volume)
    
    # Check shape: (Batch, Channel, D, H, W) -> (1, 1, 128, 128, 128) due to Resize transform
    assert input_tensor.shape == (1, 1, 128, 128, 128)
    assert input_tensor.dtype == torch.float32

def test_vessel_segmentor_segment():
    segmentor = VesselSegmentor()
    dummy_volume = np.random.randint(-1000, 1000, (64, 64, 64)).astype(np.float32)
    input_tensor = segmentor.preprocess(dummy_volume)
    
    segmentation = segmentor.segment(input_tensor)
    
    # Output shape should match resized spatial dimensions (128, 128, 128)
    assert segmentation.shape == (128, 128, 128)
    # Check if segmentation contains binary values (0 or 1)
    unique_values = np.unique(segmentation)
    assert all(val in [0, 1] for val in unique_values)
