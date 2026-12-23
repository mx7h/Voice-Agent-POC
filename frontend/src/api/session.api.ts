import { api } from "./axios";

export const sessionApi = {
  create: async (): Promise<{ sessionId: string }> => {
    const { data } = await api.post<{ sessionId: string }>("/sessions");
    return data;
  },
};
