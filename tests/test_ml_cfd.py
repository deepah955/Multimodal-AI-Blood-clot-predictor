import pytest
import numpy as np
from ml_modules.cfd_simulation.solver import BloodFlowSolver

def test_cfd_solver_initialization():
    solver = BloodFlowSolver("test.stl")
    assert solver.viscosity == 0.0035
    assert solver.density == 1060

def test_navier_stokes_mock_output():
    solver = BloodFlowSolver()
    results = solver.solve_navier_stokes()
    
    assert "velocity" in results
    assert "pressure" in results
    assert "shear_stress" in results
    
    # Check dimensions (based on current mock grid_size=20)
    assert results["velocity"].shape == (20, 20, 20, 3)
    assert results["pressure"].shape == (20, 20, 20)
    assert results["shear_stress"].shape == (20, 20, 20, 3)

def test_risk_zone_detection():
    solver = BloodFlowSolver()
    flow_results = solver.solve_navier_stokes()
    
    # Manually inject a low WSS region to ensure detection
    flow_results["shear_stress"][0, 0, 0, :] = 0.1
    
    zones = solver.detect_risk_zones(flow_results)
    
    assert "high_risk_indices" in zones
    assert "stagnation_nodes" in zones
    assert "risk_score_cfd" in zones
    
    # Core logic check: ensure (0,0,0) is in stagnation nodes
    assert (0, 0, 0) in zones["stagnation_nodes"]
    assert zones["risk_score_cfd"] > 0
