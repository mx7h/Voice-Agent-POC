import { api } from "./axios";
import type { Cart, ModifierSelection } from "@/types";

export const cartApi = {
  get: async (sessionId: string): Promise<Cart> => {
    const { data } = await api.get<Cart>(`/cart/${sessionId}`);
    return data;
  },
  addItem: async (
    sessionId: string,
    payload: { menuId: string; quantity: number; selectedModifiers?: ModifierSelection[] },
  ): Promise<Cart> => {
    const { data } = await api.post<Cart>(`/cart/${sessionId}/items`, payload);
    return data;
  },
  removeItem: async (sessionId: string, cartItemId: string): Promise<Cart> => {
    const { data } = await api.delete<Cart>(`/cart/${sessionId}/items/${cartItemId}`);
    return data;
  },
  clear: async (sessionId: string): Promise<Cart> => {
    const { data } = await api.delete<Cart>(`/cart/${sessionId}`);
    return data;
  },
};
