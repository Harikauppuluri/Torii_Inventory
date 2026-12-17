import axios from 'axios';
import { clearSwrCache, normalizeBlockKey, runDeduped } from '../utils/swrCache';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('torii_admin_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    const method = (response?.config?.method || 'get').toLowerCase();
    if (method !== 'get' && method !== 'head') {
      clearSwrCache();
    }
    return response;
  },
  (error) => {
    const data = error?.response?.data;
    if (data && data.error && typeof data.error === 'object') {
      data.error = data.error.message || data.error.code || JSON.stringify(data.error);
    }
    return Promise.reject(error);
  }
);

let prefetched = false;

export const publicApi = {
  getDashboard: () =>
    runDeduped('public:dashboard', () => api.get('/public/dashboard').then((r) => r.data)),
  getBlocks: () =>
    runDeduped('public:blocks', () => api.get('/public/blocks').then((r) => r.data)),
  getBlockFloors: (blockId) =>
    runDeduped(`public:floors:${normalizeBlockKey(blockId)}`, () =>
      api.get(`/public/blocks/${blockId}/floors`).then((r) => r.data)
    ),
  getLocationInventory: (locationId) =>
    runDeduped(`public:location:${locationId}`, () =>
      api.get(`/public/locations/${locationId}/inventory`).then((r) => r.data)
    ),
  searchInventory: (params) => api.get('/public/inventory/search', { params }).then((r) => r.data),
  getItemBreakdown: (params) =>
    api.get('/public/inventory/breakdown', { params }).then((r) => r.data),
  getItemById: (id) => api.get(`/public/inventory/item/${id}`).then((r) => r.data),
  getAvailableStock: () =>
    runDeduped('public:available-stock', () => api.get('/public/available-stock').then((r) => r.data)),
  getStaffSummary: () =>
    runDeduped('public:staff-summary', () =>
      api.get('/public/staff-assets/summary').then((r) => r.data)
    ),
  prefetchCore: () => {
    if (prefetched) return;
    prefetched = true;
    const run = () => {
      publicApi.getBlockFloors('torii-block').catch(() => {});
      publicApi.getBlockFloors('examination-block').catch(() => {});
      publicApi.getAvailableStock().catch(() => {});
      publicApi.getStaffSummary().catch(() => {});
    };
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      window.requestIdleCallback(run, { timeout: 1500 });
    } else {
      setTimeout(run, 150);
    }
  },
};

export const adminApi = {
  login: (credentials) => api.post('/admin/login', credentials).then((r) => r.data),
  logout: () => api.post('/admin/logout').then((r) => r.data),
  me: () => api.get('/admin/me').then((r) => r.data),
  getDashboard: () => api.get('/admin/dashboard').then((r) => r.data),
  getInventory: (params) => api.get('/admin/inventory', { params }).then((r) => r.data),
  getInventoryById: (id) => api.get(`/admin/inventory/${id}`).then((r) => r.data),
  addInventory: (payload) => api.post('/admin/inventory', payload).then((r) => r.data),
  updateInventory: (id, payload) => api.put(`/admin/inventory/${id}`, payload).then((r) => r.data),
  adjustQuantity: (id, payload) =>
    api.patch(`/admin/inventory/${id}/quantity`, payload).then((r) => r.data),
  deleteOrArchive: (id, archive = false, reason = '') =>
    api
      .delete(`/admin/inventory/${id}`, { params: { archive: archive ? 'true' : 'false', reason } })
      .then((r) => r.data),
  transfer: (payload) => api.post('/admin/inventory/transfer', payload).then((r) => r.data),
  issueToStaff: (payload) => api.post('/admin/inventory/issue', payload).then((r) => r.data),
  returnStaffAsset: (payload) => api.post('/admin/inventory/return', payload).then((r) => r.data),
  recordDamage: (payload) => api.post('/admin/inventory/damage', payload).then((r) => r.data),
  getStaffAssets: (params) => api.get('/admin/staff-assets', { params }).then((r) => r.data),
  updateStaffAsset: (id, payload) =>
    api.put(`/admin/staff-assets/${id}`, payload).then((r) => r.data),
  deleteStaffAsset: (id) => api.delete(`/admin/staff-assets/${id}`).then((r) => r.data),
  getTransactions: (params) => api.get('/admin/transactions', { params }).then((r) => r.data),
  getLocations: () => api.get('/admin/locations').then((r) => r.data),
  createLocation: (payload) => api.post('/admin/locations', payload).then((r) => r.data),
  updateLocation: (id, payload) => api.put(`/admin/locations/${id}`, payload).then((r) => r.data),
  getReports: () => api.get('/admin/reports').then((r) => r.data),
  exportExcel: (params) =>
    api.get('/admin/reports/export', { params, responseType: 'blob' }).then((r) => r.data),
  getExcelSummary: () => api.get('/admin/excel/summary').then((r) => r.data),
  exportScopedExcel: (scope) =>
    api.get('/admin/excel/export', { params: { scope }, responseType: 'blob' }).then((r) => r.data),
  uploadImage: (payload) => api.post('/admin/upload-image', payload).then((r) => r.data),
  getAssetImages: () => api.get('/admin/images').then((r) => r.data),
  saveAssetImage: (payload) => api.put('/admin/images', payload).then((r) => r.data),
  getUsers: () => api.get('/admin/users').then((r) => r.data),
  createUser: (payload) => api.post('/admin/users', payload).then((r) => r.data),
  updateUser: (id, payload) => api.patch(`/admin/users/${id}`, payload).then((r) => r.data),
  deleteUser: (id) => api.delete(`/admin/users/${id}`).then((r) => r.data),
};

export default api;
