CREATE TABLE "historico_scanneruni"."resumen_padron_adicional" (
  "categoria"       character varying(40)  NOT NULL,
  "fuente_dbf"      character varying(40)  NOT NULL,
  "total_registros" integer                NOT NULL,
  "masculino"       integer                NOT NULL DEFAULT 0,
  "femenino"        integer                NOT NULL DEFAULT 0,
  "habilitados"     integer                NOT NULL DEFAULT 0,
  "observacion"     character varying(200) NOT NULL,
  CONSTRAINT "resumen_padron_adicional_pkey" PRIMARY KEY (categoria)
);

ALTER TABLE "historico_scanneruni"."resumen_padron_adicional"
  OWNER TO "comedor_app";
