import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { authApi } from "@/api/auth.api";
import { LOGIN_ENDED } from "@/lib/errors";
import type { User } from "@/types";
import type { AppDispatch, RootState } from "../store";

const RETRY_DELAY_MS = 3000;

export interface AuthState {
  // Until the backend has said who this is, `user` being null does not mean "guest".
  isReady: boolean;
  // It has not said so yet, and at least one request has failed.
  isUnreachable: boolean;
  user: User | null;
  googleClientId: string | null;
  signIn: { isOpen: boolean; reason: string | null };
}

const initialState: AuthState = {
  isReady: false,
  isUnreachable: false,
  user: null,
  googleClientId: null,
  signIn: { isOpen: false, reason: null },
};

// Asks until there is an answer: a server that is asleep takes a while to wake up, and taking a
// visitor for a guest in the meantime would hide their account.
export const fetchMe = createAsyncThunk("auth/me", async (_: void, { dispatch }) => {
  for (;;) {
    try {
      return await authApi.me();
    } catch {
      dispatch(serverUnreachable());
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
});

const slice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    serverUnreachable(state) {
      state.isUnreachable = true;
    },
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
    // Unlike after signing out, the session and the cart stay: they are there again after the next
    // sign-in.
    loginEnded(state) {
      state.user = null;
      state.signIn = { isOpen: true, reason: LOGIN_ENDED };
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
      s.isUnreachable = false;
      s.user = a.payload.user;
      s.googleClientId = a.payload.googleClientId;
    });
  },
});

export const { openSignIn, closeSignIn, signedIn, contactSaved, signedOut } = slice.actions;
const { serverUnreachable, loginEnded } = slice.actions;

// One page sends many requests at a time, and one answer will do for all of them.
let check: Promise<boolean> | null = null;

// For a refused request: whether the reason is that the login has ended, after 30 days or because
// the password was changed on another device. If so, the app stops showing the visitor as signed in.
export const checkLogin = () => async (dispatch: AppDispatch, getState: () => RootState) => {
  const isSignedIn = () => getState().auth.user !== null;

  const run = async () => {
    const { user } = await authApi.me();
    // The visitor may have signed out while this was on its way.
    if (user || !isSignedIn()) return false;
    dispatch(loginEnded());
    return true;
  };

  if (!isSignedIn()) return false;
  // Without an answer nobody is signed out.
  check ??= run()
    .catch(() => false)
    .finally(() => {
      check = null;
    });
  return check;
};

export default slice.reducer;
