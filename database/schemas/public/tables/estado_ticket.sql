CREATE TABLE "public"."estado_ticket" (
  "id"     integer               NOT NULL DEFAULT nextval('public.estado_ticket_id_seq'::regclass),
  "estado" character varying(50) NOT NULL,
  CONSTRAINT "estado_ticket_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."estado_ticket"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."estado_ticket_id_seq" OWNED BY "public"."estado_ticket"."id";

REVOKE ALL ON TABLE "public"."estado_ticket" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."estado_ticket" TO "comedor_app";

REVOKE ALL ON TABLE "public"."estado_ticket" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."estado_ticket"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."estado_ticket_id_seq" OWNER TO "comedor_app";
