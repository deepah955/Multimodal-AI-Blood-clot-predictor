import React from 'react';
import {
    AlertTriangle,
    MapPin,
    Clock,
    Search,
    Filter,
    CheckCircle,
    MoreVertical,
    Activity
} from 'lucide-react';
import { clinicalService } from '../services/api';

interface AlertsProps {
    selectedPatientId: string;
}

const Alerts: React.FC<AlertsProps> = ({ selectedPatientId }) => {
    const [alerts, setAlerts] = React.useState<any[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [filterPriority, setFilterPriority] = React.useState<'All' | 'Critical' | 'High'>('All');

    const filteredAlerts = React.useMemo(() => {
        if (filterPriority === 'All') return alerts;
        return alerts.filter(a => a.priority === filterPriority);
    }, [alerts, filterPriority]);

    const fetchAlerts = async () => {
        if (!selectedPatientId) return;
        setLoading(true);
        try {
            const data = await clinicalService.getAlerts(selectedPatientId);
            setAlerts(data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    React.useEffect(() => {
        fetchAlerts();
    }, [selectedPatientId]);

    const handleResolve = async (id: string) => {
        try {
            await clinicalService.resolveAlert(selectedPatientId, id);
            await fetchAlerts();
        } catch (err) {
            console.error(err);
        }
    };

    return (
        <div className="flex flex-col gap-8 p-8 pt-24 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="flex justify-between items-end">
                <div className="flex flex-col gap-2">
                    <h2 className="text-3xl font-bold tracking-tight">Clinical Alert Management</h2>
                    <p className="text-muted text-sm">Automated risk notifications prioritized by AI confidence scores for Patient {selectedPatientId}.</p>
                </div>
                <div className="flex gap-4">
                    <button
                        className={`btn text-xs ${filterPriority !== 'All' ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setFilterPriority(p => p === 'All' ? 'Critical' : p === 'Critical' ? 'High' : 'All')}
                    >
                        <Filter className="w-4 h-4" /> Filter: {filterPriority}
                    </button>
                    <button className="btn btn-primary text-xs" onClick={() => handleResolve('all')}>
                        Resolve All
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
                {loading ? (
                    Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="glass-card h-32 animate-pulse bg-white/5" />
                    ))
                ) : filteredAlerts.length === 0 ? (
                    <div className="glass-card flex flex-col items-center justify-center p-20 gap-4 opacity-50">
                        <CheckCircle className="w-12 h-12 text-green-500" />
                        <span className="text-lg font-bold">No Active Alerts</span>
                        <p className="text-sm">Patient's vascular markers are within safe bounds.</p>
                    </div>
                ) : (
                    filteredAlerts.map(alert => (
                        <div key={alert.id} className={`glass-card flex items-center justify-between p-6 gap-8 group ${alert.is_resolved ? 'opacity-40 grayscale' : ''}`}>
                            <div className="flex items-center gap-6 flex-1">
                                <div className={`p-4 rounded-2xl ${alert.priority === 'Critical' ? 'bg-primary/10 text-primary animate-pulse' : alert.priority === 'High' ? 'bg-orange-500/10 text-orange-500' : 'bg-blue-500/10 text-blue-500'}`}>
                                    <AlertTriangle className="w-8 h-8" />
                                </div>
                                <div className="flex flex-col gap-1">
                                    <div className="flex items-center gap-3">
                                        <span className="text-xs font-bold text-muted uppercase tracking-widest">{alert.alert_id}</span>
                                        <span className={`text-xs px-2 py-0.5 rounded-full border ${alert.priority === 'Critical' ? 'border-primary/20 bg-primary/5 text-primary' : 'border-white/10 bg-white/5'}`}>{alert.priority}</span>
                                    </div>
                                    <h3 className="text-lg font-bold">{alert.type}</h3>
                                    <p className="text-sm text-muted max-w-2xl">{alert.message}</p>
                                </div>
                            </div>

                            <div className="flex flex-col items-end gap-3 shrink-0">
                                <div className="flex gap-2">
                                    <button className="p-2 hover:bg-white/5 rounded-lg border border-transparent hover:border-white/10 transition-all">
                                        <Search className="w-4 h-4 text-muted" />
                                    </button>
                                    {!alert.is_resolved && (
                                        <button
                                            onClick={() => handleResolve(alert.alert_id)}
                                            className="p-2 hover:bg-white/5 rounded-lg border border-transparent hover:border-white/10 transition-all"
                                        >
                                            <CheckCircle className="w-4 h-4 text-green-500" />
                                        </button>
                                    )}
                                    <button className="p-2 hover:bg-white/5 rounded-lg border border-transparent hover:border-white/10 transition-all">
                                        <MoreVertical className="w-4 h-4 text-muted" />
                                    </button>
                                </div>
                                <div className="flex items-center gap-4 text-xs font-bold text-muted uppercase">
                                    <div className="flex items-center gap-1">
                                        <MapPin className="w-3 h-3" /> {alert.location}
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <Clock className="w-3 h-3" />
                                        {new Date(alert.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>

            <div className="glass-card bg-primary/5 border-primary/20 flex items-center justify-between p-8 mt-auto">
                <div className="flex items-center gap-6">
                    <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center border-4 border-primary/10">
                        <Activity className="w-8 h-8 text-primary animate-heartbeat" />
                    </div>
                    <div className="flex flex-col gap-1">
                        <h4 className="text-xl font-bold">Predictive Maintenance Active</h4>
                        <p className="text-sm text-muted">The AI engine is scanning patient cohorts for pre-symptomatic patterns.</p>
                    </div>
                </div>
                <button
                    className="btn btn-primary bg-primary/80 hover:bg-primary px-8"
                    onClick={() => {
                        alert("Global Risk Map requires connecting to the enterprise PACS network.");
                    }}
                >
                    View Global Risk Map
                </button>
            </div>
        </div>
    );
};

export default Alerts;
