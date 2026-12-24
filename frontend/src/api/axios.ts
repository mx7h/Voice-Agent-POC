import axios from "axios";
import { ApiError, LOGIN_ENDED } from "@/lib/errors";

export const ME_PATH = "/auth/me";

export const api = axios.create({
  // The website's own address, which passes the API on: `vite.config.ts` does that in development
  // and a rewrite rule on the live site. Browsers do not keep a login cookie of another site.
  baseURL: (import.meta.env.VITE_API_URL as string) || "/api/v1",
  timeout: 15000,
  withCredentials: true,
});

// The store knows whether anybody is signed in, and imports this file: so it hands in the check.
let hasLoginEnded = async () => false;

export const setLoginCheck = (check: () => Promise<boolean>) => {
  hasLoginEnded = check;
};

api.interceptors.response.use(
  (response) => {
    // Every backend response is `{ success, message?, data }`; callers only ever want `data`.
    response.data = response.data?.data;
    return response;
  },
  async (err) => {
    const { status, data } = err?.response ?? {};

    // To somebody whose login has ended, what belongs to their account does not exist: 404. The
    // check itself asks for `ME_PATH`, and must not wait for itself.
    const isRefused = (status === 401 || status === 404) && err.config?.url !== ME_PATH;
    if (isRefused && (await hasLoginEnded())) throw new ApiError(LOGIN_ENDED, { status: 401 });

    // Standardize error shape
    const message = data?.message || err?.message || "Network error";
    throw new ApiError(message, { status, code: data?.code, details: data?.details });
  },
);
