import React from 'react';
import {
    LayoutDashboard,
    Upload,
    Activity,
    Stethoscope,
    AlertTriangle,
    Settings,
    HelpCircle,
    Database,
    Binary
} from 'lucide-react';

interface SidebarProps {
    currentPage: string;
    onPageChange: (page: string) => void;
}

const Sidebar: React.FC<SidebarProps> = ({ currentPage, onPageChange }) => {
    const menuItems = [
        { id: 'dashboard', icon: LayoutDashboard, label: 'Risk Dashboard' },
        { id: 'upload', icon: Upload, label: 'Data Ingestion' },
        { id: 'analysis', icon: Activity, label: 'Time-Series Data' },
        { id: 'imaging', icon: Stethoscope, label: 'Medical Imaging' },
        { id: 'simulation', icon: Database, label: 'Flow Simulation' },
        { id: 'mlops', icon: Binary, label: 'Research Hub' },
        { id: 'alerts', icon: AlertTriangle, label: 'Clinical Alerts' },
    ];

    const secondaryItems = [
        { id: 'settings', icon: Settings, label: 'Settings' },
        { id: 'help', icon: HelpCircle, label: 'Support' },
    ];

    return (
        <aside className="w-64 h-screen glass border-r flex flex-col p-4 fixed left-0 top-0 z-20">
            <div className="flex items-center gap-3 px-4 mb-10 mt-2">
                <div className="w-10 h-10 bg-primary flex items-center justify-center rounded-xl shadow-lg shadow-primary/20">
                    <Activity className="text-white w-6 h-6" />
                </div>
                <div className="flex flex-col">
                    <h1 className="text-lg font-bold tracking-tight">HemaPulse</h1>
                    <span className="text-xs text-muted">Clot Risk AI</span>
                </div>
            </div>

            <nav className="flex-1 flex flex-col gap-2">
                {menuItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = currentPage === item.id;
                    return (
                        <button
                            key={item.id}
                            onClick={() => onPageChange(item.id)}
                            className={isActive ? "sidebar-link-active" : "sidebar-link"}
                        >
                            <Icon className="w-5 h-5" />
                            <span>{item.label}</span>
                        </button>
                    );
                })}
            </nav>

            <div className="flex flex-col gap-2 mt-auto pt-6 border-t border-white/5">
                {secondaryItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = currentPage === item.id;
                    return (
                        <button
                            key={item.id}
                            onClick={() => onPageChange(item.id)}
                            className={isActive ? "sidebar-link-active" : "sidebar-link"}
                        >
                            <Icon className="w-5 h-5" />
                            <span>{item.label}</span>
                        </button>
                    );
                })}
                <div className="mt-4 p-4 glass-card bg-primary/5 border-primary/20 rounded-xl">
                    <span className="text-xs font-semibold text-primary uppercase block mb-1">Status</span>
                    <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                        <span className="text-sm font-medium">System Online</span>
                    </div>
                </div>
            </div>
        </aside>
    );
};

export default Sidebar;
