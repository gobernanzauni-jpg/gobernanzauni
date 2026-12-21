CREATE TABLE "public"."pase_libre" (
  "id"               integer                     NOT NULL DEFAULT nextval('public.pase_libre_id_seq'::regclass),
  "cod_alumno"       character varying(9)        NOT NULL,
  "motivo"           character varying(100)      NOT NULL,
  "fecha_pase_libre" timestamp without time zone NOT NULL,
  "dias_semana"      character varying(30)       DEFAULT NULL::character varying,
  "id_area"          integer                     NOT NULL,
  "id_tipo_servicio" integer                     NOT NULL,
  CONSTRAINT "pase_libre_cod_alumno_fkey" FOREIGN KEY (cod_alumno) REFERENCES public.alumno(cod_alumno),
  CONSTRAINT "pase_libre_id_area_fkey" FOREIGN KEY (id_area) REFERENCES public.area_recepcion(id),
  CONSTRAINT "pase_libre_pkey" PRIMARY KEY (id),
  CONSTRAINT "pase_libre_id_tipo_servicio_fkey" FOREIGN KEY (id_tipo_servicio) REFERENCES public.tipo_servicio(id)
);

ALTER TABLE "public"."pase_libre"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."pase_libre_id_seq" OWNED BY "public"."pase_libre"."id";

CREATE INDEX idx_pase_libre_alumno_servicio ON public.pase_libre USING btree (cod_alumno, id_tipo_servicio);

REVOKE ALL ON TABLE "public"."pase_libre" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."pase_libre" TO "comedor_app";

REVOKE ALL ON TABLE "public"."pase_libre" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."pase_libre"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."pase_libre_id_seq" OWNER TO "comedor_app";
