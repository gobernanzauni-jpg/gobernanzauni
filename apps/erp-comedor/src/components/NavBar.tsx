import { Link, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import axios from "axios";

import {
  LuHouse,
  LuListChecks,
  LuCalendarDays,
  LuUser,
  LuSettings,
  LuChevronDown,
  LuLogOut,
  LuMenu,
  LuHistory,
} from "react-icons/lu";

type Section = "servicios" | "alumnos" | "configuraciones" | null;

function cls(...xs: Array<string | false | null | undefined>) {
  return xs.filter(Boolean).join(" ");
}

const NavBar = () => {
  const navigate = useNavigate();
  const { logout, displayName, role } = useAuth();
  const location = useLocation();

  const [openDropdown, setOpenDropdown] = useState<Section>(null);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [usuariosEnLinea, setUsuariosEnLinea] = useState(1);

  useEffect(() => {
    const fetchUsuariosEnLinea = () => {
      axios.get("/auth/usuarios-en-linea")
        .then(res => setUsuariosEnLinea(res.data.cantidad))
        .catch(() => {});
    };
    fetchUsuariosEnLinea();
    const interval = setInterval(fetchUsuariosEnLinea, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleCollapse = () => {
    setIsCollapsed((prev) => {
      if (!prev) setOpenDropdown(null);
      return !prev;
    });
  };

  // Al recargar en una subruta, abre automáticamente el grupo correspondiente.
  useEffect(() => {
    const p = location.pathname;
    if (
      p.startsWith("/programar-servicio") ||
      p.startsWith("/recepcion-alumnos") ||
      p.startsWith("/registro-alumnos") ||
      p.startsWith("/historial-tickets")
    ) {
      setOpenDropdown("servicios");
    } else if (
      p.startsWith("/gestion-sanciones") ||
      p.startsWith("/registrar-alumno") ||
      p.startsWith("/pase-libre")
    ) {
      setOpenDropdown("alumnos");
    } else if (
      p.startsWith("/areas-y-tipos-servicio") ||
      p.startsWith("/horarios-de-turno") ||
      p.startsWith("/politicas-comedor") ||
      p.startsWith("/usuarios")
    ) {
      setOpenDropdown("configuraciones");
    } else {
      setOpenDropdown(null);
    }
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  const isActive = (path: string, exact = false) =>
    exact ? location.pathname === path : location.pathname.startsWith(path);

  // Estilos base — inactivos: texto blanco; hover = fondo blanco + letras rojas (igual que activo)
  // El nav padre tiene px-2, así que w-full + rounded-lg muestra las esquinas redondeadas correctamente.
  const topBtnBase = isCollapsed
    ? "group flex items-center justify-center w-10 h-10 mx-auto rounded-full font-semibold text-[14px] text-white hover:bg-white hover:text-brand-900 focus:outline-none focus-visible:ring-2 ring-white/30 transition-all duration-150"
    : "group w-full flex items-center justify-between px-3 py-1.5 rounded-full font-semibold text-[14px] text-white hover:bg-white hover:text-brand-900 focus:outline-none focus-visible:ring-2 ring-white/30 transition-all duration-150";
  const topLinkBase = isCollapsed
    ? "group flex items-center justify-center w-10 h-10 mx-auto rounded-full font-semibold text-[14px] text-white hover:bg-white hover:text-brand-900 transition-all duration-150"
    : "group w-full flex items-center justify-between px-3 py-1.5 rounded-full font-semibold text-[14px] text-white hover:bg-white hover:text-brand-900 transition-all duration-150";
  const childLinkBase =
    "group relative z-[1] block text-left px-3 py-1.5 rounded-full text-[13px] font-semibold text-white hover:bg-white hover:text-brand-900 transition-all duration-150";

  // Activos: fondo blanco sólido + texto brand-900
  const activeTop = "!bg-white !text-brand-900 font-bold rounded-full";
  const activeChild = "!bg-white !text-brand-900 font-bold rounded-full";

  // Contenedor de submenús con guía de jerarquía (no usa border-l para NO cortar pastillas)
  const submenuWrap =
    "relative mt-1 space-y-1 pl-3 pr-2 ml-1 " +
    "before:content-[''] before:absolute before:left-1 before:top-0 before:bottom-0 before:w-px before:bg-white/15";

  // ANIMACIÓN apertura/cierre (grid-rows: 0fr → 1fr)
  const collapseBase =
    "grid transition-[grid-template-rows] duration-300 ease-in-out";
  const collapsed = "grid-rows-[0fr]";
  const expanded = "grid-rows-[1fr]";

  // IDs para aria-controls
  const idServicios = "submenu-servicios";
  const idAlumnos = "submenu-alumnos";
  const idConfig = "submenu-config";

  return (
    <aside
      className={cls(
        "bg-brand-900 text-white sticky top-0 h-screen overflow-y-auto shadow-xl transition-all duration-300",
        isCollapsed ? "w-16" : "w-60",
      )}
    >
      <div className="flex flex-col h-full">
        {/* Header / Branding */}
        <div
          className={cls(
            "flex items-center border-b border-white/10 transition-all duration-300",
            isCollapsed
              ? "justify-center px-2 py-3"
              : "justify-between px-4 py-3",
          )}
        >
          {!isCollapsed && (
            <h1 className="text-xl font-bold leading-tight">
              Gestión del Comedor
            </h1>
          )}
          <button
            onClick={handleCollapse}
            className="flex items-center justify-center w-8 h-8 rounded-full hover:bg-white/20 transition-colors"
            title={isCollapsed ? "Expandir menú" : "Colapsar menú"}
          >
            <LuMenu className="h-5 w-5" />
          </button>
        </div>

        {/* Menú */}
        <nav className="flex-1 px-2 py-3 space-y-1">
          {/* Inicio (link principal con icono) */}
          <Link
            to="/"
            title={isCollapsed ? "Inicio" : undefined}
            className={cls(topLinkBase, isActive("/", true) && activeTop)}
          >
            <span
              className={cls(
                "flex items-center min-w-0",
                isCollapsed ? "justify-center" : "gap-2",
              )}
            >
              <LuHouse className="h-4 w-4 shrink-0 opacity-90" />
              {!isCollapsed && (
                <span className="truncate whitespace-nowrap">Inicio</span>
              )}
            </span>
          </Link>

          {/* Servicios (grupo) */}
          <div>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={!isCollapsed && openDropdown === "servicios"}
              aria-controls={idServicios}
              onClick={() =>
                !isCollapsed &&
                setOpenDropdown((p) => (p === "servicios" ? null : "servicios"))
              }
              title={isCollapsed ? "Servicios" : undefined}
              className={cls(
                topBtnBase,
                (openDropdown === "servicios" ||
                  isActive("/programar-servicio") ||
                  isActive("/registro-alumnos") ||
                  isActive("/recepcion-alumnos") ||
                  isActive("/historial-tickets")) &&
                  activeTop,
              )}
            >
              <span
                className={cls(
                  "flex items-center min-w-0",
                  isCollapsed ? "justify-center" : "gap-2",
                )}
              >
                <LuListChecks className="h-4 w-4 shrink-0 opacity-90" />
                {!isCollapsed && (
                  <span className="truncate whitespace-nowrap">Servicios</span>
                )}
              </span>
              {!isCollapsed && (
                <LuChevronDown
                  className={cls(
                    "h-4 w-4 transition-transform",
                    openDropdown === "servicios" && "rotate-180",
                  )}
                />
              )}
            </button>

            {/* Submenú con ANIMACIÓN */}
            {!isCollapsed && (
              <div
                id={idServicios}
                className={cls(
                  collapseBase,
                  openDropdown === "servicios" ? expanded : collapsed,
                )}
                aria-hidden={openDropdown !== "servicios"}
              >
                <div className="overflow-y-hidden overflow-x-visible">
                  <div role="menu" className={submenuWrap}>
                    {/* Mostrar solo la opción "Programar" si no es USUARIO */}
                    {role !== "USUARIO" && (
                      <Link
                        to="/programar-servicio"
                        className={cls(
                          childLinkBase,
                          isActive("/programar-servicio") && activeChild,
                        )}
                      >
                        Programar
                      </Link>
                    )}
                    <Link
                      to="/registro-alumnos"
                      className={cls(
                        childLinkBase,
                        isActive("/registro-alumnos") && activeChild,
                      )}
                    >
                      Inscripción
                    </Link>
                    <Link
                      to="/recepcion-alumnos"
                      className={cls(
                        childLinkBase,
                        isActive("/recepcion-alumnos") && activeChild,
                      )}
                    >
                      Ingreso
                    </Link>
                    <Link
                      to="/historial-tickets"
                      className={cls(
                        childLinkBase,
                        isActive("/historial-tickets") && activeChild,
                      )}
                    >
                      Historial de Tickets
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Servicios Programados (link principal con icono) */}
          <Link
            to="/servicios"
            title={isCollapsed ? "Servicios Programados" : undefined}
            className={cls(topLinkBase, isActive("/servicios") && activeTop)}
          >
            <span
              className={cls(
                "flex items-center min-w-0",
                isCollapsed ? "justify-center" : "gap-2",
              )}
            >
              <LuCalendarDays className="h-4 w-4 shrink-0 opacity-90" />
              {!isCollapsed && (
                <span className="truncate whitespace-nowrap">
                  Servicios Programados
                </span>
              )}
            </span>
          </Link>

          {role === "ADMINISTRADOR" && (
            <Link
              to="/historico-scanneruni"
              title={isCollapsed ? "Histórico ScannerUNI" : undefined}
              className={cls(
                topLinkBase,
                isActive("/historico-scanneruni") && activeTop,
              )}
            >
              <span
                className={cls(
                  "flex items-center min-w-0",
                  isCollapsed ? "justify-center" : "gap-2",
                )}
              >
                <LuHistory className="h-4 w-4 shrink-0 opacity-90" />
                {!isCollapsed && (
                  <span className="truncate whitespace-nowrap">
                    Histórico ScannerUNI
                  </span>
                )}
              </span>
            </Link>
          )}

          {/* Alumnos (grupo con icono) */}
          {role === "ADMINISTRADOR" && (
            <div>
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={!isCollapsed && openDropdown === "alumnos"}
                aria-controls={idAlumnos}
                onClick={() =>
                  !isCollapsed &&
                  setOpenDropdown((p) => (p === "alumnos" ? null : "alumnos"))
                }
                title={isCollapsed ? "Estudiantes" : undefined}
                className={cls(
                  topBtnBase,
                  (openDropdown === "alumnos" ||
                    isActive("/gestion-sanciones") ||
                    isActive("/registrar-alumno") ||
                    isActive("/pase-libre")) &&
                    activeTop,
                )}
              >
                <span
                  className={cls(
                    "flex items-center min-w-0",
                    isCollapsed ? "justify-center" : "gap-2",
                  )}
                >
                  <LuUser className="h-4 w-4 shrink-0 opacity-90" />
                  {!isCollapsed && (
                    <span className="truncate whitespace-nowrap">Estudiantes</span>
                  )}
                </span>
                {!isCollapsed && (
                  <LuChevronDown
                    className={cls(
                      "h-4 w-4 transition-transform",
                      openDropdown === "alumnos" && "rotate-180",
                    )}
                  />
                )}
              </button>

              {/* Submenú con ANIMACIÓN */}
              {!isCollapsed && (
                <div
                  id={idAlumnos}
                  className={cls(
                    collapseBase,
                    openDropdown === "alumnos" ? expanded : collapsed,
                  )}
                  aria-hidden={openDropdown !== "alumnos"}
                >
                  <div className="overflow-hidden">
                    <div role="menu" className={submenuWrap}>
                      <Link
                        to="/gestion-sanciones"
                        className={cls(
                          childLinkBase,
                          isActive("/gestion-sanciones") && activeChild,
                        )}
                      >
                        Sanciones
                      </Link>
                      <Link
                        to="/registrar-alumno"
                        className={cls(
                          childLinkBase,
                          isActive("/registrar-alumno") && activeChild,
                        )}
                      >
                        Registrar/Editar Estudiante
                      </Link>
                      <Link
                        to="/pase-libre"
                        className={cls(
                          childLinkBase,
                          isActive("/pase-libre") && activeChild,
                        )}
                      >
                        Pase Libre
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Configuraciones (grupo con icono) */}
          <div>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={!isCollapsed && openDropdown === "configuraciones"}
              aria-controls={idConfig}
              onClick={() =>
                !isCollapsed &&
                setOpenDropdown((p) =>
                  p === "configuraciones" ? null : "configuraciones",
                )
              }
              title={isCollapsed ? "Configuraciones" : undefined}
              className={cls(
                topBtnBase,
                (openDropdown === "configuraciones" ||
                  isActive("/areas-y-tipos-servicio") ||
                  isActive("/horarios-de-turno") ||
                  isActive("/politicas-comedor") ||
                  isActive("/usuarios")) &&
                  activeTop,
              )}
            >
              <span
                className={cls(
                  "flex items-center min-w-0",
                  isCollapsed ? "justify-center" : "gap-2",
                )}
              >
                <LuSettings className="h-4 w-4 shrink-0 opacity-90" />
                {!isCollapsed && (
                  <span className="truncate whitespace-nowrap">
                    Configuraciones
                  </span>
                )}
              </span>
              {!isCollapsed && (
                <LuChevronDown
                  className={cls(
                    "h-4 w-4 transition-transform",
                    openDropdown === "configuraciones" && "rotate-180",
                  )}
                />
              )}
            </button>

            {/* Submenú con ANIMACIÓN */}
            {!isCollapsed && (
              <div
                id={idConfig}
                className={cls(
                  collapseBase,
                  openDropdown === "configuraciones" ? expanded : collapsed,
                )}
                aria-hidden={openDropdown !== "configuraciones"}
              >
                <div className="overflow-hidden">
                  <div role="menu" className={submenuWrap}>
                    {/* Mostrar las opciones solo si el rol es ADMINISTRADOR */}
                    {role === "ADMINISTRADOR" && (
                      <>
                        <Link
                          to="/areas-y-tipos-servicio"
                          className={cls(
                            childLinkBase,
                            isActive("/areas-y-tipos-servicio") && activeChild,
                          )}
                        >
                          Áreas y Tipos de Servicio
                        </Link>
                        <Link
                          to="/horarios-de-turno"
                          className={cls(
                            childLinkBase,
                            isActive("/horarios-de-turno") && activeChild,
                          )}
                        >
                          Horarios de turno
                        </Link>
                        <Link
                          to="/usuarios"
                          className={cls(
                            childLinkBase,
                            isActive("/usuarios") && activeChild,
                          )}
                        >
                          Usuarios
                        </Link>
                      </>
                    )}

                    {/* Mostrar "Cambiar Contraseña" y "Políticas y Escáner" para ADMINISTRADORES y USUARIOS */}
                    <Link
                      to="/politicas-comedor"
                      className={cls(
                        childLinkBase,
                        isActive("/politicas-comedor") && activeChild,
                      )}
                    >
                      Políticas y Escáner QR
                    </Link>
                    <Link
                      to="/cambiar-contrasena"
                      className={cls(
                        childLinkBase,
                        isActive("/cambiar-contrasena") && activeChild,
                      )}
                    >
                      Cambiar Contraseña
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>
        </nav>

        {/* Usuario abajo (buenas prácticas UX en paneles) */}
        {!isCollapsed ? (
          <div className="px-2 pt-2">
            <div className="mx-1 px-2.5 py-2 rounded-full bg-white/10 flex items-center gap-2">
              <div className="h-8 w-8 shrink-0 rounded-full bg-white/20 text-text-inverse flex items-center justify-center">
                <LuUser className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium leading-5 truncate">
                  {displayName ?? "Usuario"}
                </p>
                <p className="text-xs text-white/50 leading-4 truncate">
                  {role ?? "Administrador"}
                </p>
                <div className="flex items-center gap-1.5 mt-1">
                  <div className="w-2 h-2 rounded-full bg-green-400 shrink-0" />
                  <span className="text-xs text-white/70 leading-none">
                    Usuarios en línea: {usuariosEnLinea}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex justify-center pt-2">
            <div className="h-8 w-8 rounded-full bg-white/20 text-text-inverse flex items-center justify-center">
              <LuUser className="h-4 w-4" />
            </div>
          </div>
        )}

        {/* Cerrar sesión */}
        <div
          className={cls(
            "border-t border-white/10 mt-2",
            isCollapsed ? "flex justify-center px-0 py-3" : "px-2 py-3",
          )}
        >
          <button
            onClick={handleLogout}
            className={cls(
              "flex items-center gap-2 rounded-full font-medium text-[14px] text-white hover:bg-white hover:text-brand-900 transition-colors",
              isCollapsed
                ? "w-10 h-10 justify-center"
                : "w-full mx-1 justify-center px-3 py-1.5",
            )}
            title="Cerrar Sesión"
          >
            <LuLogOut className="h-4 w-4 shrink-0" />
            {!isCollapsed && <span>Cerrar Sesión</span>}
          </button>
        </div>
      </div>
    </aside>
  );
};

export default NavBar;
