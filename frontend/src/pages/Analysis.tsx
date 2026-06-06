import React, { useEffect, useState, useRef } from 'react';
import {
    Activity, Heart, Wind, Thermometer, TrendingUp,
    Clock, AlertCircle, Wifi, WifiOff, Brain, Zap
} from 'lucide-react';
import {
    AreaChart, Area, XAxis, YAxis, CartesianGrid,
    Tooltip, ResponsiveContainer, ReferenceLine
} from 'recharts';
import { clinicalService, TelemetrySocket } from '../services/api';

interface AnalysisProps {
    selectedPatientId: string;
}

const MetricCard = ({ icon: Icon, label, value, unit, color, status, loading, live }: any) => (
    <div className={`glass-card flex flex-col gap-4 transition-all duration-500 ${live ? 'border-green-500/30 shadow-green-500/10 shadow-lg' : ''}`}>
        <div className="flex items-center justify-between">
            <div className={`p-2 rounded-lg bg-${color}/10 text-${color}`}>
                <Icon className="w-5 h-5" />
            </div>
            <div className="flex items-center gap-2">
                {live && <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />}
                {loading ? (
                    <div className="w-12 h-4 bg-white/5 rounded animate-pulse" />
                ) : value ? (
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full bg-${status === 'Normal' ? 'green-500/10 text-green-500 border border-green-500' : 'red-500/10 text-red-500 border border-red-500'}/20 uppercase`}>
                        {status}
                    </span>
                ) : null}
            </div>
        </div>
        <div className="flex flex-col">
            <span className="text-xs text-muted font-medium">{label}</span>
            <div className="flex items-baseline gap-1">
                {loading ? (
                    <div className="w-20 h-8 bg-white/5 rounded animate-pulse mt-1" />
                ) : value != null ? (
                    <>
                        <span className="text-2xl font-bold tabular-nums">{value}</span>
                        <span className="text-xs text-muted font-bold">{unit}</span>
                    </>
                ) : (
                    <span className="text-sm text-muted italic">No Data</span>
                )}
            </div>
        </div>
    </div>
);

const SHAPChart = ({ shapValues }: { shapValues: Record<string, number> }) => {
    const sorted = Object.entries(shapValues).sort((a, b) => b[1] - a[1]);
    const colors = ['#e60000', '#ff4d00', '#ff9900', '#ffd700', '#8aff00', '#00ccff', '#0066ff', '#6600ff', '#cc00ff'];
    return (
        <div className="flex flex-col gap-3">
            {sorted.map(([key, val], i) => (
                <div key={key} className="flex items-center gap-3">
                    <span className="text-[11px] text-muted font-medium w-36 text-right shrink-0">{key}</span>
                    <div className="flex-1 h-5 bg-white/5 rounded-full overflow-hidden">
                        <div
                            className="h-full rounded-full transition-all duration-700"
                            style={{
                                width: `${val}%`,
                                background: colors[i % colors.length],
                                boxShadow: `0 0 8px ${colors[i % colors.length]}66`
                            }}
                        />
                    </div>
                    <span className="text-[11px] font-bold font-mono w-12 shrink-0" style={{ color: colors[i % colors.length] }}>
                        {val.toFixed(1)}%
                    </span>
                </div>
            ))}
        </div>
    );
};

const Analysis: React.FC<AnalysisProps> = ({ selectedPatientId }) => {
    const [metrics, setMetrics] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [liveData, setLiveData] = useState<any>(null);
    const [liveConnected, setLiveConnected] = useState(false);
    const [history, setHistory] = useState<any[]>([]);
    const [shapValues, setShapValues] = useState<Record<string, number> | null>(null);
    const [liveAlerts, setLiveAlerts] = useState<any[]>([]);
    const socketRef = useRef<TelemetrySocket | null>(null);
    const historyRef = useRef<any[]>([]);

    // Fetch stored signal data
    useEffect(() => {
        const fetchSignals = async () => {
            if (!selectedPatientId) { setLoading(false); return; }
            setLoading(true);
            try {
                const data = await clinicalService.getSignals(selectedPatientId);
                const m = data.metrics || null;
                setMetrics(m);
            } catch (err) {
                setMetrics(null);
            } finally {
                setLoading(false);
            }
        };
        fetchSignals();
    }, [selectedPatientId]);

    // Fetch SHAP values from last prediction
    useEffect(() => {
        if (!selectedPatientId) return;
        const fetchSummary = async () => {
            try {
                const data = await fetch(`http://localhost:8000/api/v1/prediction/summary/${selectedPatientId}`).then(r => r.json());
                if (data?.explainability?.shap_values) {
                    setShapValues(data.explainability.shap_values);
                }
            } catch { /* no prediction yet */ }
        };
        fetchSummary();
    }, [selectedPatientId]);

    // WebSocket live telemetry connection
    useEffect(() => {
        if (!selectedPatientId) return;

        socketRef.current = new TelemetrySocket(
            selectedPatientId,
            (data) => {
                if (data.metrics) {
                    const m = data.metrics;
                    setLiveData(m);
                    // Add to rolling history (max 60 points)
                    const point = {
                        time: new Date(m.server_ts || Date.now()).toLocaleTimeString(),
                        hr: m.hr ?? null,
                        spo2: m.spo2 ?? null,
                        resp: m.resp ?? null,
                    };
                    historyRef.current = [...historyRef.current.slice(-59), point];
                    setHistory([...historyRef.current]);

                    // Show live alerts
                    if (data.triggered_alerts?.length > 0) {
                        setLiveAlerts(prev => [...data.triggered_alerts, ...prev].slice(0, 5));
                    }
                }
            },
            setLiveConnected
        );
        socketRef.current.connect();

        return () => {
            socketRef.current?.disconnect();
        };
    }, [selectedPatientId]);

    const activeMetrics = liveData || metrics;

    const getStatus = (key: string, val: number) => {
        const thresholds: Record<string, [number, number]> = {
            hr: [45, 120], spo2: [93, 101], resp: [10, 25], temp: [35.5, 38.5]
        };
        const [lo, hi] = thresholds[key] || [0, 999];
        return val >= lo && val <= hi ? 'Normal' : 'Alert';
    };

    if (!selectedPatientId) return (
        <div className="flex flex-col items-center justify-center h-screen w-full opacity-40">
            <AlertCircle className="w-12 h-12 mb-4" />
            <h3 className="text-xl font-bold">Select Patient for Signal Analysis</h3>
        </div>
    );

    return (
        <div className="flex flex-col gap-8 p-8 pt-24 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header */}
            <div className="flex justify-between items-end">
                <div className="flex flex-col gap-2">
                    <h2 className="text-3xl font-bold tracking-tight">Physiological Signal Monitoring</h2>
                    <p className="text-muted text-sm">
                        Temporal Transformer analysis on wearable streams for Patient <strong className="text-white">{selectedPatientId}</strong>
                    </p>
                </div>
                <div className={`flex items-center gap-2 px-4 py-2 rounded-xl border transition-all ${liveConnected ? 'border-green-500/30 bg-green-500/10 text-green-400' : 'border-white/10 bg-white/5 text-muted'}`}>
                    {liveConnected ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                    <span className="text-xs font-bold">{liveConnected ? 'Live Stream Active' : 'Offline'}</span>
                </div>
            </div>

            {/* Live Metric Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <MetricCard icon={Heart} label="Heart Rate" value={activeMetrics?.hr?.toFixed(0)} unit="bpm" color="primary" status={activeMetrics?.hr ? getStatus('hr', activeMetrics.hr) : ''} loading={loading} live={liveConnected} />
                <MetricCard icon={Wind} label="SpO₂ Saturation" value={activeMetrics?.spo2?.toFixed(1)} unit="%" color="secondary" status={activeMetrics?.spo2 ? getStatus('spo2', activeMetrics.spo2) : ''} loading={loading} live={liveConnected} />
                <MetricCard icon={Activity} label="Respiration Rate" value={activeMetrics?.resp?.toFixed(0)} unit="br/m" color="accent" status={activeMetrics?.resp ? getStatus('resp', activeMetrics.resp) : ''} loading={loading} live={liveConnected} />
                <MetricCard icon={Thermometer} label="Skin Temperature" value={activeMetrics?.temp?.toFixed(1)} unit="°C" color="muted" status={activeMetrics?.temp ? getStatus('temp', activeMetrics.temp) : ''} loading={loading} live={liveConnected} />
            </div>

            {/* Live Charts + SHAP */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Live HR Chart */}
                <div className="lg:col-span-2 glass-card flex flex-col gap-4 h-[350px]">
                    <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold flex items-center gap-2">
                            <Activity className="w-5 h-5 text-primary" />
                            Live Temporal Signal
                        </h3>
                        <span className="text-[10px] font-bold text-muted uppercase">Rolling 60s window</span>
                    </div>
                    <div className="flex-1 w-full">
                        {history.length > 1 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={history}>
                                    <defs>
                                        <linearGradient id="colorHr" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#e60000" stopOpacity={0.3} />
                                            <stop offset="95%" stopColor="#e60000" stopOpacity={0} />
                                        </linearGradient>
                                        <linearGradient id="colorSpo2" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2} />
                                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                                    <XAxis dataKey="time" hide />
                                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#888', fontSize: 10 }} />
                                    <Tooltip contentStyle={{ backgroundColor: '#111', border: 'none', borderRadius: '8px' }} />
                                    <ReferenceLine y={120} stroke="#ef4444" strokeDasharray="4 3" label={{ value: "Tachy", fill: "#ef444488", fontSize: 9 }} />
                                    <ReferenceLine y={60} stroke="#22c55e" strokeDasharray="4 3" />
                                    <Area type="monotone" dataKey="hr" stroke="#ff3333" fillOpacity={1} fill="url(#colorHr)" strokeWidth={2} dot={false} name="HR (bpm)" />
                                    <Area type="monotone" dataKey="spo2" stroke="#3b82f6" fillOpacity={1} fill="url(#colorSpo2)" strokeWidth={1.5} dot={false} name="SpO₂ (%)" />
                                </AreaChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center opacity-20 gap-3">
                                <Clock className="w-10 h-10" />
                                <span className="text-xs font-bold uppercase">Connect wearable device to see live data</span>
                            </div>
                        )}
                    </div>
                </div>

                {/* Live Alerts Panel */}
                <div className="glass-card flex flex-col gap-4">
                    <h3 className="text-lg font-bold flex items-center gap-2">
                        <Zap className="w-5 h-5 text-accent" />
                        Live Threshold Alerts
                    </h3>
                    <div className="flex flex-col gap-3 flex-1 overflow-y-auto">
                        {liveAlerts.length > 0 ? liveAlerts.map((al, i) => (
                            <div key={i} className={`p-3 rounded-xl border text-xs ${al.priority === 'Critical' ? 'bg-red-500/10 border-red-500/20 text-red-400' : 'bg-amber-500/10 border-amber-500/20 text-amber-400'}`}>
                                <p className="font-bold uppercase text-[10px] mb-1">{al.priority} · {al.type}</p>
                                <p className="font-medium leading-tight text-white/80">{al.type} detected via live telemetry.</p>
                            </div>
                        )) : (
                            <div className="flex-1 flex flex-col items-center justify-center opacity-20 gap-2">
                                <Activity className="w-8 h-8" />
                                <span className="text-xs font-bold uppercase text-center">No live alerts.<br />Stream active.</span>
                            </div>
                        )}
                    </div>
                    <div className="pt-4 border-t border-white/5">
                        <div className="text-[10px] text-muted font-medium space-y-1">
                            <p>🔴 HR &gt; 120 bpm → Tachycardia</p>
                            <p>🔴 SpO₂ &lt; 93% → Hypoxemia</p>
                            <p>🟠 Temp &gt; 38.5°C → Pyrexia</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* SHAP Explainability Panel */}
            <div className="glass-card flex flex-col gap-6">
                <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold flex items-center gap-2">
                        <Brain className="w-5 h-5 text-primary" />
                        AI Explainability — SHAP Feature Attribution
                    </h3>
                    <span className="text-[10px] text-muted uppercase font-bold">Run inference to populate</span>
                </div>
                {shapValues ? (
                    <SHAPChart shapValues={shapValues} />
                ) : (
                    <div className="flex flex-col items-center justify-center py-12 opacity-20 gap-3">
                        <Brain className="w-12 h-12" />
                        <span className="text-xs font-bold uppercase text-center">
                            Run Hemodynamic Analysis on the CFD Simulation page<br />to generate SHAP explanations here.
                        </span>
                    </div>
                )}
                {shapValues && (
                    <p className="text-[11px] text-muted leading-relaxed border-t border-white/5 pt-4">
                        <strong className="text-white">How to read:</strong> Each bar shows its relative contribution to the predicted clot risk score.
                        Values are computed using SHAP marginal attribution — a clinically validated method for AI transparency.
                    </p>
                )}
            </div>

            {/* Extended metrics from file upload */}
            {metrics && (
                <div className="glass-card flex flex-col gap-4">
                    <h3 className="text-lg font-bold flex items-center gap-2">
                        <TrendingUp className="w-5 h-5 text-secondary" />
                        Uploaded Signal Statistics
                    </h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {[
                            { label: 'HR Max', value: metrics.hr_max, unit: 'bpm' },
                            { label: 'HR Min', value: metrics.hr_min, unit: 'bpm' },
                            { label: 'HR Std Dev', value: metrics.hr_std, unit: 'σ' },
                            { label: 'SpO₂ Min', value: metrics.spo2_min, unit: '%' },
                            { label: 'Samples', value: metrics.sample_count, unit: 'pts' },
                            { label: 'Duration', value: metrics.duration_seconds, unit: 's' },
                            { label: 'AFib Risk', value: metrics.afib_risk_flag ? 'Elevated' : 'Low', unit: '' },
                        ].filter(m => m.value != null).map((m, i) => (
                            <div key={i} className="p-4 glass bg-white/5 rounded-xl flex flex-col gap-1">
                                <span className="text-[10px] text-muted uppercase font-bold">{m.label}</span>
                                <span className={`text-xl font-bold ${m.value === 'Elevated' ? 'text-red-400' : ''}`}>
                                    {m.value !== null && m.value !== undefined ? m.value : '—'}
                                    {m.unit && <span className="text-xs text-muted ml-1">{m.unit}</span>}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export default Analysis;
