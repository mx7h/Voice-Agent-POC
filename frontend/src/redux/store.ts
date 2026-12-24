import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./slices/authSlice";
import sessionReducer from "./slices/sessionSlice";
import restaurantReducer from "./slices/restaurantSlice";
import menuReducer from "./slices/menuSlice";
import cartReducer from "./slices/cartSlice";
import orderReducer from "./slices/orderSlice";
import transcriptReducer from "./slices/transcriptSlice";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    session: sessionReducer,
    restaurant: restaurantReducer,
    menu: menuReducer,
    cart: cartReducer,
    order: orderReducer,
    transcript: transcriptReducer,
  },
  middleware: (getDefault) => getDefault({ serializableCheck: false }),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export type AppStore = typeof store;
