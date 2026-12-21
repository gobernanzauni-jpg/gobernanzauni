CREATE TABLE "public"."config_emision_ticket" (
  "id"                  integer                NOT NULL DEFAULT nextval('public.config_emision_ticket_id_seq'::regclass),
  "hora_inicio_emision" time without time zone NOT NULL,
  "hora_fin_emision"    time without time zone NOT NULL,
  "activo"              boolean                NOT NULL DEFAULT true,
  "modalidad"           character varying(10)  NOT NULL,
  "id_tipo_servicio"    integer                NOT NULL,
  CONSTRAINT "config_emision_ticket_id_tipo_servicio_modalidad_key" UNIQUE (id_tipo_servicio, modalidad),
  CONSTRAINT "config_emision_ticket_modalidad_check" CHECK (((modalidad)::text = ANY (ARRAY[('PRESENCIAL'::character varying)::text, ('VIRTUAL'::character varying)::text]))),
  CONSTRAINT "config_emision_ticket_pkey" PRIMARY KEY (id),
  CONSTRAINT "config_emision_ticket_id_tipo_servicio_fkey" FOREIGN KEY (id_tipo_servicio) REFERENCES public.tipo_servicio(id)
);

ALTER TABLE "public"."config_emision_ticket"
  ENABLE ROW LEVEL SECURITY;

ALTER SEQUENCE "public"."config_emision_ticket_id_seq" OWNED BY "public"."config_emision_ticket"."id";

REVOKE ALL ON TABLE "public"."config_emision_ticket" FROM "comedor_app";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."config_emision_ticket" TO "comedor_app";

REVOKE ALL ON TABLE "public"."config_emision_ticket" FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."config_emision_ticket"
  OWNER TO "comedor_app";

ALTER SEQUENCE "public"."config_emision_ticket_id_seq" OWNER TO "comedor_app";
