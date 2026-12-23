import { api } from "./axios";
import type { Restaurant } from "@/types";

export const restaurantApi = {
  get: async (): Promise<Restaurant> => {
    const { data } = await api.get<Restaurant>("/restaurant");
    return data;
  },
};
