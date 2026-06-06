import React, { useEffect, useState } from 'react';
import {
    Activity,
    TrendingUp,
    AlertCircle,
    MapPin,
    Calendar,
    TrendingDown,
    ArrowRight,
    Clock
} from 'lucide-react';
import {
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer
} from 'recharts';

import { predictionService } from '../services/api';
import PatientSelector from '../components/PatientSelector';

const barDataMock: any[] = [];

const StatCard = ({ icon: Icon, label, value, trend, trendValue, color }: any) => (
    <div className="glass-card flex-1 min-w-[240px]">
        <div className="flex items-start justify-between mb-4">
            <div className={`p-3 rounded-2xl bg-${color}/10 border border-${color}/20 text-${color}`}>
                <Icon className="w-6 h-6" />
            </div>
            <div className={`flex items-center gap-1 text-xs font-semibold ${trend === 'up' ? 'text-primary' : 'text-green-500'}`}>
                {trend === 'up' ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                {trendValue != null ? `${trendValue}%` : '0%'}
            </div>
        </div>
        <div className="flex flex-col gap-1">
            <span className="text-sm text-muted">{label}</span>
            <span className="text-2xl font-bold">{value}</span>
        </div>
    </div>
);

interface DashboardProps {
    selectedPatientId: string;
    onPatientChange: (id: string) => void;
    onPageChange: (page: string) => void;
}

const Dashboard: React.FC<DashboardProps> = ({ selectedPatientId, onPatientChange, onPageChange }) => {
    const [summary, setSummary] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!selectedPatientId) {
            setLoading(false);
            return;
        }
        const fetchSummary = async () => {
            setLoading(true);
            try {
                const data = await predictionService.getSummary(selectedPatientId);
                setSummary(data);
            } catch (err) {
                console.error("Failed to fetch summary", err);
            } finally {
                setLoading(false);
            }
        };
        fetchSummary();
    }, [selectedPatientId]);

    if (!selectedPatientId) return (
        <div className="flex flex-col items-center justify-center h-screen w-full gap-6 opacity-40 pt-20">
            <div className="w-24 h-24 bg-white/5 rounded-full flex items-center justify-center border border-white/10">
                <AlertCircle className="w-10 h-10" />
            </div>
            <div className="text-center flex flex-col gap-2">
                <h3 className="text-xl font-bold">No Patient Selected</h3>
                <p className="text-sm text-muted">Register a patient or select an existing one to begin clinical analysis.</p>
            </div>
            <div className="w-64">
                <PatientSelector onSelect={onPatientChange} />
            </div>
        </div>
    );

    if (loading) return (
        <div className="flex items-center justify-center h-screen w-full">
            <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
        </div>
    );

    return (
        <div className="flex flex-col gap-8 p-8 pt-24 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="flex justify-between items-end">
                <div className="flex flex-col gap-2">
                    <h2 className="text-3xl font-bold tracking-tight">Clinical AI Dashboard</h2>
                    <p className="text-muted text-sm">Patient Review: {selectedPatientId} | Status: {summary?.status || 'Active'}</p>
                </div>
                <div className="flex gap-4">
                    <button className="btn btn-secondary text-xs" onClick={() => onPageChange('analysis')}>
                        <Clock className="w-4 h-4 text-muted" /> Trends
                    </button>
                    <button
                        onClick={() => predictionService.generateReport(selectedPatientId)}
                        className="btn btn-primary text-xs bg-primary/80 hover:bg-primary"
                    >
                        Generate PDF Report
                    </button>
                    <PatientSelector onSelect={onPatientChange} />
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard
                    icon={Activity}
                    label="Risk Score"
                    value={`${summary?.overall_risk || '0'}%`}
                    trend={summary?.overall_risk > 50 ? "up" : "down"}
                    trendValue={Math.abs((summary?.overall_risk || 0) - 50).toFixed(1)}
                    color="primary"
                />
                <StatCard
                    icon={AlertCircle}
                    label="Active Alerts"
                    value={summary?.clots_detected || '0'}
                    trend={summary?.clots_detected > 0 ? "up" : "down"}
                    trendValue={summary?.clots_detected}
                    color="accent"
                />
                <StatCard
                    icon={TrendingUp}
                    label="Avg Hemodynamics"
                    value={`${summary?.velocity_avg || '0'} cm/s`}
                    trend={summary?.velocity_avg < 50 ? "down" : "up"}
                    trendValue={summary?.velocity_avg ? (Math.abs(summary.velocity_avg - 60) / 0.6).toFixed(1) : '0'}
                    color="secondary"
                />
                <StatCard
                    icon={Calendar}
                    label="Risk Horizon"
                    value={`~${summary?.days_to_peak || '0'} Days`}
                    trend="down"
                    trendValue="0"
                    color="muted"
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 glass-card h-[450px] flex flex-col gap-6">
                    <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold flex items-center gap-2">
                            <Activity className="w-5 h-5 text-primary" />
                            Multi-Modal Risk Trend
                        </h3>
                        <button
                            onClick={() => {
                                const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(summary, null, 2));
                                const dlAnchorElem = document.createElement('a');
                                dlAnchorElem.setAttribute("href", dataStr);
                                dlAnchorElem.setAttribute("download", `patient_${selectedPatientId}_summary.json`);
                                dlAnchorElem.click();
                            }}
                            className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                        >
                            Export Data <ArrowRight className="w-3 h-3" />
                        </button>
                    </div>
                    <div className="flex-1 w-full bg-white/2 rounded-2xl p-4">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={summary?.history || []}>
                                <defs>
                                    <linearGradient id="colorRisk" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#e60000" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="#e60000" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#888888', fontSize: 12 }} />
                                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#888888', fontSize: 12 }} unit="%" />
                                <Tooltip
                                    contentStyle={{ backgroundColor: '#111111', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '12px' }}
                                    itemStyle={{ color: '#ffffff' }}
                                />
                                <Area type="monotone" dataKey="risk" stroke="#ff4d4d" strokeWidth={3} fillOpacity={1} fill="url(#colorRisk)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="glass-card flex flex-col gap-6">
                    <h3 className="text-lg font-bold flex items-center gap-2">
                        <MapPin className="w-5 h-5 text-primary" />
                        Confidence Zones
                    </h3>
                    <div className="flex-1 w-full flex flex-col gap-6">
                        {summary?.overall_risk > 0 ? barDataMock.map((item, idx) => (
                            <div key={idx} className="flex flex-col gap-2">
                                <div className="flex justify-between items-end">
                                    <span className="text-sm font-medium">{item.location}</span>
                                    <span className="text-xs font-bold" style={{ color: item.color }}>{summary?.overall_risk}%</span>
                                </div>
                                <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden">
                                    <div
                                        className="h-full transition-all duration-1000"
                                        style={{
                                            width: `${summary?.overall_risk}%`,
                                            backgroundColor: item.color,
                                            boxShadow: `0 0 10px ${item.color}33`
                                        }}
                                    />
                                </div>
                            </div>
                        )) : (
                            <div className="flex-1 flex flex-col items-center justify-center opacity-20 gap-4">
                                <MapPin className="w-12 h-12" />
                                <span className="text-xs font-bold uppercase text-center">Incomplete Data for<br />Spatial Modeling</span>
                            </div>
                        )}
                    </div>
                    <div className="p-4 glass-card bg-primary/5 border-primary/20 rounded-2xl flex items-center gap-4">
                        <AlertCircle className="w-8 h-8 text-primary" />
                        <div className="flex flex-col">
                            <span className="text-xs font-bold text-primary uppercase text-[10px]">AI Assessment</span>
                            <span className="text-[12px] font-medium leading-tight">
                                {summary?.overall_risk > 70
                                    ? `Critical: Risk exceeds threshold for ${summary?.clot_location}. Immediate intervention required.`
                                    : `Baseline: No vascular stagnation detected for Patient ${selectedPatientId}.`}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
