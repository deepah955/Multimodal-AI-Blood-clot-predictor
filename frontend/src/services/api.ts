import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';
const WS_URL = (import.meta.env.VITE_WS_URL || 'ws://localhost:8000/api/v1').replace('http', 'ws');

const api = axios.create({
    baseURL: API_URL,
    headers: { 'Content-Type': 'application/json' },
});

// ─── Interceptors ────────────────────────────────────────────────────────────
api.interceptors.response.use(
    (response) => response,
    (error) => {
        const msg = error?.response?.data?.detail || error.message || 'API Error';
        return Promise.reject(new Error(msg));
    }
);

// ─── Ingestion Service ────────────────────────────────────────────────────────
export const ingestionService = {
    uploadImaging: async (files: File[], patientId: string, scanType: string) => {
        const formData = new FormData();
        files.forEach(file => formData.append('files', file));
        formData.append('patient_id', patientId);
        formData.append('scan_type', scanType);
        const response = await api.post('/ingestion/upload-medical-imaging', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        return response.data;
    },

    uploadWearable: async (file: File, patientId: string) => {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('patient_id', patientId);
        const response = await api.post('/ingestion/upload-wearable-data', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        return response.data;
    },

    uploadEHR: async (files: File[], patientId: string) => {
        const formData = new FormData();
        files.forEach(f => formData.append('files', f));
        formData.append('patient_id', patientId);
        const response = await api.post('/ingestion/upload-ehr', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        return response.data;
    }
};

// ─── Patient Service ──────────────────────────────────────────────────────────
export const patientService = {
    getPatients: async () => {
        const response = await api.get('/patients/');
        return response.data;
    },
    getPatient: async (id: string) => {
        const response = await api.get(`/patients/${id}`);
        return response.data;
    },
    createPatient: async (patientData: any) => {
        const response = await api.post('/patients/', patientData);
        return response.data;
    },
    registerPatient: async (patientData: any) => {
        const response = await api.post('/patients/', patientData);
        return response.data;
    }
};

// ─── Prediction Service ───────────────────────────────────────────────────────
export const predictionService = {
    runInference: async (patientId: string) => {
        const response = await api.post(`/prediction/run-inference/${patientId}`);
        return response.data;
    },
    getSummary: async (patientId: string) => {
        const response = await api.get(`/prediction/summary/${patientId}`);
        return response.data;
    },
    generateReport: async (patientId: string) => {
        const response = await api.get(`/prediction/get-report/${patientId}`, {
            responseType: 'blob'
        });
        const url = window.URL.createObjectURL(new Blob([response.data]));
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `hemapulse_report_${patientId}.pdf`);
        document.body.appendChild(link);
        link.click();
        link.remove();
    }
};

// ─── Clinical Service ─────────────────────────────────────────────────────────
export const clinicalService = {
    getAlerts: async (patientId: string) => {
        const response = await api.get(`/clinical/alerts/${patientId}`);
        return response.data;
    },
    getSignals: async (patientId: string) => {
        const response = await api.get(`/clinical/signals/${patientId}`);
        return response.data;
    },
    getImaging: async (patientId: string) => {
        const response = await api.get(`/clinical/imaging/${patientId}`);
        return response.data;
    },
    resolveAlert: async (patientId: string, alertId: string) => {
        const response = await api.post(`/clinical/resolve-alert/${patientId}/${alertId}`);
        return response.data;
    }
};

// ─── MLOps Service ────────────────────────────────────────────────────────────
export const mlopsService = {
    getDatasets: async () => {
        const response = await api.get('/mlops/datasets');
        return response.data;
    },
    uploadDataset: async (file: File, name: string, datasetType: string) => {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('name', name);
        formData.append('dataset_type', datasetType);
        const response = await api.post('/mlops/upload-dataset', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        return response.data;
    },
    triggerTraining: async () => {
        const response = await api.post('/mlops/trigger-training');
        return response.data;
    }
};

// ─── Real-Time Telemetry WebSocket ────────────────────────────────────────────
export class TelemetrySocket {
    private ws: WebSocket | null = null;
    private patientId: string;
    private onMessage: (data: any) => void;
    private onStatusChange: (connected: boolean) => void;
    private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(
        patientId: string,
        onMessage: (data: any) => void,
        onStatusChange: (connected: boolean) => void
    ) {
        this.patientId = patientId;
        this.onMessage = onMessage;
        this.onStatusChange = onStatusChange;
    }

    connect(): void {
        if (this.ws?.readyState === WebSocket.OPEN) return;
        try {
            this.ws = new WebSocket(`${WS_URL}/telemetry/stream/${this.patientId}`);
            this.ws.onopen = () => {
                this.onStatusChange(true);
                console.log(`[Telemetry] Connected for ${this.patientId}`);
            };
            this.ws.onmessage = (evt) => {
                try {
                    this.onMessage(JSON.parse(evt.data));
                } catch { /* ignore parse errors */ }
            };
            this.ws.onclose = () => {
                this.onStatusChange(false);
                this.scheduleReconnect();
            };
            this.ws.onerror = () => {
                this.ws?.close();
            };
        } catch (err) {
            console.warn('[Telemetry] Connection failed:', err);
            this.scheduleReconnect();
        }
    }

    send(metrics: object): void {
        if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(metrics));
        }
    }

    disconnect(): void {
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        this.ws?.close();
        this.ws = null;
    }

    private scheduleReconnect(): void {
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this.connect(), 3000);
    }
}

export default api;
