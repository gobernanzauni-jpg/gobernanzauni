CREATE TABLE "public"."ticket_alumno" (
  "id"                  integer                     NOT NULL DEFAULT nextval('public.ticket_alumno_id_seq'::regclass),
  "fecha_generacion"    timestamp without time zone NOT NULL,
  "modalidad"           character varying(10)       NOT NULL,
  "id_alumno"           integer                     NOT NULL,
  "id_programacion"     integer                     NOT NULL,
  "id_area"             integer                     NOT NULL,
  "id_estado"           integer                     NOT NULL,
  "id_turno_programado" integer                     NOT NULL,
  CONSTRAINT "ticket_alumno_alumno_programacion_unique" UNIQUE (id_alumno, id_programacion),
  CONSTRAINT "ticket_alumno_id_alumno_fkey" FOREIGN KEY (id_alumno) REFERENCES public.alumno(id),
  CONSTRAINT "ticket_alumno_id_area_fkey" FOREIGN KEY (id_area) REFERENCES public.area_recepcion(id),
  CONSTRAINT "ticket_alumno_id_estado_fkey" FOREIGN KEY (id_estado) REFERENCES public.estado_ticket(id),
  CONSTRAINT "ticket_alumno_id_programacion_fkey" FOREIGN KEY (id_programacion) REFERENCES public.programacion_servicio(id),
  CONSTRAINT "ticket_alumno_modalidad_check" CHECK (((modalidad)::text = ANY (ARRAY[('PRESENCIAL'::character varying)::text, ('VIRTUAL'::character varying)::text]))),
  CONSTRAINT "ticket_alumno_pkey" PRIMARY KEY (id),
  CONSTRAINT "ticket_alumno_id_turno_programado_fkey" FOREIGN KEY (id_turno_programado) REFERENCES public.turno_programado(id)
);

ALTER TABLE "public"."ticket_alumno"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."ticket_alumno_id_seq" OWNED BY "public"."ticket_alumno"."id";

CREATE INDEX idx_ticket_alumno_modalidad_estado ON public.ticket_alumno USING btree (id_alumno, modalidad, id_estado);

CREATE INDEX idx_ticket_prog_estado_alumno ON public.ticket_alumno USING btree (id_programacion, id_estado, id_alumno);

REVOKE ALL ON TABLE "public"."ticket_alumno" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."ticket_alumno" TO "comedor_app";

REVOKE ALL ON TABLE "public"."ticket_alumno" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."ticket_alumno"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."ticket_alumno_id_seq" OWNER TO "comedor_app";
