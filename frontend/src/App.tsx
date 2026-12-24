import { Routes, Route } from "react-router-dom";
import { useEffect } from "react";
import AppShell from "./components/layout/AppShell";
import Home from "./pages/Home";
import RestaurantPage from "./pages/Restaurant";
import OrderPage from "./pages/Order";
import OrdersHistoryPage from "./pages/Orders";
import AnalyticsPage from "./pages/Analytics";
import AccountPage from "./pages/Account";
import PrivacyPage from "./pages/Privacy";

import NotFound from "./pages/NotFound";
import ErrorBoundary from "./components/common/ErrorBoundary";

export default function App() {
  useEffect(() => {
    document.title = "Voice AI Ordering";
  }, []);

  return (
    <ErrorBoundary>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<Home />} />
          <Route path="/r/:slug" element={<RestaurantPage />} />
          <Route path="/orders" element={<OrdersHistoryPage />} />
          <Route path="/order/:id" element={<OrderPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </ErrorBoundary>
  );
}
