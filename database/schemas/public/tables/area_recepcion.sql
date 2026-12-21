CREATE TABLE "public"."area_recepcion" (
  "id"        integer               NOT NULL DEFAULT nextval('public.area_recepcion_id_seq'::regclass),
  "area"      character varying(50) NOT NULL,
  "capacidad" integer,
  "activo"    boolean               DEFAULT true,
  CONSTRAINT "area_recepcion_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."area_recepcion"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."area_recepcion_id_seq" OWNED BY "public"."area_recepcion"."id";

CREATE UNIQUE INDEX idx_area_nombre_unico_activo ON public.area_recepcion USING btree (area)
  WHERE (activo = true);

REVOKE ALL ON TABLE "public"."area_recepcion" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."area_recepcion" TO "comedor_app";

REVOKE ALL ON TABLE "public"."area_recepcion" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."area_recepcion"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."area_recepcion_id_seq" OWNER TO "comedor_app";
