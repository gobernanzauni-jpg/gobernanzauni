CREATE TABLE "public"."programacion_servicio" (
  "id"                    integer                     NOT NULL DEFAULT nextval('public.programacion_servicio_id_seq'::regclass),
  "raciones_presencial"   integer                     NOT NULL,
  "raciones_prog_libre"   integer                     NOT NULL,
  "raciones_dispon_libre" integer                     NOT NULL,
  "raciones_virtual"      integer                     NOT NULL,
  "fecha_programacion"    date                        NOT NULL,
  "fecha_creacion"        timestamp without time zone NOT NULL,
  "id_tipo_servicio"      integer                     NOT NULL,
  "id_menu"               integer,
  CONSTRAINT "programacion_servicio_id_menu_fkey" FOREIGN KEY (id_menu) REFERENCES public.menu_diario(id),
  CONSTRAINT "programacion_servicio_pkey" PRIMARY KEY (id),
  CONSTRAINT "programacion_servicio_id_tipo_servicio_fkey" FOREIGN KEY (id_tipo_servicio) REFERENCES public.tipo_servicio(id)
);

ALTER TABLE "public"."programacion_servicio"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."programacion_servicio_id_seq" OWNED BY "public"."programacion_servicio"."id";

CREATE INDEX idx_prog_fecha_serv ON public.programacion_servicio USING btree (fecha_programacion, id_tipo_servicio);

REVOKE ALL ON TABLE "public"."programacion_servicio" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."programacion_servicio" TO "comedor_app";

REVOKE ALL ON TABLE "public"."programacion_servicio" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."programacion_servicio"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."programacion_servicio_id_seq" OWNER TO "comedor_app";
