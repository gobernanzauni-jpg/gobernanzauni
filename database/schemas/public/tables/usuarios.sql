CREATE TABLE "public"."usuarios" (
  "id"                     bigint                      NOT NULL DEFAULT nextval('public.usuarios_id_seq'::regclass),
  "nombre"                 character varying(100)      NOT NULL,
  "apellido"               character varying(100)      NOT NULL,
  "username"               character varying(100)      NOT NULL,
  "password"               character varying(255)      NOT NULL,
  "rol"                    character varying(20)       NOT NULL,
  "contrasena_por_defecto" boolean                     NOT NULL DEFAULT true,
  "current_token"          text,
  "token_expira_en"        timestamp without time zone,
  CONSTRAINT "usuarios_pkey" PRIMARY KEY (id),
  CONSTRAINT "usuarios_username_key" UNIQUE (username)
);

ALTER TABLE "public"."usuarios"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."usuarios_id_seq" OWNED BY "public"."usuarios"."id";

REVOKE ALL ON TABLE "public"."usuarios" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."usuarios" TO "comedor_app";

REVOKE ALL ON TABLE "public"."usuarios" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."usuarios"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."usuarios_id_seq" OWNER TO "comedor_app";
