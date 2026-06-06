"""
MongoDB Atlas Metadata Store
==============================
Stores all clinical metadata in MongoDB Atlas (512MB cluster).
Files (DICOMs, CSVs) continue to be stored on local disk.

Collections:
  patients       – Demographics, risk factors, last_prediction
  imaging_records – DICOM metadata, file paths, scan type
  signal_records  – Parsed wearable metrics, file paths
  alerts          – Clinical alerts with priority/resolution
  audit_logs      – HIPAA audit trail
  ml_datasets     – MLOps dataset registry
"""

from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import MongoClient, DESCENDING
from typing import Optional, Dict, Any, List
import datetime
import os

MONGO_URI = os.getenv(
    "MONGODB_URL",
    "mongodb+srv://deepah955:Deepah1234@cluster0.x0woakd.mongodb.net/?appName=Cluster0"
)

DB_NAME = "hemapulse"

# ─── Synchronous client (for FastAPI sync routes) ────────────────────────────
_sync_client: Optional[MongoClient] = None
_sync_db = None

def get_sync_db():
    global _sync_client, _sync_db
    if _sync_client is None:
        _sync_client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=5000)
        _sync_db = _sync_client[DB_NAME]
    return _sync_db

# ─── Async client (for WebSocket / async routes) ─────────────────────────────
_async_client: Optional[AsyncIOMotorClient] = None
_async_db = None

def get_async_db():
    global _async_client, _async_db
    if _async_client is None:
        _async_client = AsyncIOMotorClient(MONGO_URI, serverSelectionTimeoutMS=5000)
        _async_db = _async_client[DB_NAME]
    return _async_db


def _now():
    return datetime.datetime.utcnow().isoformat()


# ═══════════════════════════════════════════════════════════════════
# Patient CRUD
# ═══════════════════════════════════════════════════════════════════

def mongo_create_patient(patient_data: Dict[str, Any]) -> Dict:
    db = get_sync_db()
    existing = db.patients.find_one({"patient_id": patient_data["patient_id"]})
    if existing:
        raise ValueError("Patient already exists")
    doc = {**patient_data, "created_at": _now(), "updated_at": _now(), "last_prediction": None}
    db.patients.insert_one(doc)
    doc.pop("_id", None)
    return doc

def mongo_get_patient(patient_id: str) -> Optional[Dict]:
    db = get_sync_db()
    doc = db.patients.find_one({"patient_id": patient_id})
    if doc: doc.pop("_id", None)
    return doc

def mongo_list_patients() -> List[Dict]:
    db = get_sync_db()
    docs = list(db.patients.find({}, {"_id": 0}).sort("created_at", DESCENDING))
    return docs

def mongo_update_patient(patient_id: str, updates: Dict) -> bool:
    db = get_sync_db()
    updates["updated_at"] = _now()
    result = db.patients.update_one({"patient_id": patient_id}, {"$set": updates})
    return result.modified_count > 0

def mongo_save_prediction(patient_id: str, prediction: Dict) -> bool:
    db = get_sync_db()
    pred_doc = {**prediction, "saved_at": _now()}
    result = db.patients.update_one(
        {"patient_id": patient_id},
        {"$set": {"last_prediction": pred_doc, "updated_at": _now()}}
    )
    return result.modified_count > 0


# ═══════════════════════════════════════════════════════════════════
# Imaging Records
# ═══════════════════════════════════════════════════════════════════

def mongo_create_imaging_record(record: Dict) -> str:
    db = get_sync_db()
    doc = {**record, "created_at": _now()}
    result = db.imaging_records.insert_one(doc)
    return str(result.inserted_id)

def mongo_get_imaging_records(patient_id: str) -> List[Dict]:
    db = get_sync_db()
    docs = list(db.imaging_records.find(
        {"patient_id": patient_id}, {"_id": 0}
    ).sort("created_at", DESCENDING))
    return docs


# ═══════════════════════════════════════════════════════════════════
# Signal Records (Wearable)
# ═══════════════════════════════════════════════════════════════════

def mongo_create_signal_record(record: Dict) -> str:
    db = get_sync_db()
    doc = {**record, "created_at": _now()}
    result = db.signal_records.insert_one(doc)
    return str(result.inserted_id)

def mongo_get_latest_signal(patient_id: str) -> Optional[Dict]:
    db = get_sync_db()
    doc = db.signal_records.find_one(
        {"patient_id": patient_id},
        {"_id": 0},
        sort=[("created_at", DESCENDING)]
    )
    return doc


# ═══════════════════════════════════════════════════════════════════
# Alerts
# ═══════════════════════════════════════════════════════════════════

def mongo_create_alert(alert: Dict) -> str:
    db = get_sync_db()
    doc = {**alert, "is_resolved": False, "created_at": _now()}
    result = db.alerts.insert_one(doc)
    return str(result.inserted_id)

def mongo_get_alerts(patient_id: str) -> List[Dict]:
    db = get_sync_db()
    docs = list(db.alerts.find(
        {"patient_id": patient_id}, {"_id": 0}
    ).sort("created_at", DESCENDING))
    return docs

def mongo_resolve_alert(patient_id: str, alert_id: str) -> bool:
    db = get_sync_db()
    if alert_id == "all":
        result = db.alerts.update_many(
            {"patient_id": patient_id, "is_resolved": False},
            {"$set": {"is_resolved": True, "resolved_at": _now()}}
        )
        return result.modified_count > 0
    else:
        result = db.alerts.update_one(
            {"alert_id": alert_id},
            {"$set": {"is_resolved": True, "resolved_at": _now()}}
        )
        return result.modified_count > 0


# ═══════════════════════════════════════════════════════════════════
# ML Datasets
# ═══════════════════════════════════════════════════════════════════

def mongo_create_dataset(dataset: Dict) -> str:
    db = get_sync_db()
    doc = {**dataset, "created_at": _now()}
    result = db.ml_datasets.insert_one(doc)
    return str(result.inserted_id)

def mongo_list_datasets() -> List[Dict]:
    db = get_sync_db()
    docs = list(db.ml_datasets.find({}, {"_id": 0}).sort("created_at", DESCENDING))
    return docs


# ═══════════════════════════════════════════════════════════════════
# Audit Log
# ═══════════════════════════════════════════════════════════════════

def mongo_write_audit(log: Dict) -> None:
    try:
        db = get_sync_db()
        db.audit_logs.insert_one({**log, "timestamp": _now()})
    except Exception:
        pass  # Never break the main request


# ═══════════════════════════════════════════════════════════════════
# Async versions for telemetry
# ═══════════════════════════════════════════════════════════════════

async def async_create_alert(alert: Dict) -> str:
    db = get_async_db()
    doc = {**alert, "is_resolved": False, "created_at": _now()}
    result = await db.alerts.insert_one(doc)
    return str(result.inserted_id)


def ping_mongo() -> bool:
    """Test MongoDB connection. Returns True if successful."""
    try:
        client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=3000)
        client.admin.command("ping")
        client.close()
        return True
    except Exception as e:
        print(f"[MongoDB] Connection failed: {e}")
        return False
