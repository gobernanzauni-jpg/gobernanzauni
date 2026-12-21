CREATE TABLE "public"."turno_programado" (
  "id"              integer                NOT NULL DEFAULT nextval('public.turno_programado_id_seq'::regclass),
  "numero"          integer                NOT NULL,
  "hora_inicio"     time without time zone NOT NULL,
  "hora_fin"        time without time zone NOT NULL,
  "id_programacion" integer                NOT NULL,
  CONSTRAINT "turno_programado_id_programacion_fkey" FOREIGN KEY (id_programacion) REFERENCES public.programacion_servicio(id),
  CONSTRAINT "turno_programado_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."turno_programado"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."turno_programado_id_seq" OWNED BY "public"."turno_programado"."id";

CREATE INDEX idx_turno_prog_idprog ON public.turno_programado USING btree (id_programacion);

REVOKE ALL ON TABLE "public"."turno_programado" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."turno_programado" TO "comedor_app";

REVOKE ALL ON TABLE "public"."turno_programado" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."turno_programado"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."turno_programado_id_seq" OWNER TO "comedor_app";
