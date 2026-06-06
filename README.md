# Multimodal Blood Clot Prediction System

AI-driven platform to predict blood clot risk, location, and onset time window by integrating medical imaging, wearable data, EHR, and blood flow simulation.

## 🚀 Getting Started

### Prerequisites
- Docker & Docker Compose
- Python 3.10+ (for local development)
- Node.js 20+ (for local development)

### Quick Start (Docker)
1. Clone the repository.
2. Run the full stack:
   ```bash
   docker-compose up --build
   ```
3. Access the dashboard: `http://localhost:5173`
4. Access the API documentation: `http://localhost:8000/docs`

## 📂 Project Structure
- `backend/`: FastAPI application containing the API logic and orchestration.
- `frontend/`: React + TypeScript + Three.js dashboard for visualization.
- `ml_modules/`: Core AI logic including 3D U-Net (Imaging), LSTM (Wearables), and CFD Solvers.
- `data/`: Local storage for datasets and processed simulation results.

## 🧠 AI Modalities
- **Imaging**: 3D U-Net for vascular segmentation and marching cubes for reconstruction.
- **Wearables**: LSTM/Transformer models for time-series physiological signal analysis.
- **Simulation**: Computational Fluid Dynamics (CFD) for blood velocity and shear stress mapping.
- **Fusion**: Multimodal Transformer (Cross-Attention) for unified risk prediction.

## 🔒 Security & Compliance
Designed with HIPAA-style data handling in mind, including encrypted storage and modular microservice isolation.
