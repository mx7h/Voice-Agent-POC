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
  get: async (id: string, sessionId: string): Promise<Order> => {
    const { data } = await api.get<Order>(`/orders/${id}`, { params: { sessionId } });
    return data;
  },
};
