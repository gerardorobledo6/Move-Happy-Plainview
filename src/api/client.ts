
import axios from 'axios';

const isLocal =
  window.location.hostname === 'localhost' ||
  window.location.hostname === '127.0.0.1';

const client = axios.create({
  baseURL: isLocal
    ? 'http://localhost:3001/api'
    : 'https://leankit-api.onrender.com/api',
});

client.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

export default client;
