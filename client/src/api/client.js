import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '';

export const api = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Automatically attach JWT token when user is logged in
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('lifelink_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function extractErrorMessage(err, fallback = 'Something went wrong.') {
  if (err?.response?.data?.errors?.length) {
    return err.response.data.errors
      .map((e) => `${e.field}: ${e.message}`)
      .join(' | ');
  }
  return err?.response?.data?.message || err?.message || fallback;
}
