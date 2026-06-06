import React, { useState } from 'react';
import {
    Activity, Wind, Play, RotateCcw,
    Layers, AlertCircle, Gauge, Atom, TrendingDown, Waves
} from 'lucide-react';
import VoxelVascular from '../components/VoxelVascular';
import { predictionService } from '../services/api';

interface SimulationProps {
    selectedPatientId: string;
    onPageChange: (page: string) => void;
}

const MetricTile = ({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color?: string }) => (
    <div className="p-4 rounded-xl border border-white/5 bg-white/5 flex flex-col gap-1 hover:bg-white/8 transition-all">
        <span className="text-[9px] font-bold text-white/40 uppercase tracking-widest">{label}</span>
        <span className={`text-lg font-mono font-bold ${color || 'text-white'}`}>{value}</span>
        {sub && <span className="text-[9px] text-white/30">{sub}</span>}
    </div>
);

const riskColor = (v: number) => v > 70 ? 'text-red-400' : v > 40 ? 'text-amber-400' : 'text-green-400';

const Simulation: React.FC<SimulationProps> = ({ selectedPatientId, onPageChange }) => {
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [result, setResult] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);

    const runAnalysis = async () => {
        if (!selectedPatientId) { setError("Please select a patient first."); return; }
        setIsAnalyzing(true);
        setError(null);
        try {
            const data = await predictionService.runInference(selectedPatientId);
            setResult(data.prediction_results);
        } catch (err: any) {
            setError(err.message || "Solver failed. Ensure the patient is registered.");
        } finally {
            setIsAnalyzing(false);
        }
    };

    const sim = result?.simulation_metrics;
    const visual = result?.visual_data;
    const xai = result?.explainability;
    const riskPct = result?.overall_clot_risk ?? 0;

    return (
        <div className="flex flex-col gap-8 p-8 pt-24 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header */}
            <div className="flex justify-between items-end">
                <div className="flex flex-col gap-2">
                    <h2 className="text-3xl font-bold tracking-tight">Hemodynamic CFD Solver</h2>
                    <p className="text-muted text-sm max-w-xl">
                        FSI + Carreau-Yasuda non-Newtonian model · WSS heatmap · Pulsatile Windkessel inlet
                        {selectedPatientId && <> · Patient <strong className="text-white">{selectedPatientId}</strong></>}
                    </p>
                </div>
                <div className="flex gap-4">
                    <button className="btn btn-secondary text-xs" onClick={() => { setResult(null); setError(null); }}>
                        <RotateCcw className="w-4 h-4" />
                        Reset
                    </button>
                    <button onClick={runAnalysis} disabled={isAnalyzing} className={`btn btn-primary text-xs ${isAnalyzing ? 'opacity-60 pointer-events-none' : ''}`}>
                        {isAnalyzing ? (
                            <span className="flex items-center gap-2">
                                <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                Solver Running...
                            </span>
                        ) : (
                            <span className="flex items-center gap-2 px-1">
                                <Play className="w-4 h-4" />
                                Run Hemodynamic Analysis
                            </span>
                        )}
                    </button>
                </div>
            </div>

            {error && (
                <div className="flex items-center gap-3 p-4 rounded-xl border border-red-500/20 bg-red-500/10 text-red-400">
                    <AlertCircle className="w-5 h-5 shrink-0" />
                    <span className="text-sm font-medium">{error}</span>
                </div>
            )}

            {/* Main Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8" style={{ minHeight: '560px' }}>
                {/* 3D Viewer */}
                <div className="lg:col-span-2 glass-card p-0 overflow-hidden" style={{ minHeight: '500px' }}>
                    <VoxelVascular
                        visualData={visual}
                        simulationMetrics={sim}
                    />
                </div>

                {/* CFD Panel */}
                <div className="flex flex-col gap-5">
                    {/* CFD Metrics */}
                    <div className="glass-card flex flex-col gap-4">
                        <h3 className="text-sm font-bold uppercase tracking-widest text-white/40 flex items-center gap-2">
                            <Atom className="w-4 h-4 text-primary" />
                            Solver Parameters
                        </h3>
                        <div className="grid grid-cols-2 gap-3">
                            <MetricTile label="Inlet Velocity" value={sim ? `${sim.inlet_velocity?.toFixed(2)} m/s` : '---'} sub="Windkessel peak" />
                            <MetricTile label="Reynolds #" value={sim?.reynolds_number?.toFixed(0) ?? '---'} sub={sim?.reynolds_number > 2300 ? 'Turbulent' : 'Laminar'} color={sim?.reynolds_number > 2300 ? 'text-red-400' : 'text-green-400'} />
                            <MetricTile label="Stenosis" value={sim ? `${sim.stenosis_fraction?.toFixed(1)}%` : '---'} sub="Lumen reduction" color={sim?.stenosis_fraction > 50 ? 'text-red-400' : 'text-amber-400'} />
                            <MetricTile label="Low-WSS Zones" value={sim ? `${sim.low_wss_ratio?.toFixed(1)}%` : '---'} sub="Thrombogenic area" color={sim?.low_wss_ratio > 30 ? 'text-red-400' : 'text-green-400'} />
                            <MetricTile label="Max Shear Stress" value={sim ? `${sim.shear_stress_max?.toFixed(3)} Pa` : '---'} sub="WSS peak" />
                            <MetricTile label="Stagnation Zones" value={sim?.stagnation_pockets ?? '---'} sub="Risk hotspots" />
                        </div>
                    </div>

                    {/* Risk Output */}
                    {result && (
                        <div className="glass-card flex flex-col gap-4">
                            <h3 className="text-sm font-bold uppercase tracking-widest text-white/40 flex items-center gap-2">
                                <Gauge className="w-4 h-4 text-primary" />
                                Multimodal Risk Output
                            </h3>

                            {/* Risk Gauge Bar */}
                            <div className="flex flex-col gap-2">
                                <div className="flex justify-between items-center">
                                    <span className="text-xs text-muted">Overall Clot Risk</span>
                                    <span className={`text-2xl font-bold font-mono ${riskColor(riskPct)}`}>{riskPct}%</span>
                                </div>
                                <div className="h-3 w-full bg-white/5 rounded-full overflow-hidden">
                                    <div
                                        className="h-full rounded-full transition-all duration-1000"
                                        style={{
                                            width: `${riskPct}%`,
                                            background: riskPct > 70 ? '#e60000' : riskPct > 40 ? '#ff9900' : '#22c55e',
                                            boxShadow: `0 0 12px ${riskPct > 70 ? '#e60000' : riskPct > 40 ? '#ff9900' : '#22c55e'}88`
                                        }}
                                    />
                                </div>
                            </div>

                            <div className="flex flex-col gap-2 text-xs">
                                <div className="flex justify-between">
                                    <span className="text-muted">Location</span>
                                    <span className="font-bold text-right max-w-[160px] leading-tight">{result.predicted_location}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-muted">Risk Timeframe</span>
                                    <span className="font-bold">{result.risk_timeframe_days} days</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-muted">Analysis Method</span>
                                    <span className="font-bold text-primary">{result.status}</span>
                                </div>
                            </div>

                            {/* Modality breakdown */}
                            {xai && (
                                <div className="pt-3 border-t border-white/5 flex flex-col gap-2">
                                    <span className="text-[10px] font-bold uppercase text-white/30">Modality Contributions</span>
                                    {[
                                        { label: 'CFD Hemodynamics', val: xai.cfd_risk, color: '#ff6600' },
                                        { label: 'Wearable Signal', val: xai.signal_risk, color: '#3b82f6' },
                                        { label: 'EHR Clinical', val: xai.ehr_risk, color: '#22c55e' },
                                    ].map(m => (
                                        <div key={m.label} className="flex items-center gap-2">
                                            <span className="text-[10px] text-muted w-28 shrink-0">{m.label}</span>
                                            <div className="flex-1 h-1.5 bg-white/5 rounded-full overflow-hidden">
                                                <div className="h-full rounded-full" style={{ width: `${m.val}%`, background: m.color }} />
                                            </div>
                                            <span className="text-[10px] font-mono w-10 text-right" style={{ color: m.color }}>{m.val?.toFixed(1)}%</span>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="flex gap-2 pt-4 border-t border-white/5 mt-2">
                                <button className="btn btn-secondary flex-1 py-3 text-[10px] flex items-center justify-center gap-2" onClick={() => onPageChange('analysis')}>
                                    <TrendingDown className="w-4 h-4" /> Signal XAI
                                </button>
                                <button className="btn btn-primary flex-1 py-3 text-[10px] flex items-center justify-center gap-2" onClick={() => predictionService.generateReport(selectedPatientId)}>
                                    <Layers className="w-4 h-4" /> Report
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Pre-run info state */}
                    {!result && !isAnalyzing && (
                        <div className="glass-card flex flex-col items-center justify-center py-8 gap-4 opacity-40">
                            <Waves className="w-10 h-10 text-primary" />
                            <p className="text-xs font-bold uppercase text-center leading-tight">
                                Run analysis to activate<br />Patient-Specific CFD
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* CFD Physics Info Banner */}
            <div className="glass-card p-4 border-primary/10 bg-primary/5 flex flex-wrap gap-6 items-center text-xs">
                <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-primary" />
                    <span className="text-muted">Model: <span className="text-white font-bold">Carreau-Yasuda Non-Newtonian</span></span>
                </div>
                <div className="flex items-center gap-2">
                    <Wind className="w-4 h-4 text-primary" />
                    <span className="text-muted">BC: <span className="text-white font-bold">3-Element Windkessel Inlet</span></span>
                </div>
                <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-primary" />
                    <span className="text-muted">Wall: <span className="text-white font-bold">FSI Elastic Compliance</span></span>
                </div>
                <div className="flex items-center gap-2">
                    <TrendingDown className="w-4 h-4 text-primary" />
                    <span className="text-muted">Visualization: <span className="text-white font-bold">WSS Heatmap (Jet Colormap)</span></span>
                </div>
            </div>
        </div>
    );
};

export default Simulation;
