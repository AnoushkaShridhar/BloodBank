import axios from 'axios';

// In dev: Vite proxy forwards /api → http://localhost:5000/api
// In prod: set VITE_API_URL to your deployed backend URL
const API_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth
export const login = (email: string, password: string) =>
  api.post('/auth/login', { email, password });

export const register = (data: {
  email: string;
  password: string;
  phone: string;
  role: string;
  full_name: string;
  city?: string;
  state?: string;
}) => api.post('/auth/register', data);

// Dashboard
export const getDashboardStats = () => api.get('/dashboard/stats');

// Inventory
export const getInventory = (params?: { blood_bank_id?: string; blood_type?: string; status?: string }) =>
  api.get('/inventory', { params });

export const getInventorySummary = () => api.get('/inventory/summary');

export const getCriticalStock = () => api.get('/inventory/critical');

export const getExpiringSoon = () => api.get('/inventory/expiring');

// Donors
export const getDonors = (params?: { blood_type?: string; availability_status?: string; city?: string }) =>
  api.get('/donors', { params });

export const getDonorLeaderboard = () => api.get('/donors/leaderboard');

export const getDonorById = (id: string) => api.get(`/donors/${id}`);

export const checkDonorEligibility = (id: string) =>
  api.get(`/donors/${id}/eligibility`);

// Requests
export const getActiveRequests = () => api.get('/requests');

export const getAllRequests = (params?: { urgency_level?: string; status?: string; blood_type?: string }) =>
  api.get('/requests/all', { params });

export const createRequest = (data: {
  hospital_id: number;
  blood_type: string;
  component?: string;
  quantity_ml: number;
  urgency_level: string;
  requester_type?: string;
  patient_name?: string;
  reason?: string;
  required_by?: string;
  requested_by?: number;
}) => api.post('/requests', data);

export const verifyRequest = (id: string, staff_id: number) =>
  api.patch(`/requests/${id}/verify`, { staff_id });

export const fulfillRequest = (id: string, blood_bank_id: number, staff_id?: number) =>
  api.post(`/requests/${id}/fulfill`, { blood_bank_id, staff_id });

// Blood Banks
export const getBloodBanks = () => api.get('/bloodbanks');

export const getBloodBankStock = (id: string) =>
  api.get(`/bloodbanks/${id}/stock`);

// Hospitals
export const getHospitals = () => api.get('/hospitals');

// Donations
export const recordDonation = (data: {
  donor_id: number;
  blood_bank_id: number;
  staff_id?: number;
  camp_id?: number;
  quantity_ml?: number;
  hemoglobin?: number;
  bp_sys?: number;
  bp_dia?: number;
  weight?: number;
}) => api.post('/donations', data);

export const getDonationTrends = () => api.get('/donations/trends');

// Camps
export const getCamps = () => api.get('/camps');

export const registerForCamp = (campId: string, donor_id: number) =>
  api.post(`/camps/${campId}/register`, { donor_id });

// Notifications
export const getNotifications = (userId: string) =>
  api.get(`/notifications/${userId}`);

export const markNotificationRead = (id: string) =>
  api.patch(`/notifications/${id}/read`);

// Analytics
export const getWastageAnalytics = () => api.get('/analytics/wastage');

export const getDemandAnalytics = () => api.get('/analytics/demand');

export default api;
