CREATE TABLE "public"."especialidad" (
  "id"           integer                NOT NULL DEFAULT nextval('public.especialidad_id_seq'::regclass),
  "especialidad" character varying(500) NOT NULL,
  "codigo"       character varying(10)  NOT NULL,
  "id_facultad"  integer                NOT NULL,
  CONSTRAINT "especialidad_pkey" PRIMARY KEY (id),
  CONSTRAINT "especialidad_id_facultad_fkey" FOREIGN KEY (id_facultad) REFERENCES public.facultad(id)
);

ALTER TABLE "public"."especialidad"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."especialidad_id_seq" OWNED BY "public"."especialidad"."id";

REVOKE ALL ON TABLE "public"."especialidad" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."especialidad" TO "comedor_app";

REVOKE ALL ON TABLE "public"."especialidad" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."especialidad"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."especialidad_id_seq" OWNER TO "comedor_app";
