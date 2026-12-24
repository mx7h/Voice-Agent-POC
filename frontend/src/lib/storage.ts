// What a guest's browser remembers between visits. Storage can be blocked or full (private
// windows), in which case the app still works but forgets on reload.

interface GuestDetails {
  name: string;
  phone: string;
}

const read = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Not remembered; see above.
  }
};

const SESSIONS_KEY = "voice-ordering:sessions";
const ORDERS_KEY = "voice-ordering:orders";
const GUEST_KEY = "voice-ordering:guest";
const ADMIN_KEY = "voice-ordering:admin-key";

// One ordering session, and so one cart, per restaurant.
export const sessionStore = {
  get: (restaurantId: string): string | null =>
    read<Record<string, string>>(SESSIONS_KEY, {})[restaurantId] ?? null,
  set: (restaurantId: string, sessionId: string) =>
    write(SESSIONS_KEY, { ...read(SESSIONS_KEY, {}), [restaurantId]: sessionId }),
};

// Order id -> the session that placed it. The backend shows an order only to that session.
export const orderStore = {
  all: () => read<Record<string, string>>(ORDERS_KEY, {}),
  add: (orderId: string, sessionId: string) =>
    write(ORDERS_KEY, { ...read(ORDERS_KEY, {}), [orderId]: sessionId }),
  // Each one costs a request, so only the latest count.
  recentSessionIds: () => [...new Set(Object.values(orderStore.all()))].slice(-20),
};

export const guestStore = {
  get: () => read<GuestDetails>(GUEST_KEY, { name: "", phone: "" }),
  set: (details: GuestDetails) => write(GUEST_KEY, details),
};

// Kept for the tab only, and typed in by the operator: it must never be part of the bundle.
export const adminKeyStore = {
  get: () => {
    try {
      return sessionStorage.getItem(ADMIN_KEY) ?? "";
    } catch {
      return "";
    }
  },
  set: (key: string) => {
    try {
      sessionStorage.setItem(ADMIN_KEY, key);
    } catch {
      // Asked for again on the next load.
    }
  },
};

// For signing out: the next person at this browser must not find the carts, orders, name and phone
// number of the last one.
export const forgetVisitor = () => {
  try {
    [SESSIONS_KEY, ORDERS_KEY, GUEST_KEY].forEach((key) => localStorage.removeItem(key));
    sessionStorage.removeItem(ADMIN_KEY);
  } catch {
    // Storage is blocked, so nothing was remembered either.
  }
};
