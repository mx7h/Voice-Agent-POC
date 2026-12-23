import axios from "axios";

export const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string) || "http://localhost:5000/api/v1";

// Demo-grade only: anything in VITE_* is inlined into the browser bundle, so this key is
// visible to every visitor. Fine for a local demo, not a real secret.
const ADMIN_API_KEY = import.meta.env.VITE_ADMIN_API_KEY as string | undefined;

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: false,
  headers: ADMIN_API_KEY ? { "x-admin-key": ADMIN_API_KEY } : undefined,
});

api.interceptors.response.use(
  (response) => {
    // Every backend response is `{ success, message?, data }`; callers only ever want `data`.
    response.data = response.data?.data;
    return response;
  },
  (err) => {
    // Standardize error shape
    const message = err?.response?.data?.message || err?.message || "Network error";
    return Promise.reject(new Error(message));
  },
);
