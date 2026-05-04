import { Routes, Route } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ToastProvider } from '@/components/Toast';
import Layout from '@/components/Layout';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import Dashboard from '@/pages/Dashboard';
import Inventory from '@/pages/Inventory';
import Donors from '@/pages/Donors';
import Requests from '@/pages/Requests';
import BloodBanks from '@/pages/BloodBanks';
import Hospitals from '@/pages/Hospitals';
import Camps from '@/pages/Camps';
import Analytics from '@/pages/Analytics';
import Notifications from '@/pages/Notifications';

function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/inventory" element={<Inventory />} />
            <Route path="/donors" element={<Donors />} />
            <Route path="/requests" element={<Requests />} />
            <Route path="/bloodbanks" element={<BloodBanks />} />
            <Route path="/hospitals" element={<Hospitals />} />
            <Route path="/camps" element={<Camps />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/notifications" element={<Notifications />} />
          </Route>
        </Routes>
      </ToastProvider>
    </AuthProvider>
  );
}

export default App;
