import { api } from './client.js';

export const authApi = {
  async register(payload) {
    const { data } = await api.post('/api/auth/register', payload);
    return data;
  },

  async login(payload) {
    const { data } = await api.post('/api/auth/login', payload);
    return data;
  },

  async adminLogin(payload) {
    const { data } = await api.post('/api/auth/admin/login', payload);
    return data;
  },

  async forgotPassword(email) {
    const { data } = await api.post('/api/auth/forgot-password', { email });
    return data;
  },

  async resetPassword(payload) {
    const { data } = await api.post('/api/auth/reset-password', payload);
    return data;
  },

  async sendOtp(channel) {
    const { data } = await api.post('/api/auth/otp/send', { channel });
    return data;
  },

  async verifyOtp(channel, code) {
    const { data } = await api.post('/api/auth/otp/verify', { channel, code });
    return data;
  },

  async getMe() {
    const { data } = await api.get('/api/auth/me');
    return data;
  },

  async updateProfile(payload) {
    const { data } = await api.patch('/api/auth/me', payload);
    return data;
  },

  async changePassword(payload) {
    const { data } = await api.patch('/api/auth/change-password', payload);
    return data;
  },

  async deleteAccount(password) {
    const { data } = await api.delete('/api/auth/me', { data: { password } });
    return data;
  },

  async updateAvailability(isAvailable) {
    const { data } = await api.patch('/api/auth/availability', { isAvailable });
    return data;
  },

  async updateLocation(lat, lng) {
    const { data } = await api.patch('/api/auth/location', { lat, lng });
    return data;
  },
};

export const adminApi = {
  async getOverview() {
    const { data } = await api.get('/api/admin/overview');
    return data;
  },

  async listResponders(params = {}) {
    const { data } = await api.get('/api/admin/responders', { params });
    return data;
  },

  async verifyResponder(id, payload) {
    const { data } = await api.patch(`/api/admin/responders/${id}/verify`, payload);
    return data;
  },
};
