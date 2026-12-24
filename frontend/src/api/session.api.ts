import { api } from "./axios";

export const sessionApi = {
  create: async (restaurantId: string): Promise<{ sessionId: string }> => {
    const { data } = await api.post<{ sessionId: string }>("/sessions", { restaurantId });
    return data;
  },
  setCustomer: async (sessionId: string, details: { name: string; phone: string }) => {
    await api.put(`/sessions/${sessionId}/customer`, details);
  },
};
