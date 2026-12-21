CREATE TABLE "public"."turno" (
  "id"               integer                NOT NULL DEFAULT nextval('public.turno_id_seq'::regclass),
  "numero"           integer                NOT NULL,
  "hora_inicio"      time without time zone NOT NULL,
  "hora_fin"         time without time zone NOT NULL,
  "id_tipo_servicio" integer                NOT NULL,
  CONSTRAINT "turno_id_tipo_servicio_fkey" FOREIGN KEY (id_tipo_servicio) REFERENCES public.tipo_servicio(id),
  CONSTRAINT "turno_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."turno"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."turno_id_seq" OWNED BY "public"."turno"."id";

REVOKE ALL ON TABLE "public"."turno" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."turno" TO "comedor_app";

REVOKE ALL ON TABLE "public"."turno" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."turno"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."turno_id_seq" OWNER TO "comedor_app";
