CREATE TABLE "public"."alumno" (
  "id"              integer                NOT NULL DEFAULT nextval('public.alumno_id_seq'::regclass),
  "cod_alumno"      character varying(9)   NOT NULL,
  "nombre"          character varying(100) NOT NULL,
  "apellido"        character varying(100) NOT NULL,
  "id_facultad"     integer                NOT NULL,
  "id_situacion"    integer                NOT NULL,
  "id_especialidad" integer                NOT NULL,
  "creditos"        integer,
  "sexo"            character varying(10),
  "google_email"    character varying(100),
  "current_token"   text,
  "expo_push_token" text,
  CONSTRAINT "alumno_cod_alumno_key" UNIQUE (cod_alumno),
  CONSTRAINT "alumno_google_email_key" UNIQUE (google_email),
  CONSTRAINT "alumno_pkey" PRIMARY KEY (id),
  CONSTRAINT "alumno_sexo_check" CHECK (((sexo)::text = ANY (ARRAY[('Masculino'::character varying)::text, ('Femenino'::character varying)::text]))),
  CONSTRAINT "alumno_id_especialidad_fkey" FOREIGN KEY (id_especialidad) REFERENCES public.especialidad(id),
  CONSTRAINT "alumno_id_facultad_fkey" FOREIGN KEY (id_facultad) REFERENCES public.facultad(id),
  CONSTRAINT "alumno_id_situacion_fkey" FOREIGN KEY (id_situacion) REFERENCES public.situacion_alumno(id)
);

ALTER TABLE "public"."alumno"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."alumno_id_seq" OWNED BY "public"."alumno"."id";

CREATE INDEX idx_alumno_google_email ON public.alumno USING btree (google_email);

REVOKE ALL ON TABLE "public"."alumno" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."alumno" TO "comedor_app";

REVOKE ALL ON TABLE "public"."alumno" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."alumno"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."alumno_id_seq" OWNER TO "comedor_app";
