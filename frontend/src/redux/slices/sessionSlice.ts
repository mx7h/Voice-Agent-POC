import {
  createAsyncThunk,
  createSlice,
  isRejected,
  type PayloadAction,
  type UnknownAction,
} from "@reduxjs/toolkit";
import { sessionApi } from "@/api/session.api";
import { isSessionNotFound } from "@/lib/errors";
import { sessionStore } from "@/lib/storage";
import type { Restaurant } from "@/types";
import type { AppDispatch } from "../store";
import { signedOut } from "./authSlice";
import { openRestaurant } from "./restaurantSlice";

interface SessionState {
  sessionId: string | null;
  status: "idle" | "creating" | "ready" | "error";
  error: string | null;
}

const initialState: SessionState = {
  sessionId: null,
  status: "idle",
  error: null,
};

// The one place a session is created: reuses the stored session id, else asks the backend for one.
export const ensureSession = createAsyncThunk("session/ensure", async (_: void, { getState }) => {
  const { session, restaurant } = getState() as {
    session: SessionState;
    restaurant: { current: Restaurant | null };
  };
  if (session.sessionId) return session.sessionId;
  if (!restaurant.current) throw new Error("Choose a restaurant first");

  const { sessionId } = await sessionApi.create(restaurant.current._id);
  sessionStore.set(restaurant.current._id, sessionId);
  return sessionId;
});

// Any request that fails with "Session not found" means the stored session has expired.
export const isSessionExpired = (action: UnknownAction) =>
  isRejected(action) && isSessionNotFound(action.error);

const slice = createSlice({
  name: "session",
  initialState,
  reducers: {
    setSessionError(state, action: PayloadAction<string>) {
      state.status = "error";
      state.error = action.payload;
    },

    clearSession: () => initialState,
  },
  extraReducers: (b) => {
    b.addCase(openRestaurant.pending, () => initialState);
    b.addCase(signedOut, () => initialState);
    b.addCase(openRestaurant.fulfilled, (s, a) => {
      s.sessionId = a.payload.sessionId;
      s.status = a.payload.sessionId ? "ready" : "idle";
    });
    b.addCase(ensureSession.pending, (s) => {
      if (s.sessionId) return;
      s.status = "creating";
      s.error = null;
    });
    b.addCase(ensureSession.fulfilled, (s, a) => {
      s.sessionId = a.payload;
      s.status = "ready";
      s.error = null;
    });
    b.addCase(ensureSession.rejected, (s, a) => {
      s.status = "error";
      s.error = a.error.message ?? "Failed to create session";
    });
    b.addMatcher(isSessionExpired, () => initialState);
  },
});

export const { setSessionError, clearSession } = slice.actions;

// Runs a request that needs a session. When the remembered session has expired, starts a new one
// and tries once more.
export const withSession =
  <T>(run: (sessionId: string) => Promise<T>) =>
  async (dispatch: AppDispatch): Promise<T> => {
    try {
      return await run(await dispatch(ensureSession()).unwrap());
    } catch (error) {
      if (!isSessionNotFound(error)) throw error;
      dispatch(clearSession());
      return run(await dispatch(ensureSession()).unwrap());
    }
  };

export default slice.reducer;
