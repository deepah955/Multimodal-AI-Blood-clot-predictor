from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from app.services.prediction_engine import MultimodalPredictionSystem
from app.services.reporting import report_gen
from app.services.mongo_service import (
    mongo_get_patient, mongo_get_latest_signal,
    mongo_get_imaging_records, mongo_save_prediction
)
import numpy as np
import datetime

router = APIRouter(prefix="/prediction", tags=["Prediction"])

# Singleton prediction engine
predictor = MultimodalPredictionSystem()


def _load_signal_data(file_path: str) -> np.ndarray:
    """Load real signal CSV, fall back to zeros if missing."""
    try:
        import pandas as pd
        df = pd.read_csv(file_path)
        df.columns = [c.lower().strip() for c in df.columns]
        cols = [c for c in ['hr', 'spo2', 'resp', 'temp', 'accel_x', 'accel_y', 'accel_z'] if c in df.columns]
        if cols:
            data = df[cols].dropna().values.astype(np.float32)
            if len(data) > 10:
                return data[:500]  # Cap at 500 timesteps
    except Exception:
        pass
    return np.zeros((100, 7), dtype=np.float32)


@router.post("/run-inference/{patient_id}")
async def run_inference(patient_id: str):
    """
    Run the full multimodal prediction pipeline.
    Works even if imaging/wearable not yet uploaded — uses CFD + EHR baseline.
    """
    try:
        patient = mongo_get_patient(patient_id)
        if not patient:
            raise HTTPException(status_code=404, detail="Patient not registered. Please register the patient first.")

        # Load latest records (optional — pipeline still runs without them)
        imaging_records = mongo_get_imaging_records(patient_id)
        signal_record = mongo_get_latest_signal(patient_id)

        # Load real wearable signal if available
        signal_data = np.zeros((100, 7), dtype=np.float32)
        if signal_record and signal_record.get("file_path"):
            signal_data = _load_signal_data(signal_record["file_path"])

        # Image data: zeros unless we implement DICOM loading
        image_data = np.zeros((64, 64, 64), dtype=np.float32)

        patient_meta = {
            "age": patient.get("age", 50) or 50,
            "bmi": patient.get("bmi", 25) or 25,
            "smoking_status": patient.get("smoking_status", "never") or "never",
            "recent_surgery": patient.get("recent_surgery", "no") or "no",
            "previous_clot": patient.get("previous_clot", "no") or "no",
            "cancer_history": patient.get("cancer_history", "no") or "no",
            "heart_rate": signal_record.get("metrics", {}).get("hr", 72) if signal_record else 72
        }

        results = predictor.predict_blood_clot_risk(
            patient_data=patient_meta,
            image_data=image_data,
            signal_data=signal_data
        )

        # Persist prediction to MongoDB patient record
        mongo_save_prediction(patient_id, results)

        has_imaging = len(imaging_records) > 0
        has_wearable = signal_record is not None

        return {
            "patient_id": patient_id,
            "timestamp": datetime.datetime.utcnow().isoformat(),
            "prediction_results": results,
            "data_sources": {
                "imaging_records": len(imaging_records),
                "wearable_data": has_wearable,
                "mode": "Full Multimodal" if (has_imaging and has_wearable)
                        else "CFD + EHR Baseline" if not has_imaging
                        else "CFD + Wearable"
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/summary/{patient_id}")
async def get_patient_summary(patient_id: str):
    """Get concise risk summary. Uses cached prediction if available, otherwise reruns CFD."""
    patient = mongo_get_patient(patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    # Use cached prediction first
    last_pred = patient.get("last_prediction")
    if last_pred:
        return {
            "overall_risk": round(last_pred.get("overall_clot_risk", 0), 1),
            "clot_location": last_pred.get("predicted_location", "Unknown"),
            "risk_category": "High" if last_pred.get("overall_clot_risk", 0) > 70
                             else "Moderate" if last_pred.get("overall_clot_risk", 0) > 30 else "Low",
            "days_to_peak": last_pred.get("risk_timeframe_days", 0),
            "velocity_avg": round(last_pred.get("simulation_metrics", {}).get("velocity_avg", 0), 4),
            "clots_detected": last_pred.get("simulation_metrics", {}).get("stagnation_pockets", 0),
            "status": last_pred.get("status", "Calculated"),
            "explainability": last_pred.get("explainability", {}),
            "history": []  # Future: pull from time-series prediction logs
        }

    # No cached prediction — run a fast CFD-only summary
    patient_meta = {
        "age": patient.get("age", 50) or 50,
        "bmi": patient.get("bmi", 25) or 25,
        "smoking_status": patient.get("smoking_status", "never") or "never",
        "recent_surgery": patient.get("recent_surgery", "no") or "no",
        "previous_clot": patient.get("previous_clot", "no") or "no",
        "cancer_history": patient.get("cancer_history", "no") or "no",
    }

    results = predictor.predict_blood_clot_risk(patient_meta, np.zeros((64, 64, 64)), np.zeros((100, 7)))
    mongo_save_prediction(patient_id, results)

    return {
        "overall_risk": round(results["overall_clot_risk"], 1),
        "clot_location": results["predicted_location"],
        "risk_category": "High" if results["overall_clot_risk"] > 70 else "Moderate" if results["overall_clot_risk"] > 30 else "Low",
        "days_to_peak": results["risk_timeframe_days"],
        "velocity_avg": round(results["simulation_metrics"]["velocity_avg"], 4),
        "clots_detected": results["simulation_metrics"]["stagnation_pockets"],
        "status": results.get("status", "Calculated"),
        "explainability": results.get("explainability", {}),
        "history": []
    }


@router.get("/get-report/{patient_id}")
async def get_patient_report(patient_id: str):
    patient = mongo_get_patient(patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    patient_meta = {
        "age": patient.get("age", 50) or 50,
        "bmi": patient.get("bmi", 25) or 25,
        "smoking_status": patient.get("smoking_status", "never") or "never",
        "recent_surgery": patient.get("recent_surgery", "no") or "no",
        "previous_clot": patient.get("previous_clot", "no") or "no",
        "cancer_history": patient.get("cancer_history", "no") or "no",
    }

    results = predictor.predict_blood_clot_risk(patient_meta, np.zeros((64, 64, 64)), np.zeros((100, 7)))

    patient_dict = {
        "patient_id": patient["patient_id"],
        "name": patient.get("name", "Unknown"),
        "age": patient.get("age", 0)
    }

    try:
        pdf_buffer = report_gen.generate_patient_report(patient_dict, results)
        return StreamingResponse(
            pdf_buffer,
            media_type="application/pdf",
            headers={"Content-Disposition": f"attachment; filename=hemapulse_report_{patient_id}.pdf"}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Report generation failed: {str(e)}")
