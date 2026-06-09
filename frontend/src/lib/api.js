import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API_URL = `${BACKEND_URL}/api`;

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('warops_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle auth errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('warops_token');
      localStorage.removeItem('warops_user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth APIs
export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  getMe: () => api.get('/auth/me'),
  updateProfile: (data) => api.put('/auth/profile', data),
};

// Team APIs
export const teamAPI = {
  create: (data) => api.post('/teams', data),
  list: () => api.get('/teams'),
  get: (id) => api.get(`/teams/${id}`),
  join: (id) => api.post(`/teams/${id}/join`),
  leave: (id) => api.post(`/teams/${id}/leave`),
  getMembers: (id) => api.get(`/teams/${id}/members`),
};

// Game APIs
export const gameAPI = {
  create: (data) => api.post('/games', data),
  list: (status) => api.get('/games', { params: { status } }),
  get: (id) => api.get(`/games/${id}`),
  join: (id, data) => api.post(`/games/${id}/join`, data),
  start: (id) => api.post(`/games/${id}/start`),
  pause: (id) => api.post(`/games/${id}/pause`),
  resume: (id) => api.post(`/games/${id}/resume`),
  end: (id) => api.post(`/games/${id}/end`),
  getState: (id) => api.get(`/games/${id}/state`),
  getAdminState: (id) => api.get(`/games/${id}/admin-state`),
  updateScore: (id, faction, points) => api.post(`/games/${id}/score`, null, { params: { faction, points } }),
  broadcast: (id, data) => api.post(`/games/${id}/broadcast`, data),
  spawnSupplyDrop: (id, data) => api.post(`/games/${id}/supply-drop`, data),
  eliminate: (id) => api.post(`/games/${id}/player/eliminate`),
  respawn: (id) => api.post(`/games/${id}/player/respawn`),
  calculateSectorScores: (id) => api.post(`/games/${id}/calculate-sector-scores`),
  // Admin player management
  getPlayers: (id) => api.get(`/games/${id}/players`),
  assignMedic: (id, data) => api.post(`/games/${id}/medic/assign`, data),
  updatePurchasablePerks: (id, data) => api.put(`/games/${id}/purchasable-perks`, data),
  delete: (id) => api.delete(`/games/${id}`),
  getAnalytics: (id) => api.get(`/analytics/games/${id}`),
};

// Medic APIs
export const medicAPI = {
  generateCode: (gameId) => api.post(`/games/${gameId}/medic/generate-code`),
  useCode: (gameId, code) => api.post(`/games/${gameId}/medic/use-code`, { code }),
  getActiveCodes: (gameId) => api.get(`/games/${gameId}/medic/active-codes`),
};

// POI & Zone APIs
export const mapAPI = {
  addPOI: (gameId, data) => api.post(`/games/${gameId}/pois`, data),
  removePOI: (gameId, poiId) => api.delete(`/games/${gameId}/pois/${poiId}`),
  addZone: (gameId, data) => api.post(`/games/${gameId}/zones`, data),
  updateZone: (gameId, zoneId, data) => api.put(`/games/${gameId}/zones/${zoneId}`, data),
  removeZone: (gameId, zoneId) => api.delete(`/games/${gameId}/zones/${zoneId}`),
  captureZone: (gameId, zoneId, data) => api.post(`/games/${gameId}/zones/${zoneId}/capture`, data),
};

// Mission APIs
export const missionAPI = {
  create: (gameId, data) => api.post(`/games/${gameId}/missions`, data),
  list: (gameId, faction) => api.get(`/games/${gameId}/missions`, { params: { faction } }),
  complete: (missionId) => api.post(`/missions/${missionId}/complete`),
};

// Perk APIs
export const perkAPI = {
  activate: (gameId, data) => api.post(`/games/${gameId}/perks/activate`, data),
  getStatus: (gameId) => api.get(`/games/${gameId}/perks/status`),
};

// Support APIs
export const supportAPI = {
  request: (gameId, data) => api.post(`/games/${gameId}/support`, data),
  list: (gameId, status) => api.get(`/games/${gameId}/support`, { params: { status } }),
  respond: (supportId, data) => api.post(`/support/${supportId}/respond`, data),
};

// Location API
export const locationAPI = {
  update: (gameId, data) => api.post(`/games/${gameId}/location`, data),
};

// Analytics APIs
export const analyticsAPI = {
  getGames: () => api.get('/analytics/games'),
  getPlayers: () => api.get('/analytics/players'),
  getPerks: () => api.get('/analytics/perks'),
  getGameAnalytics: (gameId) => api.get(`/analytics/games/${gameId}`),
};

// Payment APIs
export const paymentAPI = {
  getCatalog: () => api.get('/payments/catalog'),
  calculatePrice: (perkType, quantity) => api.post('/payments/calculate-price', null, { params: { perk_type: perkType, quantity } }),
  // Stripe payments
  stripePerkCheckout: (data) => api.post('/payments/stripe/perk/checkout', data),
  stripePackCheckout: (data) => api.post('/payments/stripe/pack/checkout', data),
  stripeStatus: (sessionId) => api.get(`/payments/stripe/status/${sessionId}`),
  // PayPal payments
  paypalPerkCreateOrder: (data) => api.post('/payments/paypal/perk/create-order', data),
  paypalPackCreateOrder: (data) => api.post('/payments/paypal/pack/create-order', data),
  paypalCaptureOrder: (orderId) => api.post(`/payments/paypal/capture/${orderId}`),
  paypalStatus: (orderId) => api.get(`/payments/paypal/status/${orderId}`),
  // Common
  getInventory: () => api.get('/payments/inventory'),
  usePerk: (gameId, perkType) => api.post(`/payments/use-perk/${gameId}`, null, { params: { perk_type: perkType } }),
};

export default api;
