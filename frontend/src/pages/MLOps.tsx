import React, { useState, useEffect, useRef } from 'react';
import {
    Cpu, Upload, Database, FileType, Play, CheckCircle,
    AlertCircle, Loader2, Binary, Eye, BarChart2, RefreshCw
} from 'lucide-react';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

// ─── Model descriptions ────────────────────────────────────────────────────
const MODEL_CONFIGS = {
    imaging: {
        label: "U-Net Vessel Segmentation",
        color: "primary",
        description: "Trains on vascular imaging data. CSV must have pixel/feature columns + a vessel_label (0/1) column.",
        csvFormat: "patient_id, feat_1, feat_2, ..., vessel_label",
        icon: "🫀",
    },
    wearable: {
        label: "Temporal Transformer",
        color: "secondary",
        description: "Trains on wearable time-series. CSV must have hr, spo2, resp, temp columns + a label (0/1) column.",
        csvFormat: "hr, spo2, resp, temp, accel_x, accel_y, accel_z, label",
        icon: "⌚",
    },
    ehr: {
        label: "EHR Clinical Risk FFN",
        color: "accent",
        description: "Trains on electronic health records. CSV must have clinical columns + a label (0/1) column.",
        csvFormat: "age, bmi, smoking_status, recent_surgery, cancer_history, previous_clot, ..., label",
        icon: "📋",
    },
    fusion: {
        label: "Multimodal Fusion Engine",
        color: "muted",
        description: "Trains the cross-attention fusion model. CSV needs img_*, sig_*, ehr_*, cfd_* prefixed columns + risk_score.",
        csvFormat: "img_feat_1..512, sig_feat_1..64, ehr_feat_1..16, cfd_feat_1..10, risk_score",
        icon: "🧠",
    },
};

// ─── Upload card for one model ─────────────────────────────────────────────
const ModelUploadCard = ({ modelKey, config, onUploaded }: { modelKey: string; config: any; onUploaded: () => void }) => {
    const [name, setName] = useState('');
    const [dsType, setDsType] = useState('train');
    const [file, setFile] = useState<File | null>(null);
    const [status, setStatus] = useState<'idle' | 'uploading' | 'done' | 'error'>('idle');
    const [msg, setMsg] = useState('');

    const handleUpload = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!file || !name) return;
        setStatus('uploading');
        const fd = new FormData();
        fd.append('file', file);
        fd.append('name', name);
        fd.append('dataset_type', dsType);
        fd.append('model_target', modelKey);
        try {
            const res = await axios.post(`${API_URL}/mlops/upload-dataset`, fd, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            setMsg(res.data.message);
            setStatus('done');
            setFile(null);
            setName('');
            onUploaded();
        } catch (err: any) {
            setMsg(err.response?.data?.detail || 'Upload failed');
            setStatus('error');
        }
    };

    return (
        <div className={`glass-card flex flex-col gap-4 border border-${config.color}/20`}>
            <div className="flex items-center gap-3">
                <span className="text-2xl">{config.icon}</span>
                <div>
                    <h4 className={`font-bold text-sm text-${config.color}`}>{config.label}</h4>
                    <p className="text-[10px] text-muted leading-tight max-w-xs">{config.description}</p>
                </div>
            </div>

            <div className={`text-[9px] font-mono bg-white/5 rounded-lg px-3 py-2 text-muted border border-white/5`}>
                CSV: {config.csvFormat}
            </div>

            <form onSubmit={handleUpload} className="flex flex-col gap-3">
                <div className="flex gap-2">
                    <input
                        required
                        className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-primary/50 text-white"
                        placeholder="Dataset name"
                        value={name}
                        onChange={e => setName(e.target.value)}
                    />
                    <select
                        className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                        value={dsType}
                        onChange={e => setDsType(e.target.value)}
                    >
                        <option value="train" className="bg-surface">Train</option>
                        <option value="validate" className="bg-surface">Validate</option>
                        <option value="test" className="bg-surface">Test</option>
                    </select>
                </div>
                <div>
                    <input type="file" accept=".csv,.zip" id={`file-${modelKey}`} className="hidden"
                        onChange={e => setFile(e.target.files?.[0] || null)} />
                    <label htmlFor={`file-${modelKey}`}
                        className="flex items-center gap-2 cursor-pointer bg-white/5 border border-dashed border-white/10 rounded-xl px-4 py-3 text-xs text-muted hover:bg-white/8 transition-all justify-center">
                        {file ? (
                            <span className={`text-${config.color} font-bold flex items-center gap-2`}>
                                <CheckCircle className="w-4 h-4" /> {file.name}
                            </span>
                        ) : (
                            <><Upload className="w-4 h-4" /> Click to select CSV / ZIP</>
                        )}
                    </label>
                </div>
                <button
                    type="submit"
                    disabled={!file || status === 'uploading'}
                    className={`btn btn-secondary w-full py-2.5 text-xs flex items-center justify-center gap-2 ${!file ? 'opacity-40 pointer-events-none' : ''}`}
                >
                    {status === 'uploading' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    {status === 'uploading' ? 'Uploading...' : 'Upload Dataset'}
                </button>
            </form>

            {msg && (
                <div className={`text-[10px] px-3 py-2 rounded-lg ${status === 'done' ? 'bg-green-500/10 text-green-400 border border-green-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'}`}>
                    {msg}
                </div>
            )}
        </div>
    );
};

