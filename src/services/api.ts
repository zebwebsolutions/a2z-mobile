import axios from 'axios';


export const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL || 'https://a2zkwt.com/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});
