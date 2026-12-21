import React, { useState, useEffect, FC } from "react";
import axios from "../api/axiosConfig";
import { Pencil, Trash2, RefreshCw, Copy, Check } from "lucide-react";
import { AppButton } from "@/components/ui/AppButton";
import { RowIconButton } from "@/components/ui/RowIconButton";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { FieldLabel, FieldInput, FieldSelect } from "@/components/ui/Field";

type Role = "ADMINISTRADOR" | "USUARIO";

interface User {
  id: number;
  nombre: string;
  apellido: string;
  username: string;
  rol: Role;
}

interface SesionUsuario {
  id: number;
  nombre: string;
  apellido: string;
  username: string;
  activo: boolean;
  tokenExpiraEn: string | null;
}

interface ConfirmationDialogProps {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmText?: string;
}

// Ambos usos actuales (eliminar usuario, restablecer contraseña) son acciones
// destructivas/irreversibles — "Restablecer" está listado como ejemplo de la
// variante Destructivo en design.md §3.3.1, igual que "Eliminar".
const ConfirmationDialog: FC<ConfirmationDialogProps> = ({
  message,
  onConfirm,
  onCancel,
  confirmText = "Confirmar",
}) => (
  <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex justify-center items-center z-50 p-4">
    <div className="bg-surface-card rounded-xl shadow-xl p-6 w-full max-w-sm animate-in fade-in zoom-in-95 duration-200 border border-surface-border">
      <h3 className="text-lg font-semibold text-text-primary">
        Confirmar Acción
      </h3>
      <p className="mt-2 text-sm text-text-secondary">{message}</p>
      <div className="mt-6 flex justify-end gap-3">
        <AppButton variant="cancel" onClick={onCancel}>
          Cancelar
        </AppButton>
        <AppButton variant="destructive" onClick={onConfirm}>
          {confirmText}
        </AppButton>
      </div>
    </div>
  </div>
);

interface UserFormData extends Omit<User, "id"> {}

interface UserFormProps {
  onSubmit: (userData: UserFormData, id?: number) => void;
  onCancel: () => void;
  onResetPassword?: () => void;
  initialData?: User | null;
  apiError?: string | null;
}

