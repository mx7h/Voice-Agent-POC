import {
  createAsyncThunk,
  createSlice,
  isRejected,
  type PayloadAction,
  type UnknownAction,
} from "@reduxjs/toolkit";
import { sessionApi } from "@/api/session.api";
import { isSessionNotFound } from "@/lib/errors";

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
  const existing = (getState() as { session: SessionState }).session.sessionId;
  if (existing) return existing;
  const { sessionId } = await sessionApi.create();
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

export default slice.reducer;
