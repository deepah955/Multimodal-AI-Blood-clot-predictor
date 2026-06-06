from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.patient import Patient, Alert, SignalRecord
import uuid
import datetime

router = APIRouter(prefix="/system", tags=["System"])

@router.post("/seed")
async def seed_system(db: Session = Depends(get_db)):
    """
    Seeding is disabled in production to ensure clinical data integrity.
    """
    return {"message": "Seeding is disabled. Please register patients via the UI."}
