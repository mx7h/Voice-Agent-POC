import { api } from "./axios";
import type { MenuItem } from "@/types";

export const menuApi = {
  list: async (): Promise<MenuItem[]> => {
    const { data } = await api.get<MenuItem[]>("/menu");
    return data;
  },
};
