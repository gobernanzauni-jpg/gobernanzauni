import NavBar from "../components/NavBar";
import { Outlet, useLocation } from "react-router-dom";
import { Toaster } from "@/components/ui/toaster";

const Layout = () => {
  const { pathname } = useLocation();
  const isDashboard = pathname === "/";

  return (
    <div className="min-h-screen flex">
      <NavBar />

      <main className="flex-1 min-w-0 bg-surface-bg">
        <div className="mx-auto w-full max-w-[1600px] px-6 py-6">
          <Outlet />
        </div>
      </main>

      <Toaster />
    </div>
  );
};

export default Layout;
