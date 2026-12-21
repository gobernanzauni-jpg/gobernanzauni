CREATE TABLE "public"."tipo_servicio" (
  "id"     integer               NOT NULL DEFAULT nextval('public.tipo_servicio_id_seq'::regclass),
  "nombre" character varying(50) NOT NULL,
  CONSTRAINT "tipo_servicio_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."tipo_servicio"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."tipo_servicio_id_seq" OWNED BY "public"."tipo_servicio"."id";

REVOKE ALL ON TABLE "public"."tipo_servicio" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."tipo_servicio" TO "comedor_app";

REVOKE ALL ON TABLE "public"."tipo_servicio" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."tipo_servicio"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."tipo_servicio_id_seq" OWNER TO "comedor_app";
