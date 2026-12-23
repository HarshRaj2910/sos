import { api } from './client.js';

function guestHeader(guestToken) {
  return guestToken ? { 'x-guest-token': guestToken } : {};
}

export const sosApi = {
  async createSOS(payload) {
    const { data } = await api.post('/api/sos', payload);
    return data;
  },

  async getAlert(alertId, guestToken = null) {
    const { data } = await api.get(`/api/sos/${alertId}`, {
      headers: guestHeader(guestToken),
    });
    return data;
  },

  async getMyAlerts() {
    const { data } = await api.get('/api/sos/mine');
    return data;
  },

  async updateDetails(alertId, payload, guestToken = null) {
    const { data } = await api.patch(`/api/sos/${alertId}/details`, payload, {
      headers: guestHeader(guestToken),
    });
    return data;
  },

  async uploadVoiceNote(alertId, audioBlob, guestToken = null) {
    const formData = new FormData();
    const baseMime = (audioBlob?.type || 'audio/webm').split(';')[0].trim().toLowerCase();
    const extMap = {
      'audio/webm': 'webm',
      'video/webm': 'webm',
      'audio/ogg': 'ogg',
      'audio/mp4': 'm4a',
      'audio/x-m4a': 'm4a',
      'audio/aac': 'aac',
      'audio/mpeg': 'mp3',
      'audio/mp3': 'mp3',
      'audio/wav': 'wav',
      'audio/x-wav': 'wav',
    };
    const ext = extMap[baseMime] || 'webm';
    formData.append('voiceNote', audioBlob, `voice-note.${ext}`);

    const { data } = await api.post(`/api/sos/${alertId}/voice-note`, formData, {
      headers: {
        ...guestHeader(guestToken),
        // Let the browser set multipart/form-data WITH the exact boundary!
        'Content-Type': undefined,
      },
      timeout: 30000,
    });
    return data;
  },

  async fetchVoiceNoteBlob(alertId, guestToken = null) {
    const { data } = await api.get(`/api/sos/${alertId}/voice-note`, {
      headers: guestHeader(guestToken),
      responseType: 'blob',
    });
    return data;
  },

  async getMyDispatchQueue() {
    const { data } = await api.get('/api/dispatches/my-queue');
    return data;
  },

  async acceptDispatch(dispatchId) {
    const { data } = await api.post(`/api/dispatches/${dispatchId}/accept`);
    return data;
  },

  async declineDispatch(dispatchId) {
    const { data } = await api.post(`/api/dispatches/${dispatchId}/decline`);
    return data;
  },

  async updateDispatchStatus(dispatchId, status) {
    const { data } = await api.patch(`/api/dispatches/${dispatchId}/status`, {
      status,
    });
    return data;
  },

  async updateBloodStock(stock) {
    const { data } = await api.patch('/api/blood/stock', { stock });
    return data;
  },

  async getNearbyBloodBanks(params = {}) {
    const { data } = await api.get('/api/blood/nearby', { params });
    return data;
  },
};
