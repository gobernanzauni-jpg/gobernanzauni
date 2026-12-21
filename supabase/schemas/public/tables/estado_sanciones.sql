CREATE TABLE "public"."estado_sanciones" (
  "id"     integer               NOT NULL DEFAULT nextval('public.estado_sanciones_id_seq'::regclass),
  "estado" character varying(50) NOT NULL,
  CONSTRAINT "estado_sanciones_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."estado_sanciones"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."estado_sanciones_id_seq" OWNED BY "public"."estado_sanciones"."id";

REVOKE ALL ON TABLE "public"."estado_sanciones" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."estado_sanciones" TO "comedor_app";

REVOKE ALL ON TABLE "public"."estado_sanciones" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."estado_sanciones"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."estado_sanciones_id_seq" OWNER TO "comedor_app";
