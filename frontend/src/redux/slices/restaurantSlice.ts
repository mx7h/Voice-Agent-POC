import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { restaurantApi } from "@/api/restaurant.api";
import { sessionStore } from "@/lib/storage";
import type { Restaurant } from "@/types";

interface RestaurantState {
  list: Restaurant[];
  listLoading: boolean;
  listError: string | null;
  // The restaurant being ordered from. Session, menu and cart all belong to it.
  current: Restaurant | null;
  error: string | null;
}

const initialState: RestaurantState = {
  list: [],
  listLoading: false,
  listError: null,
  current: null,
  error: null,
};

export const fetchRestaurants = createAsyncThunk("restaurant/list", async () =>
  restaurantApi.list(),
);

// Switches the whole app to a restaurant: its details, its menu and the session (cart) this
// browser already has there, if any.
export const openRestaurant = createAsyncThunk("restaurant/open", async (slugOrId: string) => {
  const [restaurant, menu] = await Promise.all([
    restaurantApi.get(slugOrId),
    restaurantApi.getMenu(slugOrId),
  ]);
  return { restaurant, menu, sessionId: sessionStore.get(restaurant._id) };
});

const slice = createSlice({
  name: "restaurant",
  initialState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(fetchRestaurants.pending, (s) => {
      s.listLoading = true;
      s.listError = null;
    });
    b.addCase(fetchRestaurants.fulfilled, (s, a) => {
      s.listLoading = false;
      s.list = a.payload;
    });
    b.addCase(fetchRestaurants.rejected, (s, a) => {
      s.listLoading = false;
      s.listError = a.error.message ?? "Failed to load restaurants";
    });
    b.addCase(openRestaurant.pending, (s) => {
      s.current = null;
      s.error = null;
    });
    b.addCase(openRestaurant.fulfilled, (s, a) => {
      s.current = a.payload.restaurant;
    });
    b.addCase(openRestaurant.rejected, (s, a) => {
      // Aborted means the user already moved on to another restaurant.
      if (!a.meta.aborted) s.error = a.error.message ?? "Failed to load restaurant";
    });
  },
});

export default slice.reducer;
