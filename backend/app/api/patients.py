from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from app.services.mongo_service import (
    mongo_create_patient, mongo_get_patient,
    mongo_list_patients, mongo_update_patient
)
from typing import Optional

router = APIRouter(prefix="/patients", tags=["Patients"])


class PatientCreate(BaseModel):
    patient_id: str
    name: str
    age: int
    bmi: float
    smoking_status: str
    recent_surgery: str
    cancer_history: str = "no"
    previous_clot: str = "no"


class PatientUpdate(BaseModel):
    name: Optional[str] = None
    age: Optional[int] = None
    bmi: Optional[float] = None
    smoking_status: Optional[str] = None
    recent_surgery: Optional[str] = None
    cancer_history: Optional[str] = None
    previous_clot: Optional[str] = None


@router.get("/")
def list_patients():
    try:
        return mongo_list_patients()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/")
def create_patient(patient: PatientCreate):
    try:
        return mongo_create_patient(patient.model_dump())
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{patient_id}")
def get_patient(patient_id: str):
    doc = mongo_get_patient(patient_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Patient not found")
    return doc


@router.put("/{patient_id}")
def update_patient(patient_id: str, updates: PatientUpdate):
    data = {k: v for k, v in updates.model_dump().items() if v is not None}
    if not data:
        raise HTTPException(status_code=400, detail="No fields to update")
    success = mongo_update_patient(patient_id, data)
    if not success:
        raise HTTPException(status_code=404, detail="Patient not found")
    return {"message": "Patient updated", "patient_id": patient_id}
