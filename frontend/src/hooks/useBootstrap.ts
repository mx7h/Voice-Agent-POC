import { useEffect } from "react";
import { useAppDispatch } from "@/redux/hooks";

import { fetchRestaurant } from "@/redux/slices/restaurantSlice";
import { fetchMenu } from "@/redux/slices/menuSlice";

export function useBootstrap() {
  const dispatch = useAppDispatch();

  // Load restaurant + menu once
  useEffect(() => {
    dispatch(fetchRestaurant());
    dispatch(fetchMenu());
  }, [dispatch]);
}
