import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { restaurantApi } from "@/api/restaurant.api";
import type { Restaurant } from "@/types";

interface RestaurantState {
  current: Restaurant | null;
  loading: boolean;
  error: string | null;
}

const initialState: RestaurantState = { current: null, loading: false, error: null };

export const fetchRestaurant = createAsyncThunk("restaurant/get", async () => restaurantApi.get());

const slice = createSlice({
  name: "restaurant",
  initialState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(fetchRestaurant.pending, (s) => {
      s.loading = true;
      s.error = null;
    });
    b.addCase(fetchRestaurant.fulfilled, (s, a) => {
      s.loading = false;
      s.current = a.payload;
    });
    b.addCase(fetchRestaurant.rejected, (s, a) => {
      s.loading = false;
      s.error = a.error.message ?? "Failed to load restaurant";
    });
  },
});

export default slice.reducer;
