CREATE TABLE "historico_scanneruni"."demanda_diaria_facultad" (
  "fecha"            date     NOT NULL,
  "dia_semana"       smallint NOT NULL,
  "id_tipo_servicio" integer  NOT NULL,
  "id_area"          integer  NOT NULL,
  "id_facultad"      integer  NOT NULL,
  "total_inscritos"  integer  NOT NULL,
  "total_consumidos" integer  NOT NULL,
  "total_dobleteos"  integer  NOT NULL,
  CONSTRAINT "demanda_diaria_facultad_pkey" PRIMARY KEY (fecha, id_tipo_servicio, id_area, id_facultad),
  CONSTRAINT "demanda_diaria_facultad_id_area_fkey" FOREIGN KEY (id_area) REFERENCES public.area_recepcion(id),
  CONSTRAINT "demanda_diaria_facultad_id_facultad_fkey" FOREIGN KEY (id_facultad) REFERENCES public.facultad(id),
  CONSTRAINT "demanda_diaria_facultad_id_tipo_servicio_fkey" FOREIGN KEY (id_tipo_servicio) REFERENCES public.tipo_servicio(id)
);

CREATE INDEX idx_hist_diaria_fac_dow ON historico_scanneruni.demanda_diaria_facultad USING btree (dia_semana, id_tipo_servicio, id_area);

CREATE INDEX idx_hist_diaria_fac_lookup ON historico_scanneruni.demanda_diaria_facultad USING btree (fecha, id_tipo_servicio, id_area);

ALTER TABLE "historico_scanneruni"."demanda_diaria_facultad"
  OWNER TO "comedor_app";
