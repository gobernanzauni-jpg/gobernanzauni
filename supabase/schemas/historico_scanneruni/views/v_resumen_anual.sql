CREATE VIEW "historico_scanneruni"."v_resumen_anual" AS  SELECT (EXTRACT(year FROM fecha))::integer AS anio,
    count(DISTINCT fecha) AS dias_atendidos,
    sum(raciones_programadas) AS raciones_programadas,
    sum(total_inscritos) AS total_inscritos,
    sum(total_consumidos) AS total_consumidos,
    sum(total_no_consumidos) AS total_no_consumidos,
    sum(total_dobleteos) AS total_dobleteos,
    round((((sum(total_consumidos))::numeric * 100.0) / (NULLIF(sum(total_inscritos), 0))::numeric), 2) AS tasa_asistencia_pct
   FROM historico_scanneruni.programacion_diaria p
  GROUP BY ((EXTRACT(year FROM fecha))::integer)
  ORDER BY ((EXTRACT(year FROM fecha))::integer);

ALTER VIEW "historico_scanneruni"."v_resumen_anual" OWNER TO "comedor_app";
