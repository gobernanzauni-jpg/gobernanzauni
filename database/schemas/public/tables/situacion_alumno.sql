CREATE TABLE "public"."situacion_alumno" (
  "id"        integer               NOT NULL DEFAULT nextval('public.situacion_alumno_id_seq'::regclass),
  "situacion" character varying(50) NOT NULL,
  CONSTRAINT "situacion_alumno_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."situacion_alumno"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."situacion_alumno_id_seq" OWNED BY "public"."situacion_alumno"."id";

REVOKE ALL ON TABLE "public"."situacion_alumno" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."situacion_alumno" TO "comedor_app";

REVOKE ALL ON TABLE "public"."situacion_alumno" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."situacion_alumno"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."situacion_alumno_id_seq" OWNER TO "comedor_app";
