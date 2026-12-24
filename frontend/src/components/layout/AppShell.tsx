import { Outlet } from "react-router-dom";
import SignInDialog from "../auth/SignInDialog";
import Header from "./Header";
import StatusBar from "./StatusBar";

export default function AppShell() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <Header />
      <main id="main" tabIndex={-1} className="flex-1">
        <Outlet />
      </main>
      <StatusBar />
      <SignInDialog />
    </div>
  );
}
