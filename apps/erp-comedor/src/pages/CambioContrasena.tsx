import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from '../api/axiosConfig';
import { AppButton } from '@/components/ui/AppButton';
import { FieldLabel, FieldInput, FieldError } from '@/components/ui/Field';
import { getStoredToken } from '@/utils/tokenStorage';

const CambioContrasena = () => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    // Validaciones del lado del cliente
    if (!newPassword || !confirmPassword) {
      setError('Ambos campos son obligatorios.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    if (newPassword.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }

    setLoading(true);

    // Obtener el token JWT almacenado
    const token = getStoredToken();

    if (!token) {
      setError('No estás autenticado. Por favor, inicia sesión de nuevo.');
      setLoading(false);
      return;
    }

    // Enviar la solicitud de cambio de contraseña al backend
    try {
      await axios.post(
        '/auth/change-password',  // Asegúrate de que la URL del backend sea correcta
        { newPassword },
        {
          headers: {
            Authorization: `Bearer ${token}`,  // Asegúrate de que el token JWT esté presente en los headers
          }
        }
      );

      setSuccess('¡Contraseña cambiada con éxito!');
      setLoading(false);

      // Redirigir al usuario a la página de Inicio después de un retraso
      setTimeout(() => {
        navigate('/');
      }, 2000);
    } catch (err) {
      setLoading(false);
      setError('Hubo un error al cambiar la contraseña. Intenta nuevamente.');
      console.error(err); // Imprime el error para depuración
    }
  };

  return (
    <div className="bg-surface-bg min-h-screen p-4 md:p-6">
      <h1 className="text-2xl font-bold text-brand-700 text-center mb-5">Cambiar Contraseña</h1>
      <div className="max-w-md mx-auto p-8 bg-surface-card rounded-xl border border-surface-border shadow-sm">
        <p className="text-text-secondary mb-6">Por tu seguridad, es necesario que establezcas una nueva contraseña.</p>

        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <FieldLabel htmlFor="newPassword" required>Nueva Contraseña</FieldLabel>
            <FieldInput
              id="newPassword"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>

          <div className="mb-4">
            <FieldLabel htmlFor="confirmPassword" required>Confirmar Nueva Contraseña</FieldLabel>
            <FieldInput
              id="confirmPassword"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>

          <FieldError>{error}</FieldError>
          {success && <p className="text-success text-sm mb-4">{success}</p>}

          <AppButton type="submit" variant="confirm" className="w-full mt-2" disabled={loading}>
            {loading ? 'Guardando...' : 'Cambiar Contraseña'}
          </AppButton>
        </form>
      </div>
    </div>
  );
};

export default CambioContrasena;
