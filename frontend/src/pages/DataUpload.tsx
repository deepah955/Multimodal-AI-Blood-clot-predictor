import React, { useState } from 'react';
import {
    Upload, FileIcon, Activity, Stethoscope, Clock,
    CheckCircle2, X, FileText, AlertCircle, ArrowRight
} from 'lucide-react';
import { ingestionService } from '../services/api';

interface UploadCardProps {
    id: string;
    title: string;
    subtitle: string;
    icon: any;
    accept: string;
    maxFiles: number;
    onUpload: (files: File[]) => Promise<void>;
    color: string;
    status: 'idle' | 'uploading' | 'completed' | 'error';
    errorMsg?: string;
}

const UploadCard: React.FC<UploadCardProps> = ({
    id, title, subtitle, icon: Icon, accept, maxFiles, onUpload, color, status, errorMsg
}) => {
    const [dragActive, setDragActive] = useState(false);
    const [files, setFiles] = useState<File[]>([]);

    const handleDrag = (e: React.DragEvent) => {
        e.preventDefault(); e.stopPropagation();
        setDragActive(e.type === "dragenter" || e.type === "dragover");
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault(); e.stopPropagation();
        setDragActive(false);
        if (e.dataTransfer.files?.[0]) {
            const newFiles = Array.from(e.dataTransfer.files).slice(0, maxFiles);
            setFiles(newFiles);
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        e.preventDefault();
        if (e.target.files?.[0]) {
            const newFiles = Array.from(e.target.files).slice(0, maxFiles);
            setFiles(newFiles);
        }
    };

    const handleSubmit = async () => {
        if (files.length === 0 || status === 'uploading') return;
        await onUpload(files);
    };

    return (
        <div className={`glass-card flex flex-col items-center justify-center gap-6 p-10 border-2 border-dashed transition-all
            ${dragActive ? 'border-primary bg-primary/5' : status === 'completed' ? 'border-green-500/40 bg-green-500/5' : status === 'error' ? 'border-red-500/40 bg-red-500/5' : 'border-white/10'}`}>
            <div className={`p-5 rounded-full bg-${color}/10 border border-${color}/20 text-${color} transition-transform ${status === 'completed' ? 'scale-110' : ''}`}>
                <Icon className="w-10 h-10" />
            </div>
            <div className="text-center flex flex-col gap-1">
                <h3 className="text-xl font-bold">{title}</h3>
                <p className="text-sm text-muted">{subtitle}</p>
            </div>

            <div className="w-full flex-1 min-h-[140px] flex flex-col items-center justify-center">
                <input
                    type="file"
                    id={`upload-${id}`}
                    className="hidden"
                    multiple={maxFiles > 1}
                    accept={accept}
                    onChange={handleChange}
                />
                <label
                    htmlFor={`upload-${id}`}
                    className="cursor-pointer text-sm font-medium p-4 border border-white/5 rounded-xl bg-white/[0.03] hover:bg-white/8 transition-all flex flex-col items-center gap-3 w-full"
                    onDragEnter={handleDrag} onDragLeave={handleDrag} onDragOver={handleDrag} onDrop={handleDrop}
                >
                    {files.length > 0 ? (
                        <div className="flex flex-col gap-2 w-full">
                            {files.map((f, i) => (
                                <div key={i} className="flex items-center justify-between p-2 glass bg-white/5 rounded-lg w-full">
                                    <div className="flex items-center gap-2 overflow-hidden px-2">
                                        <FileIcon className="w-4 h-4 shrink-0" />
                                        <span className="text-xs truncate">{f.name}</span>
                                        <span className="text-[9px] text-muted ml-auto shrink-0">
                                            {(f.size / 1024).toFixed(0)} KB
                                        </span>
                                    </div>
                                    <X className="w-4 h-4 text-muted hover:text-primary cursor-pointer shrink-0"
                                        onClick={(e) => { e.preventDefault(); setFiles([]); }} />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <>
                            <Upload className="w-8 h-8 text-muted mb-2 animate-bounce" />
                            <span className="text-center px-4">
                                Drag & Drop or <span className="text-primary font-bold hover:underline">browse</span>
                            </span>
                            <span className="text-xs text-muted">{accept} · Max {maxFiles} file{maxFiles > 1 ? 's' : ''}</span>
                        </>
                    )}
                </label>
            </div>

            {errorMsg && status === 'error' && (
                <div className="w-full flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                </div>
            )}

            <button
                onClick={handleSubmit}
                disabled={files.length === 0 || status === 'uploading'}
                className={`btn btn-primary w-full shadow-lg transition-all ${files.length === 0 ? 'opacity-40 pointer-events-none' : ''}`}
            >
                {status === 'uploading' ? (
                    <span className="flex items-center gap-3 justify-center">
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Processing...
                    </span>
                ) : status === 'completed' ? (
                    <span className="flex items-center gap-2 justify-center">
                        <CheckCircle2 className="w-4 h-4 text-green-300" />
                        Uploaded Successfully
                    </span>
                ) : (
                    <span className="flex items-center gap-2 justify-center">
                        <ArrowRight className="w-4 h-4" />
                        Ingest & Process
                    </span>
                )}
            </button>
        </div>
    );
};

interface DataUploadProps {
    selectedPatientId: string;
}

const DataUpload: React.FC<DataUploadProps> = ({ selectedPatientId }) => {
    const [statuses, setStatuses] = useState<Record<string, 'idle' | 'uploading' | 'completed' | 'error'>>({
        imaging: 'idle', wearable: 'idle', ehr: 'idle', lab: 'idle'
    });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [results, setResults] = useState<Record<string, any>>({});

    const setStatus = (id: string, s: 'idle' | 'uploading' | 'completed' | 'error') =>
        setStatuses(p => ({ ...p, [id]: s }));

    const handleUpload = async (id: string, files: File[]) => {
        if (!selectedPatientId) {
            setErrors(p => ({ ...p, [id]: "No patient selected. Please select or register a patient first." }));
            setStatus(id, 'error');
            return;
        }

        setStatus(id, 'uploading');
        setErrors(p => ({ ...p, [id]: '' }));

        try {
            let result: any;
            if (id === 'imaging') {
                result = await ingestionService.uploadImaging(files, selectedPatientId, "CT");
            } else if (id === 'wearable') {
                result = await ingestionService.uploadWearable(files[0], selectedPatientId);
            } else if (id === 'ehr') {
                result = await ingestionService.uploadEHR(files, selectedPatientId);
            } else if (id === 'lab') {
                // Use the lab endpoint
                const formData = new FormData();
                formData.append('file', files[0]);
                formData.append('patient_id', selectedPatientId);
                const res = await fetch('http://localhost:8000/api/v1/ingestion/upload-lab', {
                    method: 'POST',
                    body: formData
                });
                if (!res.ok) {
                    const err = await res.json();
                    throw new Error(err.detail || 'Upload failed');
                }
                result = await res.json();
            }
            setResults(p => ({ ...p, [id]: result }));
            setStatus(id, 'completed');
        } catch (error: any) {
            setErrors(p => ({ ...p, [id]: error.message || 'Upload failed. Check patient ID and try again.' }));
            setStatus(id, 'error');
        }
    };

    return (
        <div className="flex flex-col gap-10 p-8 pt-24 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="flex justify-between items-end">
                <div className="flex flex-col gap-2">
                    <h2 className="text-3xl font-bold tracking-tight">Multi-Modal Ingestion Engine</h2>
                    <p className="text-muted text-sm">
                        Upload imaging, wearable signals, EHR records, and lab results
                        {selectedPatientId
                            ? <> for Patient <strong className="text-white">{selectedPatientId}</strong></>
                            : <span className="text-amber-400"> — Please select a patient first</span>
                        }.
                    </p>
                </div>
            </div>

            {!selectedPatientId && (
                <div className="flex items-center gap-3 p-4 rounded-xl border border-amber-500/20 bg-amber-500/10 text-amber-400">
                    <AlertCircle className="w-5 h-5 shrink-0" />
                    <span className="text-sm font-medium">
                        No patient selected. Go to <strong>Risk Dashboard</strong> and register or select a patient, then return here to upload data.
                    </span>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <UploadCard
                    id="imaging"
                    title="Medical Imaging"
                    subtitle="CT, MRI, Doppler — DICOM headers auto-parsed"
                    icon={Stethoscope}
                    accept=".dcm,.nii,.nii.gz,.png,.jpg"
                    maxFiles={10}
                    onUpload={(files) => handleUpload('imaging', files)}
                    color="primary"
                    status={statuses.imaging}
                    errorMsg={errors.imaging}
                />
                <UploadCard
                    id="wearable"
                    title="Wearable Sensors"
                    subtitle="CSV with hr, spo2, resp, temp columns"
                    icon={Activity}
                    accept=".csv,.json"
                    maxFiles={1}
                    onUpload={(files) => handleUpload('wearable', files)}
                    color="secondary"
                    status={statuses.wearable}
                    errorMsg={errors.wearable}
                />
                <UploadCard
                    id="ehr"
                    title="EHR Records"
                    subtitle="JSON/CSV clinical history — auto-populates patient fields"
                    icon={FileText}
                    accept=".json,.csv,.xml"
                    maxFiles={3}
                    onUpload={(files) => handleUpload('ehr', files)}
                    color="accent"
                    status={statuses.ehr}
                    errorMsg={errors.ehr}
                />
                <UploadCard
                    id="lab"
                    title="Clinical Lab Data"
                    subtitle="D-dimer, Platelets, INR, Fibrinogen — CSV"
                    icon={Clock}
                    accept=".csv,.json"
                    maxFiles={1}
                    onUpload={(files) => handleUpload('lab', files)}
                    color="muted"
                    status={statuses.lab}
                    errorMsg={errors.lab}
                />
            </div>

            {/* Upload Results */}
            {Object.keys(results).length > 0 && (
                <div className="glass-card flex flex-col gap-4">
                    <h3 className="text-sm font-bold uppercase text-muted tracking-widest">Upload Results</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {Object.entries(results).map(([id, res]) => (
                            <div key={id} className="p-4 glass bg-white/5 rounded-xl flex flex-col gap-2">
                                <span className="text-[10px] font-bold uppercase text-primary">{id.toUpperCase()}</span>
                                <p className="text-xs text-white font-medium">{res.message}</p>
                                {res.dicom_metadata && !res.dicom_metadata.error && (
                                    <div className="text-[10px] text-muted space-y-0.5">
                                        <p>Modality: {res.dicom_metadata.modality} · KVP: {res.dicom_metadata.kvp}</p>
                                        <p>Age Detected: {res.dicom_metadata.patient_age}</p>
                                    </div>
                                )}
                                {res.parsed_metrics && (
                                    <div className="text-[10px] text-muted space-y-0.5">
                                        {res.parsed_metrics.hr && <p>Avg HR: {res.parsed_metrics.hr} bpm</p>}
                                        {res.parsed_metrics.spo2 && <p>Avg SpO₂: {res.parsed_metrics.spo2}%</p>}
                                        {res.parsed_metrics.sample_count && <p>Samples: {res.parsed_metrics.sample_count} pts</p>}
                                    </div>
                                )}
                                {res.auto_populated_fields?.length > 0 && (
                                    <p className="text-[10px] text-green-400">Auto-populated: {res.auto_populated_fields.join(', ')}</p>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export default DataUpload;
