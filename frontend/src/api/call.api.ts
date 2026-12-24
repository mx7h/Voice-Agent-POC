import { api } from "./axios";

export const callApi = {
  /** The token and address of the room for a new voice call of this session. */
  start: async (sessionId: string): Promise<{ token: string; url: string }> => {
    const { data } = await api.post<{ token: string; url: string }>("/calls", { sessionId });
    return data;
  },
};
