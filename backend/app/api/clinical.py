from fastapi import APIRouter, HTTPException
from app.services.mongo_service import (
    mongo_get_alerts, mongo_resolve_alert, mongo_get_latest_signal, mongo_get_imaging_records
)

router = APIRouter(prefix="/clinical", tags=["Clinical Data"])


@router.get("/alerts/{patient_id}")
async def get_patient_alerts(patient_id: str):
    try:
        return mongo_get_alerts(patient_id)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/signals/{patient_id}")
async def get_patient_signals(patient_id: str):
    try:
        signal = mongo_get_latest_signal(patient_id)
        if not signal:
            return {"metrics": None, "created_at": None}
        return signal
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/imaging/{patient_id}")
async def get_patient_scans(patient_id: str):
    try:
        return mongo_get_imaging_records(patient_id)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/resolve-alert/{patient_id}/{alert_id}")
async def resolve_alert(patient_id: str, alert_id: str):
    try:
        mongo_resolve_alert(patient_id, alert_id)
        return {"message": "Alert(s) resolved", "alert_id": alert_id}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
