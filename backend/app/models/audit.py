"""
Audit Logging Middleware & Model
==================================
HIPAA-grade audit trail for all patient data interactions.
Records actor, action, patient scope, IP address, and data snapshot.
"""

from sqlalchemy import Column, Integer, String, DateTime, JSON, Text
from app.db.session import Base
import datetime


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    actor_id = Column(String, default="system")    # Future: JWT user ID
    action = Column(String, index=True)             # e.g., CREATE_PATIENT, RUN_INFERENCE
    resource_type = Column(String)                  # patient, alert, imaging, prediction
    resource_id = Column(String, nullable=True)     # patient_id or record id
    method = Column(String)                         # POST, GET, DELETE
    endpoint = Column(String)
    ip_address = Column(String, nullable=True)
    status_code = Column(Integer)
    detail = Column(Text, nullable=True)
    data_snapshot = Column(JSON, nullable=True)     # Summarized data for forensics
