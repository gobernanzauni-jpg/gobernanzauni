CREATE TABLE "historico_scanneruni"."tarifa_modalidad" (
  "estado_codigo"    character varying(4)  NOT NULL,
  "descripcion"      character varying(50) NOT NULL,
  "id_tipo_servicio" integer               NOT NULL,
  "precio_soles"     numeric(10,2)         NOT NULL,
  CONSTRAINT "tarifa_modalidad_pkey" PRIMARY KEY (estado_codigo, id_tipo_servicio),
  CONSTRAINT "tarifa_modalidad_id_tipo_servicio_fkey" FOREIGN KEY (id_tipo_servicio) REFERENCES public.tipo_servicio(id)
);

ALTER TABLE "historico_scanneruni"."tarifa_modalidad"
  OWNER TO "comedor_app";
