import { api } from "./axios";
import type { MenuItem, Restaurant } from "@/types";

export const restaurantApi = {
  list: async (): Promise<Restaurant[]> => {
    const { data } = await api.get<Restaurant[]>("/restaurants");
    return data;
  },
  get: async (slugOrId: string): Promise<Restaurant> => {
    const { data } = await api.get<Restaurant>(`/restaurants/${encodeURIComponent(slugOrId)}`);
    return data;
  },
  getMenu: async (slugOrId: string): Promise<MenuItem[]> => {
    const { data } = await api.get<MenuItem[]>(`/restaurants/${encodeURIComponent(slugOrId)}/menu`);
    return data;
  },
};