const UserForm: FC<UserFormProps> = ({
  onSubmit,
  onCancel,
  onResetPassword,
  initialData,
  apiError,
}) => {
  const [nombre, setNombre] = useState(initialData?.nombre || "");
  const [apellido, setApellido] = useState(initialData?.apellido || "");
  const [username, setUsername] = useState(initialData?.username || "");
  const [rol, setRol] = useState<Role>(initialData?.rol || "USUARIO");
  const [error, setError] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre || !apellido || !username) {
      setError("Todos los campos son obligatorios.");
      return;
    }
    setError("");
    onSubmit({ nombre, apellido, username, rol }, initialData?.id);
  };

  const formTitle = initialData ? "Editar Usuario" : "Crear Nuevo Usuario";
  const submitButtonText = initialData ? "Guardar Cambios" : "Crear Usuario";

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex justify-center items-center z-50 p-4">
      <div className="bg-surface-card rounded-xl shadow-xl p-8 w-full max-w-md animate-in fade-in zoom-in-95 duration-200 border border-surface-border">
        <h2 className="text-xl font-bold text-text-primary mb-6">
          {formTitle}
        </h2>
        {(error || apiError) && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-danger text-sm">
            {error || apiError}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <FieldLabel htmlFor="nombre" required>Nombre</FieldLabel>
            <FieldInput
              id="nombre"
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="apellido" required>Apellido</FieldLabel>
            <FieldInput
              id="apellido"
              type="text"
              value={apellido}
              onChange={(e) => setApellido(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="username" required>Username</FieldLabel>
            <FieldInput
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="rol">Rol</FieldLabel>
            <FieldSelect
              id="rol"
              value={rol}
              onChange={(e) => setRol(e.target.value as Role)}
            >
              <option value="ADMINISTRADOR">ADMINISTRADOR</option>
              <option value="USUARIO">USUARIO</option>
            </FieldSelect>
          </div>

          {initialData && onResetPassword && (
            <>
              <hr className="my-4 border-surface-border" />
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-sm font-semibold text-text-primary">
                    Contraseña
                  </h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    La contraseña se generará automáticamente.
                  </p>
                </div>
                <AppButton type="button" variant="destructive" size="md" onClick={onResetPassword}>
                  Restablecer
                </AppButton>
              </div>
            </>
          )}

          <div className="flex justify-end gap-3 pt-4">
            <AppButton type="button" variant="cancel" size="md" onClick={onCancel}>
              Cancelar
            </AppButton>
            <AppButton type="submit" variant="confirm" size="md">
              {submitButtonText}
            </AppButton>
          </div>
        </form>
      </div>
    </div>
  );
};

export default function UsuariosPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userToDelete, setUserToDelete] = useState<User | null>(null);
  const [userToReset, setUserToReset] = useState<User | null>(null);
  const [apiFormError, setApiFormError] = useState<string | null>(null);
  const [generatedCreds, setGeneratedCreds] = useState<{ username: string; password: string } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  const [sesiones, setSesiones] = useState<SesionUsuario[]>([]);
  const [isSesionesLoading, setIsSesionesLoading] = useState(true);
  const [sesionError, setSesionError] = useState<string | null>(null);

  const [paginaUsuarios, setPaginaUsuarios] = useState(1);
  const [paginaSesiones, setPaginaSesiones] = useState(1);
  const porPaginaTabla = 10;

  const showSuccess = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  const fetchUsers = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await axios.get<User[]>("/admin/usuarios");
      setUsers(response.data);
    } catch (err) {
      setError(
        "Error al cargar los usuarios. Asegúrate de estar logueado como Administrador.",
      );
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchSesiones = async () => {
    setIsSesionesLoading(true);
    setSesionError(null);
    try {
      const response = await axios.get<SesionUsuario[]>("/admin/usuarios/sesiones");
      setSesiones(response.data);
    } catch (err) {
      setSesionError("Error al cargar las sesiones.");
      console.error(err);
    } finally {
      setIsSesionesLoading(false);
    }
  };

  const handleCerrarSesion = async (id: number) => {
    try {
      await axios.post(`/admin/usuarios/${id}/cerrar-sesion`);
      fetchSesiones();
    } catch (err) {
      setSesionError("No se pudo cerrar la sesión del usuario.");
      console.error(err);
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchSesiones();
  }, []);

  const handleOpenCreateForm = () => {
    setEditingUser(null);
    setApiFormError(null);
    setIsFormOpen(true);
  };

  const handleOpenEditForm = (user: User) => {
    setEditingUser(user);
    setApiFormError(null);
    setIsFormOpen(true);
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingUser(null);
  };

  const handleDeleteRequest = (user: User) => setUserToDelete(user);
  const handleCancelDelete = () => setUserToDelete(null);

  const handleResetRequest = () => {
    if (editingUser) setUserToReset(editingUser);
  };
  const handleCancelReset = () => setUserToReset(null);

  const handleFormSubmit = async (userData: UserFormData, id?: number) => {
    setApiFormError(null);
    try {
      if (id !== undefined) {
        await axios.put(`/admin/usuarios/${id}`, userData);
        showSuccess(`Usuario ${userData.nombre} actualizado correctamente.`);
      } else {
        const res = await axios.post<{ username?: string; temporaryPassword?: string }>("/admin/usuarios", userData);
        showSuccess(`Usuario ${userData.nombre} creado correctamente.`);
        if (res.data?.temporaryPassword) {
          setCopiedCreds(false);
          setGeneratedCreds({
            username: res.data.username ?? userData.username,
            password: res.data.temporaryPassword,
          });
        }
      }
      handleCloseForm();
      fetchUsers();
    } catch (err: any) {
      const errorMessage =
        err.response?.data?.message ||
        "Ocurrió un error. El username podría ya existir.";
      setApiFormError(errorMessage);
      console.error(err);
    }
  };

  const handleConfirmDelete = async () => {
    if (userToDelete) {
      try {
        await axios.delete(`/admin/usuarios/${userToDelete.id}`);
        setUserToDelete(null);
        fetchUsers();
        showSuccess(`Usuario ${userToDelete.username} eliminado exitosamente.`);
      } catch (err) {
        setError("No se pudo eliminar el usuario.");
        console.error(err);
      }
    }
  };

  const handleConfirmReset = async () => {
    if (userToReset) {
      try {
        const res = await axios.put<{ username?: string; temporaryPassword?: string }>(
          `/admin/usuarios/${userToReset.id}/reset-password`,
        );
        const resetUsername = res.data?.username ?? userToReset.username;
        const tempPassword = res.data?.temporaryPassword;
        setUserToReset(null);
        handleCloseForm();
        showSuccess(`Contraseña restablecida para ${resetUsername}.`);
        if (tempPassword) {
          setCopiedCreds(false);
          setGeneratedCreds({ username: resetUsername, password: tempPassword });
        }
      } catch (err) {
        setApiFormError("Error al restablecer la contraseña.");
        console.error(err);
      }
    }
  };

  const columnasUsuarios: Column<User>[] = [
    {
      key: "nombre",
      header: "Nombre",
      width: "35%",
      className: "font-medium text-text-primary whitespace-nowrap",
      accessor: (u) => `${u.nombre} ${u.apellido}`,
    },
    { key: "username", header: "Username", width: "25%", className: "text-text-secondary whitespace-nowrap" },
    {
      key: "rol",
      header: "Rol",
      width: "20%",
      accessor: (u) => (
        <span
          className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${
            u.rol === "ADMINISTRADOR" ? "bg-brand-700 text-white" : "bg-info text-white"
          }`}
        >
          {u.rol}
        </span>
      ),
    },
    {
      key: "acciones",
      header: "Acciones",
      width: "20%",
      align: "center",
      accessor: (u) => (
        <div className="flex justify-center gap-2">
          <RowIconButton
            variant="edit"
            icon={<Pencil className="h-4 w-4" />}
            label="Editar usuario"
            onClick={() => handleOpenEditForm(u)}
          />
          <RowIconButton
            variant="delete"
            icon={<Trash2 className="h-4 w-4" />}
            label="Eliminar usuario"
            onClick={() => handleDeleteRequest(u)}
          />
        </div>
      ),
    },
  ];

  const columnasSesiones: Column<SesionUsuario>[] = [
    {
      key: "nombre",
      header: "Nombre Completo",
      width: "35%",
      className: "font-medium text-text-primary whitespace-nowrap",
      accessor: (s) => `${s.nombre} ${s.apellido}`,
    },
    { key: "username", header: "Username", width: "25%", className: "text-text-secondary whitespace-nowrap" },
    {
      key: "estado",
      header: "Estado",
      width: "20%",
      accessor: (s) =>
        s.activo ? (
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-success text-white whitespace-nowrap">
            EN LÍNEA
          </span>
        ) : (
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-surface-muted text-text-secondary whitespace-nowrap">
            INACTIVO
          </span>
        ),
    },
    {
      key: "acciones",
      header: "Acciones",
      width: "20%",
      align: "center",
      accessor: (s) =>
        s.activo ? (
          <AppButton variant="destructive" size="md" className="px-3 py-1.5 text-xs" onClick={() => handleCerrarSesion(s.id)}>
            Cerrar sesión
          </AppButton>
        ) : null,
    },
  ];

  return (
    <div className="bg-surface-bg min-h-screen p-6">
      <div className="max-w-[1200px] mx-auto">
        {/* Toast de éxito */}
        {successMessage && (
          <div className="fixed bottom-5 right-5 bg-success text-white px-5 py-3 rounded-lg shadow-lg z-50 text-sm font-medium animate-in fade-in slide-in-from-bottom-2 duration-300">
            {successMessage}
          </div>
        )}

        <h1 className="text-2xl font-bold text-brand-700 text-center mb-5">Gestión de Usuarios</h1>

        {/* Bloque: Usuarios Registrados */}
        <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-6 mb-6">
          <h2 className="text-lg font-semibold text-text-primary mb-4">Usuarios Registrados</h2>

          <div className="mb-4">
            <AppButton variant="primary" size="md" onClick={handleOpenCreateForm}>
              + Crear Usuario
            </AppButton>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-danger text-sm">
              {error}
            </div>
          )}

          <DataTable<User>
            columns={columnasUsuarios}
            data={users.slice((paginaUsuarios - 1) * porPaginaTabla, paginaUsuarios * porPaginaTabla)}
            keyField="id"
            loading={isLoading}
            emptyMessage="No hay usuarios registrados."
            pagination={{
              page: paginaUsuarios - 1,
              pageSize: porPaginaTabla,
              total: users.length,
              onPageChange: (p) => setPaginaUsuarios(p + 1),
            }}
          />
        </div>

        {/* Bloque: Sesiones de Usuarios */}
        <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-text-primary">Sesiones de Usuarios</h2>
            <AppButton variant="refresh" size="md" onClick={fetchSesiones}>
              <RefreshCw className="h-4 w-4" />
              Actualizar
            </AppButton>
          </div>

          {sesionError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-danger text-sm">
              {sesionError}
            </div>
          )}

          <DataTable<SesionUsuario>
            columns={columnasSesiones}
            data={sesiones.slice((paginaSesiones - 1) * porPaginaTabla, paginaSesiones * porPaginaTabla)}
            keyField="id"
            loading={isSesionesLoading}
            emptyMessage="No hay usuarios registrados."
            pagination={{
              page: paginaSesiones - 1,
              pageSize: porPaginaTabla,
              total: sesiones.length,
              onPageChange: (p) => setPaginaSesiones(p + 1),
            }}
          />
        </div>
      </div>

      {/* Modales */}
      {isFormOpen && (
        <UserForm
          onSubmit={handleFormSubmit}
          onCancel={handleCloseForm}
          initialData={editingUser}
          apiError={apiFormError}
          onResetPassword={handleResetRequest}
        />
      )}

      {userToDelete && (
        <ConfirmationDialog
          message={`¿Estás seguro de que deseas eliminar a "${userToDelete.username}"? Esta acción no se puede deshacer.`}
          onConfirm={handleConfirmDelete}
          onCancel={handleCancelDelete}
        />
      )}

      {userToReset && (
        <ConfirmationDialog
          message={`¿Estás seguro de que deseas restablecer la contraseña para "${userToReset.username}"? La nueva contraseña será generada por el sistema.`}
          onConfirm={handleConfirmReset}
          onCancel={handleCancelReset}
          confirmText="Sí, Restablecer"
        />
      )}

      {generatedCreds && (
        <div className="fixed inset-0 bg-black/50 flex justify-center items-center z-50 p-4">
          <div className="bg-surface-card p-6 rounded-xl shadow-2xl border border-surface-border w-full max-w-md">
            <h3 className="text-lg font-semibold text-text-primary">Contraseña Temporal Generada</h3>
            <p className="mt-2 text-sm text-text-secondary">
              Esta contraseña se muestra una sola vez. Compártela de forma segura con{" "}
              <span className="font-semibold text-text-primary">{generatedCreds.username}</span>;
              deberá cambiarla en su primer inicio de sesión.
            </p>
            <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-surface-border bg-surface-subtle px-4 py-3">
              <code className="text-base font-mono font-semibold text-text-primary select-all">
                {generatedCreds.password}
              </code>
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  void navigator.clipboard.writeText(generatedCreds.password);
                  setCopiedCreds(true);
                }}
              >
                {copiedCreds ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                {copiedCreds ? "Copiada" : "Copiar"}
              </AppButton>
            </div>
            <div className="mt-5 flex justify-end">
              <AppButton
                type="button"
                variant="primary"
                size="md"
                onClick={() => setGeneratedCreds(null)}
              >
                Entendido
              </AppButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
