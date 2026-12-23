import { NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Bus,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  Navigation,
  QrCode,
  Radio,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

const navItems = [
  { to: '/', label: 'Resumen', icon: LayoutDashboard, end: true },
  { to: '/centro-control', label: 'Centro de Control', icon: Radio },
  { to: '/rutas', label: 'Rutas y Mapa', icon: MapIcon },
  { to: '/viajes', label: 'Viajes y GPS', icon: Navigation },
  { to: '/escaner', label: 'Escáner QR', icon: QrCode },
  { to: '/unidades', label: 'Flota', icon: Bus },
  { to: '/avisos', label: 'Avisos', icon: Bell },
  { to: '/usuarios', label: 'Usuarios', icon: ShieldCheck },
  { to: '/reportes', label: 'Reportes', icon: BarChart3 },
];

export function Layout() {
  const { user, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-brand-950 text-white">
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
          <Bus className="h-5 w-5 text-white" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-bold tracking-wide">La Burra · UNI</div>
          <div className="truncate text-[11px] text-white/65">ERP de Transportes</div>
        </div>
        <button
          className="ml-auto rounded-lg p-1 text-white/70 hover:bg-white/10 lg:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-label="Cerrar menú"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-white text-brand-950 shadow-sm'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="mb-3 rounded-xl bg-white/10 px-3 py-2.5">
          <div className="truncate text-xs font-semibold text-white">
            {user?.nombre} {user?.apellido}
          </div>
          <div className="truncate text-[11px] text-white/65">
            {user?.username} · {user?.rol}
          </div>
        </div>
        <button
          onClick={() => void logout()}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 px-3 py-2 text-xs font-semibold text-white/90 transition hover:bg-white/10"
        >
          <LogOut className="h-3.5 w-3.5" />
          Cerrar sesión
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-surface-bg">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 lg:fixed lg:inset-y-0 lg:block">{sidebarContent}</aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shrink-0 shadow-2xl">{sidebarContent}</div>
          <div className="flex-1 bg-black/40" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-surface-border bg-white/90 px-4 backdrop-blur lg:hidden">
          <button
            onClick={() => setDrawerOpen(true)}
            className="rounded-lg p-2 text-stone-700 hover:bg-surface-muted"
            aria-label="Abrir menú"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-bold text-brand-950">ERP Transportes · La Burra</span>
          <div className="w-9" />
        </header>

        <main className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
