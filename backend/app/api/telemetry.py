from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from app.services.mongo_service import async_create_alert, mongo_write_audit
import json
import datetime
from typing import Dict, List

router = APIRouter(prefix="/telemetry", tags=["Real-Time Telemetry"])

patient_connections: Dict[str, List[WebSocket]] = {}

ALERT_THRESHOLDS = {
    "hr_high": 120,
    "hr_low": 45,
    "spo2_low": 93,
    "resp_high": 25,
    "temp_high": 38.5,
    "temp_low": 35.5,
}


async def _check_and_create_alert(patient_id: str, metrics: dict) -> list:
    alerts_to_return = []
    hr = metrics.get("hr")
    spo2 = metrics.get("spo2")
    resp = metrics.get("resp")
    temp = metrics.get("temp")

    checks = [
        (hr and hr > ALERT_THRESHOLDS["hr_high"], "Tachycardia", f"Live HR {hr:.0f} bpm > {ALERT_THRESHOLDS['hr_high']} bpm threshold.", "Critical", "Cardiac"),
        (hr and hr < ALERT_THRESHOLDS["hr_low"], "Bradycardia", f"Live HR {hr:.0f} bpm below safe floor.", "High", "Cardiac"),
        (spo2 and spo2 < ALERT_THRESHOLDS["spo2_low"], "Hypoxemia", f"SpO₂ {spo2:.1f}% — possible pulmonary embolism.", "Critical", "Pulmonary"),
        (temp and temp > ALERT_THRESHOLDS["temp_high"], "Pyrexia", f"Skin temp {temp:.1f}°C — inflammatory response.", "High", "Systemic"),
        (resp and resp > ALERT_THRESHOLDS["resp_high"], "Tachypnea", f"Resp rate {resp:.0f} br/m > 25 — possible respiratory distress.", "High", "Respiratory"),
    ]

    import uuid
    for condition, alert_type, message, priority, location in checks:
        if condition:
            alert_doc = {
                "alert_id": str(uuid.uuid4())[:8].upper(),
                "patient_id": patient_id,
                "type": alert_type,
                "message": message,
                "priority": priority,
                "location": location
            }
            try:
                await async_create_alert(alert_doc)
            except Exception:
                pass
            alerts_to_return.append({"type": alert_type, "priority": priority, "alert_id": alert_doc["alert_id"]})

    return alerts_to_return


@router.websocket("/stream/{patient_id}")
async def websocket_telemetry(websocket: WebSocket, patient_id: str):
    await websocket.accept()

    if patient_id not in patient_connections:
        patient_connections[patient_id] = []
    patient_connections[patient_id].append(websocket)

    try:
        while True:
            data = await websocket.receive_text()
            try:
                metrics = json.loads(data)
            except json.JSONDecodeError:
                await websocket.send_json({"error": "Invalid JSON"})
                continue

            if not any(k in metrics for k in ["hr", "spo2", "resp", "temp"]):
                await websocket.send_json({"error": "At least one metric required: hr, spo2, resp, temp"})
                continue

            metrics["server_ts"] = datetime.datetime.utcnow().isoformat()
            metrics["patient_id"] = patient_id

            triggered = await _check_and_create_alert(patient_id, metrics)

            response = {
                "status": "received",
                "metrics": metrics,
                "triggered_alerts": triggered,
                "alert_count": len(triggered)
            }

            dead = []
            for conn in patient_connections.get(patient_id, []):
                try:
                    await conn.send_json(response)
                except Exception:
                    dead.append(conn)
            for conn in dead:
                patient_connections[patient_id].remove(conn)

    except WebSocketDisconnect:
        try:
            patient_connections[patient_id].remove(websocket)
        except (ValueError, KeyError):
            pass
    except Exception as e:
        try:
            await websocket.close(code=1011)
        except Exception:
            pass


@router.get("/connections")
async def get_active_connections():
    return {pid: len(cs) for pid, cs in patient_connections.items() if cs}
