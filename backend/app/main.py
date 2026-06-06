from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
import time

from app.api import ingestion, prediction, patients, clinical, system, mlops, telemetry
from app.services.mongo_service import ping_mongo, mongo_write_audit

app = FastAPI(
    title="HemaPulse — Multimodal Blood Clot Prediction API",
    description="""
    Clinical AI platform integrating:
    - DICOM Medical Imaging (U-Net Segmentation)
    - Wearable Telemetry (Temporal Transformer)
    - Patient-Specific CFD (FSI + Carreau-Yasuda Non-Newtonian)
    - EHR Risk Profiling (Clinical Scoring)
    - Multimodal Cross-Attention Fusion
    - Real-Time WebSocket Telemetry
    - SHAP Explainability
    - MongoDB Atlas Metadata Storage
    """,
    version="2.1.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# HIPAA Audit Logging Middleware (MongoDB-backed)
@app.middleware("http")
async def audit_middleware(request: Request, call_next):
    start_time = time.time()
    response: Response = await call_next(request)
    process_time = time.time() - start_time

    if request.method in ["POST", "PUT", "DELETE"] or "/prediction/" in str(request.url):
        mongo_write_audit({
            "action": f"{request.method}:{request.url.path}",
            "method": request.method,
            "endpoint": str(request.url.path),
            "ip_address": request.client.host if request.client else "unknown",
            "status_code": response.status_code,
            "duration_ms": round(process_time * 1000, 1)
        })

    return response


# Include Routers
app.include_router(ingestion.router, prefix="/api/v1")
app.include_router(prediction.router, prefix="/api/v1")
app.include_router(patients.router, prefix="/api/v1")
app.include_router(clinical.router, prefix="/api/v1")
app.include_router(system.router, prefix="/api/v1")
app.include_router(mlops.router, prefix="/api/v1")
app.include_router(telemetry.router, prefix="/api/v1")


@app.get("/")
async def root():
    return {
        "name": "HemaPulse Clinical AI",
        "version": "2.1.0",
        "status": "operational",
        "docs": "/docs"
    }


@app.get("/health")
async def health_check():
    mongo_ok = ping_mongo()
    return {
        "status": "healthy",
        "mongodb": "connected" if mongo_ok else "disconnected",
        "timestamp": __import__("datetime").datetime.utcnow().isoformat()
    }


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
