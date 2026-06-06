from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from fastapi.responses import JSONResponse
from app.services.mongo_service import mongo_create_dataset, mongo_list_datasets
import os, shutil, uuid, subprocess, sys, json
from typing import Optional

router = APIRouter(prefix="/mlops", tags=["MLOps"])

DATASET_DIR = "data/datasets"
os.makedirs(DATASET_DIR, exist_ok=True)

SCRIPT_PATH = os.path.abspath("ml_modules/train_system.py")
LOG_FILE    = os.path.abspath("ml_modules/training_log.json")

# In-memory tracking of running training processes
_training_proc = {}   # model_type → subprocess.Popen


@router.post("/upload-dataset")
async def upload_dataset(
    file: UploadFile = File(...),
    name: str = Form(...),
    dataset_type: str = Form(...),     # train | test | validate
    model_target: str = Form(...)      # imaging | wearable | ehr | fusion | all
):
    """
    Upload a dataset for a specific model.

    model_target tells us which model's training pipeline this CSV/ZIP is for:
      - imaging   → U-Net Vessel Segmentation  (columns: label, plus feature cols)
      - wearable  → Temporal Transformer        (columns: hr, spo2, resp, temp, label)
      - ehr       → EHR Risk FFN                (columns: age, bmi, smoking_status, ..., label)
      - fusion    → Multimodal Fusion Engine    (columns: img_*, sig_*, ehr_*, cfd_*, risk_score)
      - all       → General multi-model bundle
    """
    valid_targets = {"imaging", "wearable", "ehr", "fusion", "all"}
    if model_target not in valid_targets:
        raise HTTPException(400, f"model_target must be one of {valid_targets}")

    ds_id = str(uuid.uuid4())
    file_ext = os.path.splitext(file.filename)[1]
    save_name = f"{model_target}_{dataset_type}_{ds_id}{file_ext}"
    save_path = os.path.join(DATASET_DIR, save_name)

    with open(save_path, "wb") as buf:
        shutil.copyfileobj(file.file, buf)

    file_size = os.path.getsize(save_path)

    mongo_create_dataset({
        "dataset_id": ds_id,
        "name": name,
        "dataset_type": dataset_type,
        "model_target": model_target,
        "file_path": save_path,
        "original_name": file.filename,
        "file_size_bytes": file_size,
    })

    return {
        "message": f"Uploaded {dataset_type} dataset for {model_target} model: {name}",
        "dataset_id": ds_id,
        "file_size_mb": round(file_size / 1024 / 1024, 2),
        "model_target": model_target,
        "status": "ready_for_training"
    }


@router.get("/datasets")
async def list_datasets():
    try:
        return mongo_list_datasets()
    except Exception as e:
        raise HTTPException(500, str(e))


@router.post("/trigger-training/{model_type}")
async def trigger_training(model_type: str, epochs: int = 10):
    """
    Trigger training for a specific model type.
    model_type: imaging | wearable | ehr | fusion | all

    Collects all 'train' datasets matching the model_type from the registry
    and starts the training script as a background subprocess.
    """
    valid = {"imaging", "wearable", "ehr", "fusion", "all"}
    if model_type not in valid:
        raise HTTPException(400, f"model_type must be one of {valid}")

    if _training_proc.get(model_type) and _training_proc[model_type].poll() is None:
        return JSONResponse({"status": "already_running", "message": f"{model_type} training already in progress."})

    # Gather training dataset paths for this model
    datasets = mongo_list_datasets()
    train_paths = [
        d["file_path"] for d in datasets
        if d.get("dataset_type") == "train"
        and d.get("model_target") in (model_type, "all")
        and os.path.exists(d.get("file_path", ""))
    ]

    # Also include "all" type datasets regardless of target
    all_paths = [
        d["file_path"] for d in datasets
        if d.get("dataset_type") == "train"
        and d.get("model_target") == "all"
        and os.path.exists(d.get("file_path", ""))
    ]

    combined_paths = list(dict.fromkeys(train_paths + all_paths))

    if not os.path.exists(SCRIPT_PATH):
        raise HTTPException(500, "Training script not found at ml_modules/train_system.py")

    cmd = [sys.executable, SCRIPT_PATH, model_type, str(epochs)] + combined_paths
    proc = subprocess.Popen(cmd, cwd=os.path.abspath("."))
    _training_proc[model_type] = proc

    return {
        "status": "started",
        "model_type": model_type,
        "datasets_used": len(combined_paths),
        "dataset_paths": combined_paths,
        "pid": proc.pid,
        "message": f"Training launched for '{model_type}' model with {len(combined_paths)} dataset(s). Check /mlops/training-status for progress."
    }


@router.get("/training-status")
async def training_status():
    """Poll training progress from the log file."""
    statuses = {}
    for model_type, proc in _training_proc.items():
        statuses[model_type] = "running" if proc.poll() is None else "completed"

    log_entries = []
    if os.path.exists(LOG_FILE):
        try:
            with open(LOG_FILE, "r") as f:
                log_entries = json.load(f)
        except Exception:
            log_entries = []

    return {
        "processes": statuses,
        "log": log_entries[-20:],   # Last 20 entries
        "any_running": any(v == "running" for v in statuses.values())
    }


@router.get("/model-weights")
async def check_model_weights():
    """Check which model weights exist on disk."""
    weight_files = {
        "U-Net (Vessel Segmentation)": "ml_modules/image_processing/segmentation_model.pth",
        "Temporal Transformer (Wearable)": "ml_modules/wearable_signal/signal_model.pth",
        "EHR Risk FFN": "ml_modules/ehr_analysis/ehr_model.pth",
        "Multimodal Fusion Engine": "ml_modules/fusion_engine/fusion_model.pth",
    }
    result = {}
    for name, path in weight_files.items():
        exists = os.path.exists(path)
        result[name] = {
            "trained": exists,
            "path": path,
            "size_mb": round(os.path.getsize(path) / 1024 / 1024, 2) if exists else 0
        }
    return result
