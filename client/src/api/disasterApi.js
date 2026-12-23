import { api } from './client.js';

export const shelterApi = {
  async list(params = {}) {
    const { data } = await api.get('/api/shelters', { params });
    return data;
  },

  async create(payload) {
    const { data } = await api.post('/api/shelters', payload);
    return data;
  },

  async update(id, payload) {
    const { data } = await api.patch(`/api/shelters/${id}`, payload);
    return data;
  },

  async remove(id) {
    const { data } = await api.delete(`/api/shelters/${id}`);
    return data;
  },
};

export const checkInApi = {
  async submit(payload) {
    const { data } = await api.post('/api/checkins', payload);
    return data;
  },

  async list() {
    const { data } = await api.get('/api/checkins');
    return data;
  },
};
