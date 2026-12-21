CREATE SEQUENCE "public"."programacion_servicio_id_seq" AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 NO CYCLE;

REVOKE ALL ON SEQUENCE "public"."programacion_servicio_id_seq" FROM "comedor_app";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."programacion_servicio_id_seq" TO "comedor_app";

REVOKE ALL ON SEQUENCE "public"."programacion_servicio_id_seq" FROM "anon", "authenticated", "service_role";
