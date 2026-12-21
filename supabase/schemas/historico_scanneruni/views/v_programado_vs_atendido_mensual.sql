CREATE VIEW "historico_scanneruni"."v_programado_vs_atendido_mensual" AS  SELECT (EXTRACT(year FROM p.fecha))::integer AS anio,
    (EXTRACT(month FROM p.fecha))::integer AS mes,
    ts.nombre AS servicio,
    count(*) AS dias_programados,
    sum(p.raciones_programadas) AS raciones_programadas,
    sum(p.total_inscritos) AS total_inscritos,
    sum(p.total_consumidos) AS total_consumidos,
    sum(p.total_dobleteos) AS total_dobleteos,
    round((((sum(p.total_consumidos))::numeric * 100.0) / (NULLIF(sum(p.total_inscritos), 0))::numeric), 2) AS tasa_asistencia_pct
   FROM (historico_scanneruni.programacion_diaria p
     JOIN public.tipo_servicio ts ON ((ts.id = p.id_tipo_servicio)))
  GROUP BY ((EXTRACT(year FROM p.fecha))::integer), ((EXTRACT(month FROM p.fecha))::integer), ts.id, ts.nombre
  ORDER BY ((EXTRACT(year FROM p.fecha))::integer), ((EXTRACT(month FROM p.fecha))::integer), ts.id;

ALTER VIEW "historico_scanneruni"."v_programado_vs_atendido_mensual" OWNER TO "comedor_app";
