import { api } from "./axios";

export const livekitApi = {
  getToken: async (sessionId: string): Promise<{ token: string; url: string }> => {
    const { data } = await api.get<{ token: string; url: string }>(`/livekit/token/${sessionId}`);
    return data;
  },
};
