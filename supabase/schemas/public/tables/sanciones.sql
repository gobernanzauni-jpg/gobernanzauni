CREATE TABLE "public"."sanciones" (
  "id"            integer                NOT NULL DEFAULT nextval('public.sanciones_id_seq'::regclass),
  "fecha_inicial" date                   NOT NULL,
  "fecha_final"   date                   NOT NULL,
  "descripcion"   character varying(300) NOT NULL,
  "cod_alumno"    character varying(9)   NOT NULL,
  "id_estado"     integer                NOT NULL,
  CONSTRAINT "sanciones_cod_alumno_fkey" FOREIGN KEY (cod_alumno) REFERENCES public.alumno(cod_alumno),
  CONSTRAINT "sanciones_id_estado_fkey" FOREIGN KEY (id_estado) REFERENCES public.estado_sanciones(id),
  CONSTRAINT "sanciones_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."sanciones"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."sanciones_id_seq" OWNED BY "public"."sanciones"."id";

REVOKE ALL ON TABLE "public"."sanciones" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."sanciones" TO "comedor_app";

REVOKE ALL ON TABLE "public"."sanciones" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."sanciones"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."sanciones_id_seq" OWNER TO "comedor_app";