// ─── Main MLOps Page ───────────────────────────────────────────────────────
const MLOps: React.FC = () => {
    const [datasets, setDatasets] = useState<any[]>([]);
    const [weights, setWeights] = useState<any>({});
    const [trainingStatus, setTrainingStatus] = useState<any>({});
    const [trainLog, setTrainLog] = useState<any[]>([]);
    const [loadingDs, setLoadingDs] = useState(true);
    const [activeTraining, setActiveTraining] = useState<string | null>(null);
    const [epochs, setEpochs] = useState(10);
    const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const fetchAll = async () => {
        try {
            const [dsRes, wRes, statusRes] = await Promise.all([
                axios.get(`${API_URL}/mlops/datasets`),
                axios.get(`${API_URL}/mlops/model-weights`),
                axios.get(`${API_URL}/mlops/training-status`),
            ]);
            setDatasets(dsRes.data);
            setWeights(wRes.data);
            setTrainingStatus(statusRes.data.processes || {});
            setTrainLog(statusRes.data.log || []);
            if (!statusRes.data.any_running && pollRef.current) {
                clearInterval(pollRef.current);
                pollRef.current = null;
                setActiveTraining(null);
            }
        } catch { /* silently ignore */ }
        setLoadingDs(false);
    };

    useEffect(() => {
        fetchAll();
        return () => { if (pollRef.current) clearInterval(pollRef.current); };
    }, []);

    const startPolling = () => {
        if (pollRef.current) clearInterval(pollRef.current);
        pollRef.current = setInterval(fetchAll, 2000);
    };

    const triggerTraining = async (modelType: string) => {
        setActiveTraining(modelType);
        try {
            const res = await axios.post(`${API_URL}/mlops/trigger-training/${modelType}?epochs=${epochs}`);
            alert(res.data.message);
            startPolling();
        } catch (err: any) {
            alert(err.response?.data?.detail || 'Failed to start training');
            setActiveTraining(null);
        }
    };

    const modelTypeCount = (key: string) => datasets.filter(d => d.model_target === key && d.dataset_type === 'train').length;

    return (
        <div className="flex flex-col gap-8 p-8 pt-24 animate-in fade-in duration-700">
            {/* Header */}
            <div className="flex justify-between items-start flex-wrap gap-4">
                <div className="flex flex-col gap-1">
                    <h2 className="text-3xl font-bold tracking-tight flex items-center gap-3">
                        <Cpu className="w-8 h-8 text-primary" /> ML Research & Training Hub
                    </h2>
                    <p className="text-muted text-sm max-w-2xl">
                        Upload <strong className="text-white">model-specific</strong> datasets and trigger real training pipelines. Each model requires its own correctly formatted CSV.
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-bold text-muted uppercase">Epochs</label>
                        <input type="number" min={1} max={200} value={epochs}
                            onChange={e => setEpochs(parseInt(e.target.value) || 10)}
                            className="w-20 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none" />
                    </div>
                    <button onClick={fetchAll} className="btn btn-secondary text-xs mt-5 flex items-center gap-2">
                        <RefreshCw className="w-4 h-4" /> Refresh
                    </button>
                </div>
            </div>

            {/* Model Weight Status */}
            <div className="glass-card flex flex-col gap-4">
                <h3 className="text-sm font-bold uppercase text-muted tracking-widest flex items-center gap-2">
                    <BarChart2 className="w-4 h-4 text-primary" /> Current Model Weights on Disk
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    {Object.entries(MODEL_CONFIGS).map(([key, cfg]) => {
                        const wKey = {
                            imaging: "U-Net (Vessel Segmentation)",
                            wearable: "Temporal Transformer (Wearable)",
                            ehr: "EHR Risk FFN",
                            fusion: "Multimodal Fusion Engine",
                        }[key] || "";
                        const w = weights[wKey];
                        const isRunning = trainingStatus[key] === "running";
                        return (
                            <div key={key} className="flex flex-col gap-3 p-4 glass bg-white/5 rounded-2xl">
                                <div className="flex items-center justify-between">
                                    <span className="text-lg">{cfg.icon}</span>
                                    {isRunning ? (
                                        <span className="text-[9px] bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded-full border border-amber-500/20 animate-pulse font-bold">TRAINING</span>
                                    ) : w?.trained ? (
                                        <span className="text-[9px] bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full border border-green-500/20 font-bold">LOADED ✓</span>
                                    ) : (
                                        <span className="text-[9px] bg-white/5 text-muted px-2 py-0.5 rounded-full border border-white/10 font-bold">NO WEIGHTS</span>
                                    )}
                                </div>
                                <div>
                                    <p className={`text-xs font-bold text-${cfg.color}`}>{cfg.label}</p>
                                    {w?.trained && <p className="text-[9px] text-muted mt-0.5">{w.size_mb} MB</p>}
                                    <p className="text-[9px] text-muted mt-1">
                                        {modelTypeCount(key)} train dataset(s)
                                    </p>
                                </div>
                                <button
                                    onClick={() => triggerTraining(key)}
                                    disabled={isRunning || activeTraining !== null}
                                    className={`btn text-[10px] py-2 w-full flex items-center justify-center gap-1.5 ${isRunning ? 'bg-amber-500/20 text-amber-400 cursor-not-allowed' : `btn-primary bg-${cfg.color}/10 hover:bg-${cfg.color}/20 text-${cfg.color} border border-${cfg.color}/20`}`}
                                >
                                    {isRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                                    {isRunning ? 'Training...' : `Train ${cfg.label.split(' ')[0]}`}
                                </button>
                            </div>
                        );
                    })}
                </div>

                {/* Train All button */}
                <button
                    onClick={() => triggerTraining('all')}
                    disabled={trainingStatus['all'] === 'running' || activeTraining !== null}
                    className="btn btn-primary w-full py-3 flex items-center justify-center gap-2 shadow-lg shadow-primary/20"
                >
                    {trainingStatus['all'] === 'running' ? (
                        <><Loader2 className="w-4 h-4 animate-spin" /> Full Pipeline Running...</>
                    ) : (
                        <><Play className="w-4 h-4" /> Trigger Full Training Pipeline (All 4 Models)</>
                    )}
                </button>
            </div>

            {/* Upload Columns per Model */}
            <div>
                <h3 className="text-sm font-bold uppercase text-muted tracking-widest mb-4 flex items-center gap-2">
                    <Upload className="w-4 h-4 text-primary" /> Upload Training Data — Per Model
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {Object.entries(MODEL_CONFIGS).map(([key, cfg]) => (
                        <ModelUploadCard key={key} modelKey={key} config={cfg} onUploaded={fetchAll} />
                    ))}
                </div>
            </div>

            {/* Dataset Registry */}
            {datasets.length > 0 && (
                <div className="glass-card flex flex-col gap-4">
                    <h3 className="text-sm font-bold uppercase text-muted tracking-widest flex items-center gap-2">
                        <Binary className="w-4 h-4 text-primary" /> Dataset Registry ({datasets.length})
                    </h3>
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                            <thead>
                                <tr className="border-b border-white/5 text-muted">
                                    <th className="py-2 px-3">Name</th>
                                    <th className="py-2 px-3">Model</th>
                                    <th className="py-2 px-3">Type</th>
                                    <th className="py-2 px-3">Size</th>
                                    <th className="py-2 px-3">Date</th>
                                </tr>
                            </thead>
                            <tbody>
                                {datasets.map((ds, i) => (
                                    <tr key={i} className="border-b border-white/5 hover:bg-white/5 transition-all">
                                        <td className="py-2 px-3 font-bold text-white max-w-[160px] truncate">{ds.name}</td>
                                        <td className="py-2 px-3">
                                            <span className="text-[9px] bg-primary/10 text-primary px-2 py-0.5 rounded-full border border-primary/20 uppercase font-bold">
                                                {ds.model_target || 'general'}
                                            </span>
                                        </td>
                                        <td className="py-2 px-3">
                                            <span className={`text-[9px] px-2 py-0.5 rounded-full border uppercase font-bold ${ds.dataset_type === 'train' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' :
                                                    ds.dataset_type === 'validate' ? 'bg-green-500/10 text-green-400 border-green-500/20' :
                                                        'bg-purple-500/10 text-purple-400 border-purple-500/20'}`}>
                                                {ds.dataset_type}
                                            </span>
                                        </td>
                                        <td className="py-2 px-3 text-muted">{ds.file_size_bytes ? `${(ds.file_size_bytes / 1024).toFixed(1)} KB` : '—'}</td>
                                        <td className="py-2 px-3 text-muted font-mono">{ds.created_at ? new Date(ds.created_at).toLocaleDateString() : '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Live Training Log */}
            {trainLog.length > 0 && (
                <div className="glass-card flex flex-col gap-3">
                    <h3 className="text-sm font-bold uppercase text-muted tracking-widest flex items-center gap-2">
                        <Eye className="w-4 h-4 text-primary" /> Live Training Log
                    </h3>
                    <div className="bg-black/40 rounded-xl p-4 font-mono text-[10px] max-h-[200px] overflow-y-auto flex flex-col gap-1">
                        {trainLog.map((entry, i) => (
                            <div key={i} className="flex gap-4 text-green-400">
                                <span className="text-muted shrink-0">[{entry.stage}]</span>
                                <span>Epoch {entry.epoch}/{entry.total_epochs}</span>
                                <span>Loss: {entry.loss}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export default MLOps;
