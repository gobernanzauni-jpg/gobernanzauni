CREATE TABLE "public"."facultad" (
  "id"          integer                NOT NULL DEFAULT nextval('public.facultad_id_seq'::regclass),
  "nombre"      character varying(255) NOT NULL,
  "abreviatura" character varying(255) NOT NULL,
  "codigo"      character varying(255) NOT NULL,
  CONSTRAINT "facultad_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."facultad"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."facultad_id_seq" OWNED BY "public"."facultad"."id";

REVOKE ALL ON TABLE "public"."facultad" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."facultad" TO "comedor_app";

REVOKE ALL ON TABLE "public"."facultad" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."facultad"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."facultad_id_seq" OWNER TO "comedor_app";
