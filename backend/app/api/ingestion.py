from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from typing import List
import os
import shutil
import uuid
import json

from app.services.mongo_service import (
    mongo_get_patient, mongo_update_patient,
    mongo_create_imaging_record, mongo_create_signal_record
)

router = APIRouter(prefix="/ingestion", tags=["Ingestion"])

UPLOAD_DIR = "data/uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)


def _parse_dicom_headers(file_path: str) -> dict:
    try:
        import pydicom
        ds = pydicom.dcmread(file_path, stop_before_pixels=True)
        return {
            "patient_age": str(getattr(ds, 'PatientAge', 'Unknown')),
            "patient_sex": str(getattr(ds, 'PatientSex', 'Unknown')),
            "study_date": str(getattr(ds, 'StudyDate', 'Unknown')),
            "modality": str(getattr(ds, 'Modality', 'CT')),
            "kvp": float(getattr(ds, 'KVP', 0) or 0),
            "study_description": str(getattr(ds, 'StudyDescription', '')),
            "series_description": str(getattr(ds, 'SeriesDescription', '')),
            "institution": str(getattr(ds, 'InstitutionName', '')),
            "manufacturer": str(getattr(ds, 'Manufacturer', '')),
            "slice_thickness": float(getattr(ds, 'SliceThickness', 0) or 0),
        }
    except Exception as e:
        return {"error": str(e), "modality": "CT"}


def _parse_wearable_csv(file_path: str) -> dict:
    try:
        import pandas as pd
        df = pd.read_csv(file_path)
        df.columns = [c.lower().strip() for c in df.columns]
        metrics = {}

        for col_name, aliases in [
            ('hr', ['hr', 'heart_rate']),
            ('spo2', ['spo2', 'oxygen_saturation']),
            ('resp', ['resp', 'respiration_rate']),
            ('temp', ['temp', 'temperature'])
        ]:
            for alias in aliases:
                if alias in df.columns:
                    s = df[alias].dropna()
                    metrics[col_name] = round(float(s.mean()), 1)
                    if col_name == 'hr':
                        metrics['hr_max'] = round(float(s.max()), 1)
                        metrics['hr_min'] = round(float(s.min()), 1)
                        metrics['hr_std'] = round(float(s.std()), 2)
                        metrics['afib_risk_flag'] = bool(s.std() > 15)
                    if col_name == 'spo2':
                        metrics['spo2_min'] = round(float(s.min()), 1)
                    break

        metrics['sample_count'] = int(len(df))
        metrics['duration_seconds'] = int(len(df))
        return metrics
    except Exception as e:
        return {"error": str(e)}


