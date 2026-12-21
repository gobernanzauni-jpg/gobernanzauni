CREATE TABLE "public"."menu_diario" (
  "id"            integer                NOT NULL DEFAULT nextval('public.menu_diario_id_seq'::regclass),
  "nombre_plato"  character varying(200) NOT NULL,
  "energia"       double precision       NOT NULL,
  "proteinas"     double precision       NOT NULL,
  "lipidos"       double precision       NOT NULL,
  "carbohidratos" double precision       NOT NULL,
  CONSTRAINT "menu_diario_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."menu_diario"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."menu_diario_id_seq" OWNED BY "public"."menu_diario"."id";

REVOKE ALL ON TABLE "public"."menu_diario" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."menu_diario" TO "comedor_app";

REVOKE ALL ON TABLE "public"."menu_diario" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."menu_diario"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."menu_diario_id_seq" OWNER TO "comedor_app";
