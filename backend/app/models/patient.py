from sqlalchemy import Column, Integer, String, Float, JSON, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from app.db.session import Base
import datetime

class Patient(Base):
    __tablename__ = "patients"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(String, unique=True, index=True)
    name = Column(String)
    age = Column(Integer)
    bmi = Column(Float)
    smoking_status = Column(String)
    recent_surgery = Column(String)
    cancer_history = Column(String)
    previous_clot = Column(String)
    
    last_prediction = Column(JSON, nullable=True)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    # Relationships
    imaging_records = relationship("ImagingRecord", back_populates="patient")
    signal_records = relationship("SignalRecord", back_populates="patient")
    alerts = relationship("Alert", back_populates="patient")

class ImagingRecord(Base):
    __tablename__ = "imaging_records"
    
    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(String, ForeignKey("patients.patient_id"))
    scan_type = Column(String) # CT, MRI, etc.
    file_path = Column(String)
    status = Column(String, default="ready")
    dicom_metadata = Column(JSON, nullable=True)  # Parsed DICOM headers
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    
    patient = relationship("Patient", back_populates="imaging_records")

class SignalRecord(Base):
    __tablename__ = "signal_records"
    
    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(String, ForeignKey("patients.patient_id"))
    file_path = Column(String)
    metrics = Column(JSON, nullable=True) # Store analyzed HR, SpO2, etc.
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    
    patient = relationship("Patient", back_populates="signal_records")

class Alert(Base):
    __tablename__ = "alerts"
    
    id = Column(Integer, primary_key=True, index=True)
    alert_id = Column(String, unique=True)
    patient_id = Column(String, ForeignKey("patients.patient_id"))
    type = Column(String)
    message = Column(String)
    priority = Column(String) # Critical, High, Moderate, Low
    location = Column(String)
    is_resolved = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    
    patient = relationship("Patient", back_populates="alerts")

class MLDataset(Base):
    __tablename__ = "ml_datasets"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    dataset_type = Column(String) # 'train', 'test', 'validate'
    file_path = Column(String)
    sample_count = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
