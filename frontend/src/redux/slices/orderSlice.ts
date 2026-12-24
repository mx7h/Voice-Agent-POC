import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { orderApi } from "@/api/order.api";
import { isNotFound } from "@/lib/errors";
import { orderStore } from "@/lib/storage";
import type { Order } from "@/types";
import { signedOut, type AuthState } from "./authSlice";

interface OrderState {
  current: Order | null;
  list: Order[];
  loading: boolean;
  error: string | null;
  // The answer to an earlier request can arrive last, even after signing out: it no longer counts.
  latestListRequest: string | null;
}

const initialState: OrderState = {
  current: null,
  list: [],
  loading: false,
  error: null,
  latestListRequest: null,
};

export const placeOrder = createAsyncThunk("order/place", async (sessionId: string) =>
  orderApi.place(sessionId),
);

const isSignedIn = (state: unknown) => (state as { auth: AuthState }).auth.user !== null;

// Every order of the account, and every order placed from this browser, newest first.
export const fetchOrders = createAsyncThunk("order/list", async (_: void, { getState }) => {
  const lists = await Promise.all([
    ...(isSignedIn(getState()) ? [orderApi.listMine()] : []),
    ...orderStore.recentSessionIds().map(orderApi.listBySession),
  ]);
  const byId = new Map(lists.flat().map((order) => [order._id, order]));
  return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
});

export const fetchOrder = createAsyncThunk("order/get", async (id: string, { getState }) => {
  const sessionId = orderStore.all()[id];
  const isGuest = !isSignedIn(getState());

  try {
    if (sessionId) return await orderApi.get(id, sessionId);
    if (!isGuest) return await orderApi.getMine(id);
  } catch (error) {
    // It may have been placed in this browser by somebody who was signed in.
    if (!isGuest || !isNotFound(error)) throw error;
  }
  throw new Error("Sign in to see this order, or open it in the browser it was placed from.");
});

const slice = createSlice({
  name: "order",
  initialState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(signedOut, () => initialState);
    b.addCase(placeOrder.pending, (s) => {
      s.loading = true;
      s.error = null;
    });
    b.addCase(placeOrder.fulfilled, (s, a) => {
      s.loading = false;
      s.current = a.payload;
      s.list.unshift(a.payload);
    });
    b.addCase(placeOrder.rejected, (s, a) => {
      s.loading = false;
      s.error = a.error.message ?? "Failed to place order";
    });
    b.addCase(fetchOrders.pending, (s, a) => {
      s.loading = true;
      s.error = null;
      s.latestListRequest = a.meta.requestId;
    });
    b.addCase(fetchOrders.fulfilled, (s, a) => {
      if (a.meta.requestId !== s.latestListRequest) return;
      s.loading = false;
      s.list = a.payload;
    });
    b.addCase(fetchOrders.rejected, (s, a) => {
      if (a.meta.requestId !== s.latestListRequest) return;
      s.loading = false;
      s.error = a.error.message ?? "Failed to load orders";
    });
    b.addCase(fetchOrder.pending, (s) => {
      s.loading = true;
      s.error = null;
      s.current = null;
    });
    b.addCase(fetchOrder.fulfilled, (s, a) => {
      s.loading = false;
      s.current = a.payload;
      const idx = s.list.findIndex((o) => o._id === a.payload._id);
      if (idx >= 0) s.list[idx] = a.payload;
      else s.list.unshift(a.payload);
    });
    b.addCase(fetchOrder.rejected, (s, a) => {
      s.loading = false;
      s.error = a.error.message ?? "Failed to load order";
    });
  },
});

export default slice.reducer;
