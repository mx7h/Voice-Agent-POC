import { api } from "./axios";
import type { Order } from "@/types";

export const orderApi = {
  place: async (sessionId: string): Promise<Order> => {
    const { data } = await api.post<Order>(`/orders/${sessionId}`);
    return data;
  },
  listBySession: async (sessionId: string): Promise<Order[]> => {
    const { data } = await api.get<Order[]>("/orders", { params: { sessionId } });
    return data;
  },
  // Orders of the signed-in visitor, from every device.
  listMine: async (): Promise<Order[]> => {
    const { data } = await api.get<Order[]>("/me/orders");
    return data;
  },
  getMine: async (id: string): Promise<Order> => {
    const { data } = await api.get<Order>(`/me/orders/${id}`);
    return data;
  },
  // Adds orders placed before signing in to the account.
  claim: async (sessionIds: string[]) => {
    await api.post("/me/orders/claim", { sessionIds });
  },
  get: async (id: string, sessionId: string): Promise<Order> => {
    const { data } = await api.get<Order>(`/orders/${id}`, { params: { sessionId } });
    return data;
  },
};
