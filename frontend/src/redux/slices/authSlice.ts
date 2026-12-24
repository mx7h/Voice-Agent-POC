import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { authApi } from "@/api/auth.api";
import type { User } from "@/types";

export interface AuthState {
  // Until the backend has said who this is, `user` being null does not mean "guest".
  isReady: boolean;
  user: User | null;
  googleClientId: string | null;
  signIn: { isOpen: boolean; reason: string | null };
}

const initialState: AuthState = {
  isReady: false,
  user: null,
  googleClientId: null,
  signIn: { isOpen: false, reason: null },
};

export const fetchMe = createAsyncThunk("auth/me", () => authApi.me());

const slice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    // The payload tells the visitor why, e.g. because voice calls need an account.
    openSignIn(state, action: PayloadAction<string | undefined>) {
      state.signIn = { isOpen: true, reason: action.payload ?? null };
    },
    closeSignIn(state) {
      state.signIn.isOpen = false;
    },
    signedIn(state, action: PayloadAction<User>) {
      state.user = action.payload;
      state.signIn.isOpen = false;
    },
    // The backend remembers the details of an order for the next one, and so does the app.
    contactSaved(state, { payload }: PayloadAction<{ name: string; phone: string }>) {
      if (!state.user) return;
      state.user.name ||= payload.name;
      state.user.phone = payload.phone;
    },
    // Also empties the session, cart, orders and transcript.
    signedOut(state) {
      state.user = null;
    },
  },
  extraReducers: (b) => {
    b.addCase(fetchMe.fulfilled, (s, a) => {
      s.isReady = true;
      s.user = a.payload.user;
      s.googleClientId = a.payload.googleClientId;
    });
    b.addCase(fetchMe.rejected, (s) => {
      s.isReady = true;
    });
  },
});

export const { openSignIn, closeSignIn, signedIn, contactSaved, signedOut } = slice.actions;
export default slice.reducer;
