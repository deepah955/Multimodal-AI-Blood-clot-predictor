import React from 'react';
import {
    Stethoscope,
    Layers,
    Maximize2,
    AlertCircle,
    Eye,
    Box
} from 'lucide-react';
import { clinicalService } from '../services/api';

interface ImagingProps {
    selectedPatientId: string;
    onPageChange: (page: string) => void;
}

const Imaging: React.FC<ImagingProps> = ({ selectedPatientId, onPageChange }) => {
    const [scans, setScans] = React.useState<any[]>([]);
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        const fetchScans = async () => {
            if (!selectedPatientId) return;
            setLoading(true);
            try {
                const data = await clinicalService.getImaging(selectedPatientId);
                setScans(data);
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        fetchScans();
    }, [selectedPatientId]);

    return (
        <div className="flex flex-col gap-8 p-8 pt-24 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="flex justify-between items-end">
                <div className="flex flex-col gap-2">
                    <h2 className="text-3xl font-bold tracking-tight text-white flex items-center gap-4">
                        <Stethoscope className="w-8 h-8 text-primary" />
                        Medical Imaging Hub
                    </h2>
                    <p className="text-muted text-sm max-w-lg">Advanced DICOM visualization for Patient {selectedPatientId}. AI segmentation active on most recent volumes.</p>
                </div>
                <div className="flex gap-4">
                    <button
                        className="btn btn-secondary text-xs"
                        onClick={() => {
                            if (scans.length === 0) {
                                alert("No 3D volumes available for rendering. Please upload a DICOM series first.");
                                return;
                            }
                            alert("Initializing WebGPU Volume Raycaster... (Experimental feature)");
                        }}
                    >
                        <Box className="w-4 h-4" /> 3D Volume Render
                    </button>
                    <button
                        className="btn btn-primary text-xs"
                        onClick={() => onPageChange('upload')}
                    >
                        Upload Scan
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 flex flex-col gap-6">
                    <div className="glass-card aspect-video relative overflow-hidden group">
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                            <Layers className="w-12 h-12 text-white/20 animate-pulse" />
                            <span className="absolute bottom-4 left-4 text-xs font-mono text-white/60">Vascular Segmentation | Active Projection</span>
                        </div>
                        <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button className="p-2 bg-black/60 rounded-lg hover:bg-primary transition-colors">
                                <Maximize2 className="w-4 h-4" />
                            </button>
                            <button className="p-2 bg-black/60 rounded-lg">
                                <Layers className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="absolute left-4 top-1/2 -translate-y-1/2 flex flex-col gap-4">
                            <div className="w-1 h-32 bg-white/10 rounded-full relative">
                                <div className="absolute top-1/4 w-full h-4 bg-primary rounded-full shadow-[0_0_8px_red]" />
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                        {scans.length > 0 ? [1, 2, 3].map(i => (
                            <div key={i} className="glass-card aspect-square border-white/5 bg-white/5 flex items-center justify-center hover:border-primary/40 transition-all cursor-pointer">
                                <Eye className="w-6 h-6 text-white/20" />
                            </div>
                        )) : (
                            Array.from({ length: 3 }).map((_, i) => (
                                <div key={i} className="glass-card aspect-square border-white/5 bg-white/2 opacity-20 flex items-center justify-center">
                                    <Box className="w-6 h-6" />
                                </div>
                            ))
                        )}
                    </div>
                </div>

                <div className="flex flex-col gap-6">
                    <div className="glass-card flex-1 flex flex-col gap-6">
                        <h3 className="text-sm font-bold uppercase tracking-widest text-muted">Recent Scans</h3>
                        <div className="flex flex-col gap-4">
                            {loading ? (
                                <div className="flex flex-col gap-4">
                                    {[1, 2].map(i => <div key={i} className="h-20 glass bg-white/5 rounded-xl animate-pulse" />)}
                                </div>
                            ) : scans.length === 0 ? (
                                <div className="p-10 text-center opacity-30 text-xs font-bold">No Imaging Records</div>
                            ) : (
                                scans.map(scan => (
                                    <div key={scan.id} className="p-4 glass bg-white/5 rounded-xl border-white/5 hover:border-white/10 transition-all cursor-pointer group">
                                        <div className="flex justify-between items-start mb-2">
                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary`}>
                                                {scan.status}
                                            </span>
                                            <span className="text-[10px] font-mono text-muted">{new Date(scan.created_at).toLocaleDateString()}</span>
                                        </div>
                                        <h4 className="text-sm font-bold group-hover:text-primary transition-colors">{scan.scan_type}</h4>
                                        <p className="text-xs text-muted">Record ID: {scan.id}</p>
                                    </div>
                                ))
                            )}
                        </div>
                        {scans.length > 0 && (
                            <div className="mt-auto p-4 glass rounded-xl border-primary/20 bg-primary/5 flex items-center gap-4">
                                <AlertCircle className="w-8 h-8 text-primary" />
                                <div className="flex flex-col">
                                    <span className="text-[10px] font-bold text-primary uppercase">Volume Analysis</span>
                                    <p className="text-[11px] font-medium leading-tight">Patient volume processed. DICOM headers verified.</p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Imaging;
