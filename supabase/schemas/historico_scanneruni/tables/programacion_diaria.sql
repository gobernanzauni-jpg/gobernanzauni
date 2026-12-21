CREATE TABLE "historico_scanneruni"."programacion_diaria" (
  "fecha"                date         NOT NULL,
  "id_tipo_servicio"     integer      NOT NULL,
  "idprog_origen"        integer      NOT NULL,
  "raciones_programadas" integer      NOT NULL,
  "rac_1"                integer      NOT NULL,
  "rac_2"                integer      NOT NULL,
  "rac_3"                integer      NOT NULL,
  "rac_4"                integer      NOT NULL,
  "rac_5"                integer      NOT NULL,
  "rac_6"                integer      NOT NULL,
  "rac_7"                integer      NOT NULL,
  "rac_8"                integer      NOT NULL,
  "rac_9"                integer      NOT NULL,
  "rac_10"               integer      NOT NULL,
  "total_inscritos"      integer      NOT NULL,
  "total_consumidos"     integer      NOT NULL,
  "total_no_consumidos"  integer      NOT NULL,
  "total_dobleteos"      integer      NOT NULL,
  "tasa_asistencia_pct"  numeric(5,2) NOT NULL,
  CONSTRAINT "programacion_diaria_pkey" PRIMARY KEY (fecha, id_tipo_servicio),
  CONSTRAINT "programacion_diaria_id_tipo_servicio_fkey" FOREIGN KEY (id_tipo_servicio) REFERENCES public.tipo_servicio(id)
);

CREATE INDEX idx_hist_prog_anio_serv ON historico_scanneruni.programacion_diaria USING btree (EXTRACT(year FROM fecha), id_tipo_servicio);

ALTER TABLE "historico_scanneruni"."programacion_diaria"
  OWNER TO "comedor_app";
