CREATE TABLE "public"."racion" (
  "id"                       integer NOT NULL DEFAULT nextval('public.racion_id_seq'::regclass),
  "cant_programado"          integer NOT NULL,
  "cant_registro_presencial" integer NOT NULL,
  "cant_registro_virtual"    integer NOT NULL,
  "cant_recepcion"           integer NOT NULL,
  "cant_pase_libre"          integer NOT NULL,
  "id_area"                  integer NOT NULL,
  "id_programacion"          integer NOT NULL,
  "id_turno_programado"      integer NOT NULL,
  CONSTRAINT "racion_id_area_fkey" FOREIGN KEY (id_area) REFERENCES public.area_recepcion(id),
  CONSTRAINT "racion_id_programacion_fkey" FOREIGN KEY (id_programacion) REFERENCES public.programacion_servicio(id),
  CONSTRAINT "racion_pkey" PRIMARY KEY (id),
  CONSTRAINT "racion_id_turno_programado_fkey" FOREIGN KEY (id_turno_programado) REFERENCES public.turno_programado(id)
);

ALTER TABLE "public"."racion"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."racion_id_seq" OWNED BY "public"."racion"."id";

CREATE INDEX idx_racion_busqueda ON public.racion USING btree (id_area, id_programacion);

REVOKE ALL ON TABLE "public"."racion" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."racion" TO "comedor_app";

REVOKE ALL ON TABLE "public"."racion" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."racion"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."racion_id_seq" OWNER TO "comedor_app";
