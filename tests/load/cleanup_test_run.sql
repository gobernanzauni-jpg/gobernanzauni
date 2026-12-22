-- Limpieza controlada tras una prueba de estrés de k6 sobre una programación de prueba.
-- Reemplaza :prog_id por el ID de la programación de prueba ANTES de ejecutar.
-- NUNCA ejecutar sobre una programación con reservas reales de estudiantes.

-- 1. Ver cuántas filas de cola/tickets existen antes de limpiar
-- SELECT status, COUNT(*) FROM comedor.queue_entry WHERE id_programacion = 3703 GROUP BY status;
-- SELECT id_estado, COUNT(*) FROM public.ticket_alumno WHERE id_programacion = 3703 GROUP BY id_estado;

-- 2. Borrar entradas de cola de prueba (solo si estás en BD de prueba o programación de prueba)
-- DELETE FROM comedor.queue_entry WHERE id_programacion = 3703;

-- 3. Si ejecutaste DO_RESERVE=true en una programación de prueba:
-- BEGIN;
--   UPDATE public.racion r
--   SET cant_registro_virtual = r.cant_registro_virtual + t.cnt
--   FROM (
--     SELECT id_programacion, id_area, id_turno_programado, COUNT(*)::int AS cnt
--     FROM public.ticket_alumno
--     WHERE id_programacion = 3703 AND modalidad = 'VIRTUAL' AND id_estado = 1
--     GROUP BY id_programacion, id_area, id_turno_programado
--   ) t
--   WHERE r.id_programacion = t.id_programacion
--     AND r.id_area = t.id_area
--     AND r.id_turno_programado = t.id_turno_programado;
--   DELETE FROM public.historial_ticket WHERE id_ticket IN (SELECT id FROM public.ticket_alumno WHERE id_programacion = 3703 AND modalidad = 'VIRTUAL');
--   DELETE FROM public.ticket_alumno WHERE id_programacion = 3703 AND modalidad = 'VIRTUAL';
--   DELETE FROM comedor.queue_entry WHERE id_programacion = 3703;
-- COMMIT;
