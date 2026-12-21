CREATE TABLE "historico_scanneruni"."demanda_diaria_hora" (
  "fecha"             date     NOT NULL,
  "dia_semana"        smallint NOT NULL,
  "id_tipo_servicio"  integer  NOT NULL,
  "id_area"           integer  NOT NULL,
  "hora_dia"          smallint NOT NULL,
  "total_ingresos"    integer  NOT NULL,
  "ingresos_normales" integer  NOT NULL,
  "ingresos_dobleteo" integer  NOT NULL,
  CONSTRAINT "demanda_diaria_hora_pkey" PRIMARY KEY (fecha, id_tipo_servicio, id_area, hora_dia),
  CONSTRAINT "demanda_diaria_hora_id_area_fkey" FOREIGN KEY (id_area) REFERENCES public.area_recepcion(id),
  CONSTRAINT "demanda_diaria_hora_id_tipo_servicio_fkey" FOREIGN KEY (id_tipo_servicio) REFERENCES public.tipo_servicio(id)
);

CREATE INDEX idx_hist_diaria_hora_dow ON historico_scanneruni.demanda_diaria_hora USING btree (dia_semana, id_tipo_servicio, id_area);

CREATE INDEX idx_hist_diaria_hora_lookup ON historico_scanneruni.demanda_diaria_hora USING btree (fecha, id_tipo_servicio, id_area);

ALTER TABLE "historico_scanneruni"."demanda_diaria_hora"
  OWNER TO "comedor_app";
