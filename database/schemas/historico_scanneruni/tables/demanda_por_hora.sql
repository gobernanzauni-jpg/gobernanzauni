CREATE TABLE "historico_scanneruni"."demanda_por_hora" (
  "anio"              smallint NOT NULL,
  "mes"               smallint NOT NULL,
  "id_tipo_servicio"  integer  NOT NULL,
  "id_area"           integer,
  "hora_dia"          smallint NOT NULL,
  "total_ingresos"    integer  NOT NULL,
  "ingresos_normales" integer  NOT NULL,
  "ingresos_dobleteo" integer  NOT NULL,
  CONSTRAINT "demanda_por_hora_id_area_fkey" FOREIGN KEY (id_area) REFERENCES public.area_recepcion(id),
  CONSTRAINT "demanda_por_hora_id_tipo_servicio_fkey" FOREIGN KEY (id_tipo_servicio) REFERENCES public.tipo_servicio(id)
);

CREATE INDEX idx_hist_hora_lookup ON historico_scanneruni.demanda_por_hora USING btree (anio, id_tipo_servicio, hora_dia);

ALTER TABLE "historico_scanneruni"."demanda_por_hora"
  OWNER TO "comedor_app";
