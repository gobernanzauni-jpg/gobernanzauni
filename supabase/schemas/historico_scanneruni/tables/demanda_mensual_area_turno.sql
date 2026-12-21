CREATE TABLE "historico_scanneruni"."demanda_mensual_area_turno" (
  "anio"                smallint              NOT NULL,
  "mes"                 smallint              NOT NULL,
  "id_tipo_servicio"    integer               NOT NULL,
  "id_area"             integer,
  "turno"               smallint              NOT NULL,
  "estado_modalidad"    character varying(10) NOT NULL,
  "total_inscritos"     integer               NOT NULL,
  "total_consumidos"    integer               NOT NULL,
  "total_no_consumidos" integer               NOT NULL,
  "total_dobleteos"     integer               NOT NULL,
  CONSTRAINT "demanda_mensual_area_turno_id_area_fkey" FOREIGN KEY (id_area) REFERENCES public.area_recepcion(id),
  CONSTRAINT "demanda_mensual_area_turno_id_tipo_servicio_fkey" FOREIGN KEY (id_tipo_servicio) REFERENCES public.tipo_servicio(id)
);

CREATE INDEX idx_hist_mensual_lookup ON historico_scanneruni.demanda_mensual_area_turno USING btree (anio, mes, id_tipo_servicio);

ALTER TABLE "historico_scanneruni"."demanda_mensual_area_turno"
  OWNER TO "comedor_app";
