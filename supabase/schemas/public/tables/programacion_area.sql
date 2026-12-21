CREATE TABLE "public"."programacion_area" (
  "id_programacion" integer NOT NULL,
  "id_area"         integer NOT NULL,
  CONSTRAINT "programacion_area_id_area_fkey" FOREIGN KEY (id_area) REFERENCES public.area_recepcion(id),
  CONSTRAINT "programacion_area_pkey" PRIMARY KEY (id_programacion, id_area),
  CONSTRAINT "programacion_area_id_programacion_fkey" FOREIGN KEY (id_programacion) REFERENCES public.programacion_servicio(id)
);

ALTER TABLE "public"."programacion_area"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."programacion_area" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."programacion_area" TO "comedor_app";

REVOKE ALL ON TABLE "public"."programacion_area" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."programacion_area"
  OWNER TO "comedor_app";
