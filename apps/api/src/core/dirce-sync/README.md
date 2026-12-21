# Sincronización diaria DIRCE
Interfaz DirceProvider con dos adaptadores intercambiables:
- ExcelRosterAdapter (hoy)
- DirceApiAdapter (cuando OTI/DIRCE entregue credenciales)
Ejecutar 1 vez al día (ej. 03:00 AM America/Lima) con validación/circuit breaker antes de actualizar core.student_condition y recalcular core.module_eligibility.
