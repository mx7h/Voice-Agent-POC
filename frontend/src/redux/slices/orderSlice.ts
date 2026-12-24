import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { orderApi } from "@/api/order.api";
import { orderStore } from "@/lib/storage";
import type { Order } from "@/types";

interface OrderState {
  current: Order | null;
  list: Order[];
  loading: boolean;
  error: string | null;
}

const initialState: OrderState = { current: null, list: [], loading: false, error: null };

export const placeOrder = createAsyncThunk("order/place", async (sessionId: string) =>
  orderApi.place(sessionId),
);

const MAX_SESSIONS = 20;

// Every order placed from this browser, at any restaurant, newest first.
export const fetchOrders = createAsyncThunk("order/list", async () => {
  const sessionIds = [...new Set(Object.values(orderStore.all()))].slice(-MAX_SESSIONS);
  const lists = await Promise.all(sessionIds.map(orderApi.listBySession));
  return lists.flat().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
});

export const fetchOrder = createAsyncThunk("order/get", async (id: string) => {
  const sessionId = orderStore.all()[id];
  if (!sessionId) throw new Error("Open this order in the browser it was placed from.");
  return orderApi.get(id, sessionId);
});

const slice = createSlice({
  name: "order",
  initialState,
  reducers: {},
  extraReducers: (b) => {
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
    b.addCase(fetchOrders.pending, (s) => {
      s.loading = true;
      s.error = null;
    });
    b.addCase(fetchOrders.fulfilled, (s, a) => {
      s.loading = false;
      s.list = a.payload;
    });
    b.addCase(fetchOrders.rejected, (s, a) => {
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
