import { useState } from 'react';
import Sidebar from './components/Sidebar';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import DataUpload from './pages/DataUpload';
import Simulation from './pages/Simulation';
import Analysis from './pages/Analysis';
import Alerts from './pages/Alerts';
import Imaging from './pages/Imaging';
import MLOps from './pages/MLOps';

function App() {
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <Dashboard selectedPatientId={selectedPatientId || ""} onPatientChange={setSelectedPatientId} onPageChange={setCurrentPage} />;
      case 'upload':
        return <DataUpload selectedPatientId={selectedPatientId || ""} />;
      case 'simulation':
        return <Simulation selectedPatientId={selectedPatientId || ""} onPageChange={setCurrentPage} />;
      case 'analysis':
        return <Analysis selectedPatientId={selectedPatientId || ""} />;
      case 'alerts':
        return <Alerts selectedPatientId={selectedPatientId || ""} />;
      case 'imaging':
        return <Imaging selectedPatientId={selectedPatientId || ""} onPageChange={setCurrentPage} />;
      case 'mlops':
        return <MLOps />;
      default:
        return <Dashboard selectedPatientId={selectedPatientId || ""} onPatientChange={setSelectedPatientId} />;
    }
  };

  return (
    <div className="min-h-screen bg-background gradient-mesh font-['Outfit']">
      <Sidebar currentPage={currentPage} onPageChange={setCurrentPage} />
      <Navbar />
      <main className="pl-64 min-h-screen flex flex-col">
        {renderPage()}
      </main>
    </div>
  );
}

export default App;
