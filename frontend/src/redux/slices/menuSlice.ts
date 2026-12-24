import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { openRestaurant } from "./restaurantSlice";
import type { MenuItem } from "@/types";

interface MenuState {
  items: MenuItem[];
  selectedCategory: string | null;
  query: string;
}

const initialState: MenuState = { items: [], selectedCategory: null, query: "" };

const slice = createSlice({
  name: "menu",
  initialState,
  reducers: {
    setCategory(state, action: PayloadAction<string | null>) {
      state.selectedCategory = action.payload;
    },
    setQuery(state, action: PayloadAction<string>) {
      state.query = action.payload;
    },
  },
  extraReducers: (b) => {
    b.addCase(openRestaurant.pending, () => initialState);
    b.addCase(openRestaurant.fulfilled, (s, a) => {
      s.items = a.payload.menu;
    });
  },
});

export const { setCategory, setQuery } = slice.actions;
export default slice.reducer;
