import React, { useEffect, useState } from 'react';
import { User, ChevronDown, UserPlus, X } from 'lucide-react';
import { patientService } from '../services/api';

interface PatientSelectorProps {
    onSelect: (patientId: string) => void;
}

const PatientSelector: React.FC<PatientSelectorProps> = ({ onSelect }) => {
    const [patients, setPatients] = useState<any[]>([]);
    const [selected, setSelected] = useState<any>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [showModal, setShowModal] = useState(false);

    // Registration form state
    const [formData, setFormData] = useState({
        patient_id: '',
        name: '',
        age: 45,
        bmi: 24,
        smoking_status: 'never',
        recent_surgery: 'no',
        previous_clot: 'no'
    });

    const fetchPatients = async (forceSelect?: string) => {
        try {
            const data = await patientService.getPatients();
            setPatients(data);
            if (data.length > 0) {
                const toSelect = forceSelect ? data.find((p: any) => p.patient_id === forceSelect) : data[0];
                const final = toSelect || data[0];
                setSelected(final);
                onSelect(final.patient_id);
            } else {
                setSelected(null);
                onSelect("");
            }
        } catch (err) {
            console.error("API error fetching patients", err);
            setPatients([]);
            setSelected(null);
            onSelect("");
        }
    };

    useEffect(() => {
        fetchPatients();
    }, []);

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await patientService.registerPatient(formData);
            setShowModal(false);
            await fetchPatients(formData.patient_id);
        } catch (err) {
            alert("Error registering patient. ID might already exist.");
        }
    };

    return (
        <div className="relative">
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="glass px-4 py-2 rounded-xl flex items-center gap-3 border border-white/10 hover:border-primary/40 transition-all"
            >
                <div className="p-1.5 bg-primary/20 rounded-lg">
                    <User className="w-4 h-4 text-primary" />
                </div>
                <div className="flex flex-col items-start">
                    <span className="text-[10px] font-bold text-muted uppercase tracking-tighter">Current Patient</span>
                    <span className="text-sm font-bold">{selected?.name || '---'}</span>
                </div>
                <ChevronDown className={`w-4 h-4 text-muted transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>

            {isOpen && (
                <div className="absolute top-full mt-2 left-0 w-64 glass-card p-2 z-50 border border-white/10 animate-in fade-in zoom-in duration-200">
                    <div className="flex flex-col gap-1 max-h-[300px] overflow-y-auto custom-scrollbar">
                        {patients.length > 0 ? patients.map(p => (
                            <button
                                key={p.patient_id}
                                onClick={() => {
                                    setSelected(p);
                                    onSelect(p.patient_id);
                                    setIsOpen(false);
                                }}
                                className={`flex items-center gap-3 p-3 rounded-lg hover:bg-white/5 transition-all ${selected?.patient_id === p.patient_id ? 'bg-primary/10 border border-primary/20' : ''}`}
                            >
                                <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center font-bold text-xs uppercase">
                                    {p.name.charAt(0)}
                                </div>
                                <div className="flex flex-col items-start overflow-hidden">
                                    <span className="text-sm font-bold truncate w-full">{p.name}</span>
                                    <span className="text-[10px] text-muted font-mono">{p.patient_id}</span>
                                </div>
                            </button>
                        )) : (
                            <span className="text-xs text-muted italic p-4 text-center">No patients found.</span>
                        )}
                        <div className="h-px bg-white/5 my-1" />
                        <button
                            onClick={() => { setShowModal(true); setIsOpen(false); }}
                            className="flex items-center gap-3 p-3 rounded-lg hover:bg-white/5 text-primary transition-all"
                        >
                            <UserPlus className="w-4 h-4" />
                            <span className="text-sm font-bold">Register New</span>
                        </button>
                    </div>
                </div>
            )}

            {showModal && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-100 flex items-center justify-center p-4">
                    <div className="glass-card w-full max-w-lg p-8 animate-in zoom-in duration-300 relative border border-white/10">
                        <button onClick={() => setShowModal(false)} className="absolute top-6 right-6 text-muted hover:text-white">
                            <X className="w-6 h-6" />
                        </button>
                        <h2 className="text-2xl font-bold mb-6">Patient Registration</h2>
                        <form onSubmit={handleRegister} className="grid grid-cols-2 gap-4">
                            <div className="col-span-1 flex flex-col gap-2">
                                <label className="text-xs font-bold text-muted uppercase">Patient ID</label>
                                <input
                                    required
                                    className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:border-primary/50"
                                    placeholder="ID_001"
                                    value={formData.patient_id}
                                    onChange={e => setFormData({ ...formData, patient_id: e.target.value })}
                                />
                            </div>
                            <div className="col-span-1 flex flex-col gap-2">
                                <label className="text-xs font-bold text-muted uppercase">Full Name</label>
                                <input
                                    required
                                    className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:border-primary/50"
                                    placeholder="Full Name"
                                    value={formData.name}
                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                />
                            </div>
                            <div className="col-span-1 flex flex-col gap-2">
                                <label className="text-xs font-bold text-muted uppercase">Age</label>
                                <input
                                    type="number"
                                    className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:border-primary/50"
                                    value={formData.age}
                                    onChange={e => setFormData({ ...formData, age: parseInt(e.target.value) })}
                                />
                            </div>
                            <div className="col-span-1 flex flex-col gap-2">
                                <label className="text-xs font-bold text-muted uppercase">BMI</label>
                                <input
                                    type="number"
                                    className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:border-primary/50"
                                    value={formData.bmi}
                                    onChange={e => setFormData({ ...formData, bmi: parseInt(e.target.value) })}
                                />
                            </div>
                            <div className="col-span-1 flex flex-col gap-2">
                                <label className="text-xs font-bold text-muted uppercase">Smoking Status</label>
                                <select
                                    className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 focus:outline-none"
                                    value={formData.smoking_status}
                                    onChange={e => setFormData({ ...formData, smoking_status: e.target.value })}
                                >
                                    <option value="never" className="bg-surface">Never</option>
                                    <option value="former" className="bg-surface">Former</option>
                                    <option value="current" className="bg-surface">Current</option>
                                </select>
                            </div>
                            <div className="col-span-1 flex flex-col gap-2">
                                <label className="text-xs font-bold text-muted uppercase">Recent Surgery</label>
                                <select
                                    className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 focus:outline-none"
                                    value={formData.recent_surgery}
                                    onChange={e => setFormData({ ...formData, recent_surgery: e.target.value })}
                                >
                                    <option value="no" className="bg-surface">No</option>
                                    <option value="yes" className="bg-surface">Yes (within 30 days)</option>
                                </select>
                            </div>
                            <div className="col-span-2 mt-4 flex justify-end">
                                <button type="submit" className="btn btn-primary px-10 py-3 bg-primary hover:bg-primary-dark shadow-lg shadow-primary/20">
                                    Complete Registration
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PatientSelector;
