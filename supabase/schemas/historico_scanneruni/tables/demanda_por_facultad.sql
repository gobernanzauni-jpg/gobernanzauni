CREATE TABLE "historico_scanneruni"."demanda_por_facultad" (
  "anio"             smallint NOT NULL,
  "id_tipo_servicio" integer  NOT NULL,
  "id_facultad"      integer,
  "total_inscritos"  integer  NOT NULL,
  "total_consumidos" integer  NOT NULL,
  "total_dobleteos"  integer  NOT NULL,
  CONSTRAINT "demanda_por_facultad_id_facultad_fkey" FOREIGN KEY (id_facultad) REFERENCES public.facultad(id),
  CONSTRAINT "demanda_por_facultad_id_tipo_servicio_fkey" FOREIGN KEY (id_tipo_servicio) REFERENCES public.tipo_servicio(id)
);

CREATE INDEX idx_hist_fac_lookup ON historico_scanneruni.demanda_por_facultad USING btree (anio, id_facultad);

ALTER TABLE "historico_scanneruni"."demanda_por_facultad"
  OWNER TO "comedor_app";
