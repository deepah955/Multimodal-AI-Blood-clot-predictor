import pytest
import torch
from ml_modules.fusion_engine.model import ClotRiskEngine

def test_fusion_engine_architecture():
    engine = ClotRiskEngine()
    
    img = torch.randn(1, 512)
    sig = torch.randn(1, 64)
    ehr = torch.randn(1, 16)
    cfd = torch.randn(1, 10)
    
    risk, time, loc = engine(img, sig, ehr, cfd)
    
    # Check output shapes
    assert risk.shape == (1, 1)
    assert time.shape == (1, 1)
    assert loc.shape == (1, 3)
    
    # Check value ranges/properties
    assert 0 <= risk.item() <= 1
    assert time.item() >= 0
    assert torch.allclose(torch.sum(loc), torch.tensor(1.0))

def test_estimate_clot_risk_wrapper():
    engine = ClotRiskEngine()
    img = torch.randn(1, 512)
    sig = torch.randn(1, 64)
    ehr = torch.randn(1, 16)
    cfd = torch.randn(1, 10)
    
    results = engine.estimate_clot_risk(img, sig, ehr, cfd)
    
    assert "risk_probability" in results
    assert "time_to_risk" in results
    assert "location_coords" in results
    assert isinstance(results["risk_probability"], float)
    assert len(results["location_coords"]) == 3