@router.post("/upload-medical-imaging")
async def upload_medical_imaging(
    files: List[UploadFile] = File(...),
    patient_id: str = Form(...),
    scan_type: str = Form(...)
):
    patient = mongo_get_patient(patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found. Register the patient first.")

    patient_path = os.path.join(UPLOAD_DIR, patient_id, "imaging", scan_type)
    os.makedirs(patient_path, exist_ok=True)

    dicom_metadata = {}
    saved_files = []

    try:
        for file in files:
            file_id = str(uuid.uuid4())
            file_ext = os.path.splitext(file.filename)[1].lower()
            file_path = os.path.join(patient_path, f"{file_id}{file_ext}")

            with open(file_path, "wb") as buf:
                shutil.copyfileobj(file.file, buf)

            if file_ext in ['.dcm', '.dicom', ''] and not dicom_metadata:
                dicom_metadata = _parse_dicom_headers(file_path)

            # Save metadata to MongoDB
            mongo_create_imaging_record({
                "patient_id": patient_id,
                "scan_type": scan_type,
                "file_path": file_path,
                "original_name": file.filename,
                "status": "ready",
                "dicom_metadata": dicom_metadata or None,
                "size_bytes": os.path.getsize(file_path)
            })

            saved_files.append({"id": file_id, "original_name": file.filename})

        # Auto-update patient age from DICOM
        if dicom_metadata and not dicom_metadata.get("error"):
            raw_age = dicom_metadata.get("patient_age", "").replace("Y", "").replace("y", "")
            try:
                mongo_update_patient(patient_id, {"age": int(raw_age)})
            except Exception:
                pass

        return {
            "message": f"Successfully uploaded {len(files)} imaging files.",
            "patient_id": patient_id,
            "dicom_metadata": dicom_metadata,
            "status": "ready_for_segmentation"
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/upload-wearable-data")
async def upload_wearable_data(
    file: UploadFile = File(...),
    patient_id: str = Form(...)
):
    patient = mongo_get_patient(patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found. Register the patient first.")

    patient_path = os.path.join(UPLOAD_DIR, patient_id, "wearable")
    os.makedirs(patient_path, exist_ok=True)

    file_id = str(uuid.uuid4())
    file_ext = os.path.splitext(file.filename)[1]
    file_path = os.path.join(patient_path, f"{file_id}{file_ext}")

    try:
        with open(file_path, "wb") as buf:
            shutil.copyfileobj(file.file, buf)

        parsed_metrics = {}
        if file_ext.lower() in ['.csv', '.tsv', '.txt']:
            parsed_metrics = _parse_wearable_csv(file_path)

        mongo_create_signal_record({
            "patient_id": patient_id,
            "file_path": file_path,
            "original_name": file.filename,
            "metrics": parsed_metrics if not parsed_metrics.get("error") else None
        })

        return {
            "message": "Wearable data uploaded and parsed successfully.",
            "patient_id": patient_id,
            "parsed_metrics": parsed_metrics,
            "status": "analyzed" if parsed_metrics and not parsed_metrics.get("error") else "uploaded"
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/upload-ehr")
async def upload_ehr(
    files: List[UploadFile] = File(...),
    patient_id: str = Form(...)
):
    patient = mongo_get_patient(patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")

    patient_path = os.path.join(UPLOAD_DIR, patient_id, "ehr")
    os.makedirs(patient_path, exist_ok=True)

    parsed_ehr = {}
    saved_files = []

    try:
        for file in files:
            file_id = str(uuid.uuid4())
            file_ext = os.path.splitext(file.filename)[1].lower()
            file_path = os.path.join(patient_path, f"{file_id}{file_ext}")

            with open(file_path, "wb") as buf:
                shutil.copyfileobj(file.file, buf)

            if file_ext == '.json':
                try:
                    with open(file_path, 'r') as f:
                        parsed_ehr.update(json.load(f))
                except Exception:
                    pass
            elif file_ext == '.csv':
                try:
                    import pandas as pd
                    df = pd.read_csv(file_path)
                    df.columns = [c.lower().strip() for c in df.columns]
                    if len(df) > 0:
                        parsed_ehr.update(df.iloc[0].to_dict())
                except Exception:
                    pass

            saved_files.append({"original_name": file.filename})

        # Auto-populate patient fields from EHR
        field_map = {
            "cancer_history": ["cancer_history", "cancer", "malignancy"],
            "previous_clot": ["previous_clot", "prior_dvt", "prior_pe", "clot_history"],
            "recent_surgery": ["recent_surgery", "surgery", "post_op"],
            "smoking_status": ["smoking_status", "smoking", "tobacco"],
            "bmi": ["bmi", "body_mass_index"],
            "age": ["age", "patient_age"]
        }

        updates = {}
        for db_field, ehr_keys in field_map.items():
            for key in ehr_keys:
                if key in parsed_ehr and parsed_ehr[key] is not None:
                    val = parsed_ehr[key]
                    if db_field in ['bmi', 'age']:
                        try:
                            updates[db_field] = float(val) if db_field == 'bmi' else int(val)
                        except Exception:
                            pass
                    else:
                        updates[db_field] = str(val).lower()
                    break

        if updates:
            mongo_update_patient(patient_id, updates)

        return {
            "message": f"Processed {len(files)} EHR record(s).",
            "patient_id": patient_id,
            "files": saved_files,
            "auto_populated_fields": list(updates.keys()),
            "status": "ready_for_parsing"
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/upload-lab")
async def upload_lab_data(
    file: UploadFile = File(...),
    patient_id: str = Form(...)
):
    """Upload clinical lab data (D-dimer, CBC, coagulation markers)."""
    patient = mongo_get_patient(patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")

    patient_path = os.path.join(UPLOAD_DIR, patient_id, "lab")
    os.makedirs(patient_path, exist_ok=True)

    file_id = str(uuid.uuid4())
    file_ext = os.path.splitext(file.filename)[1].lower()
    file_path = os.path.join(patient_path, f"{file_id}{file_ext}")

    try:
        with open(file_path, "wb") as buf:
            shutil.copyfileobj(file.file, buf)

        parsed_labs = {}
        if file_ext in ['.csv', '.tsv']:
            try:
                import pandas as pd
                df = pd.read_csv(file_path)
                df.columns = [c.lower().strip() for c in df.columns]
                if len(df) > 0:
                    row = df.iloc[0].to_dict()
                    lab_markers = ['d_dimer', 'd-dimer', 'platelets', 'fibrinogen',
                                   'pt', 'ptt', 'inr', 'wbc', 'rbc', 'hemoglobin']
                    for marker in lab_markers:
                        if marker in row:
                            parsed_labs[marker] = row[marker]
            except Exception:
                pass

        # Store as a custom lab record in imaging_records collection (categorized as "lab")
        mongo_create_imaging_record({
            "patient_id": patient_id,
            "scan_type": "lab",
            "file_path": file_path,
            "original_name": file.filename,
            "status": "processed",
            "lab_results": parsed_labs
        })

        return {
            "message": "Lab data uploaded and parsed.",
            "patient_id": patient_id,
            "parsed_markers": parsed_labs,
            "status": "processed"
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
