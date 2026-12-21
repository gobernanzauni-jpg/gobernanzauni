CREATE TABLE "public"."historial_ticket" (
  "id"               integer                     NOT NULL DEFAULT nextval('public.historial_ticket_id_seq'::regclass),
  "fecha_generacion" timestamp without time zone NOT NULL,
  "id_ticket"        integer                     NOT NULL,
  "id_estado"        integer                     NOT NULL,
  "id_area"          integer,
  CONSTRAINT "fkpxlahm8v5cvdxvd6iu12aigsn" FOREIGN KEY (id_area) REFERENCES public.area_recepcion(id),
  CONSTRAINT "historial_ticket_id_estado_fkey" FOREIGN KEY (id_estado) REFERENCES public.estado_ticket(id),
  CONSTRAINT "historial_ticket_pkey" PRIMARY KEY (id),
  CONSTRAINT "historial_ticket_id_ticket_fkey" FOREIGN KEY (id_ticket) REFERENCES public.ticket_alumno(id)
);

ALTER TABLE "public"."historial_ticket"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."historial_ticket_id_seq" OWNED BY "public"."historial_ticket"."id";

CREATE INDEX idx_hist_fecha_gen ON public.historial_ticket USING btree (fecha_generacion);

CREATE INDEX idx_historial_ticket_estado ON public.historial_ticket USING btree (id_estado);

CREATE INDEX idx_historial_ticket_id ON public.historial_ticket USING btree (id_ticket);

REVOKE ALL ON TABLE "public"."historial_ticket" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."historial_ticket" TO "comedor_app";

REVOKE ALL ON TABLE "public"."historial_ticket" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."historial_ticket"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."historial_ticket_id_seq" OWNER TO "comedor_app";
