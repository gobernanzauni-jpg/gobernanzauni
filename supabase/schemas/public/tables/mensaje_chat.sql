CREATE TABLE "public"."mensaje_chat" (
  "id"          bigint                      NOT NULL DEFAULT nextval('public.mensaje_chat_id_seq'::regclass),
  "mensaje"     character varying(500)      NOT NULL,
  "fecha_envio" timestamp without time zone NOT NULL DEFAULT now(),
  "id_usuario"  bigint                      NOT NULL,
  CONSTRAINT "mensaje_chat_pkey" PRIMARY KEY (id),
  CONSTRAINT "mensaje_chat_id_usuario_fkey" FOREIGN KEY (id_usuario) REFERENCES public.usuarios(id)
);

ALTER TABLE "public"."mensaje_chat"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."mensaje_chat_id_seq" OWNED BY "public"."mensaje_chat"."id";

REVOKE ALL ON TABLE "public"."mensaje_chat" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."mensaje_chat" TO "comedor_app";

REVOKE ALL ON TABLE "public"."mensaje_chat" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."mensaje_chat"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."mensaje_chat_id_seq" OWNER TO "comedor_app";
