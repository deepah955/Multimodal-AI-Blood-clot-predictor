import React from 'react';
import { Search, Bell, User, Info } from 'lucide-react';

const Navbar: React.FC = () => {
    return (
        <header className="h-16 glass border-b flex items-center justify-between px-8 fixed top-0 right-0 left-64 z-10">
            <div className="flex-1 max-w-xl">
                <div className="relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                    <input
                        type="text"
                        placeholder="Search patient, clot ID, or risk data..."
                        className="w-full bg-white/5 border border-white/10 rounded-full pl-12 pr-4 py-2 text-sm focus:outline-none focus:border-primary/50 transition-all"
                    />
                </div>
            </div>

            <div className="flex items-center gap-6">
                <div className="flex items-center gap-4 border-r border-white/10 pr-6">
                    <button className="p-2 glass rounded-xl hover:bg-white/10 transition-colors relative">
                        <Bell className="w-5 h-5 text-muted hover:text-white transition-colors" />
                        <span className="absolute top-2 right-2 w-2 h-2 bg-primary rounded-full border-2 border-surface" />
                    </button>
                    <button className="p-2 glass rounded-xl hover:bg-white/10 transition-colors">
                        <Info className="w-5 h-5 text-muted hover:text-white transition-colors" />
                    </button>
                </div>

                <div className="flex items-center gap-3">
                    <div className="flex flex-col items-end">
                        <span className="text-sm font-semibold">Dr. Sarah Miller</span>
                        <span className="text-xs text-muted">Lead Vascular Specialist</span>
                    </div>
                    <div className="w-10 h-10 bg-primary/20 flex items-center justify-center rounded-xl p-0.5 border border-primary/30">
                        <div className="w-full h-full bg-gradient-to-br from-primary to-primary-dark rounded-[10px] flex items-center justify-center overflow-hidden">
                            <User className="text-white w-6 h-6" />
                        </div>
                    </div>
                </div>
            </div>
        </header>
    );
};

export default Navbar;
