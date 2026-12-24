import axios from "axios";
import { ApiError } from "@/lib/errors";

export const api = axios.create({
  // The website's own address, which passes the API on: `vite.config.ts` does that in development
  // and a rewrite rule on the live site. Browsers do not keep a login cookie of another site.
  baseURL: (import.meta.env.VITE_API_URL as string) || "/api/v1",
  timeout: 15000,
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => {
    // Every backend response is `{ success, message?, data }`; callers only ever want `data`.
    response.data = response.data?.data;
    return response;
  },
  (err) => {
    // Standardize error shape
    const { status, data } = err?.response ?? {};
    const message = data?.message || err?.message || "Network error";
    return Promise.reject(
      new ApiError(message, { status, code: data?.code, details: data?.details }),
    );
  },
);
