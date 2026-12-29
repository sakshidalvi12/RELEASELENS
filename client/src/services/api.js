import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' }
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error.response?.data?.error?.message ||
      (error.code === 'ERR_NETWORK'
        ? 'Cannot reach the API. Check that the server is running on port 5000.'
        : 'Something went wrong.');
    return Promise.reject(new Error(message));
  }
);

export default api;
