import { api } from './client.js';

export const smsApi = {
  async sendInboundSimulated({ fromNumber, rawBody }) {
    const { data } = await api.post('/api/sms-gateway/inbound', {
      fromNumber,
      rawBody,
    });
    return data;
  },

  async listLogs() {
    const { data } = await api.get('/api/sms-gateway/logs');
    return data;
  },
};
