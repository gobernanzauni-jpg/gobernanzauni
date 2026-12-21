import { describe, expect, it } from 'vitest';
import {
  aplicaEnFecha,
  calcularCabeceraNormales,
  calcularDiasSemana,
  calcularTotalFisico,
  editarRaciones,
  insertMatrixRaciones,
  normalizarNuevoPL,
  RacionesConflictError,
  toDiaAbreviatura,
  type SqlLike,
} from '../../modules/programacion/pl-redistribucion.js';
import {
  ESTADO_CONSUMIDO,
  ESTADO_DOBLETEADO,
  ESTADO_NO_REGISTRADO,
  ESTADO_PL_CONSUMIDO,
  ESTADO_SIN_CONSUMIR,
  procesarIngresoAlumno,
  procesarTicket,
  TicketAlreadyExistsError,
} from '../../modules/tickets/tickets.service.js';

function createMockSql(
  handler: (query: string, params: unknown[]) => unknown[],
): SqlLike {
  const fn = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = strings.join(' ? ');
    return Promise.resolve(handler(query, values));
  };
  const unsafe = (query: string, params: unknown[] = []) => {
    return Promise.resolve(handler(query, params));
  };
  const proxy = Object.assign(fn, { unsafe }) as unknown as SqlLike;
  return proxy;
}

describe('DiasSemanaUtils and Pase Libre header math', () => {
  it('maps YYYY-MM-DD dates to Spanish weekday abbreviations accurately', () => {
    expect(toDiaAbreviatura('2026-06-15')).toBe('LUN');
    expect(toDiaAbreviatura('2026-06-20')).toBe('SAB');
    expect(toDiaAbreviatura('2026-06-21')).toBe('DOM');

    expect(aplicaEnFecha('LUN,MIE,VIE', '2026-06-15')).toBe(true);
    expect(aplicaEnFecha('lun, mie', '2026-06-16')).toBe(false);
    expect(aplicaEnFecha('', '2026-06-15')).toBe(false);
    expect(aplicaEnFecha(null, '2026-06-15')).toBe(false);
  });

  it('normalizes dias_semana CSV or falls back to all seven days', () => {
    expect(calcularDiasSemana(null)).toBe('LUN,MAR,MIE,JUE,VIE,SAB,DOM');
    expect(calcularDiasSemana(' lun , mie, invalid ')).toBe('LUN,MIE');
  });

  it('preserves physical total when reserving PL within normal pool', () => {
    const total = calcularTotalFisico({
      racionesPresencial: 80,
      racionesVirtual: 20,
      racionesProgLibre: 10,
    });
    expect(total).toBe(110);

    const boundedPL = normalizarNuevoPL(110, 15, 12);
    expect(boundedPL).toBe(15);
    expect(normalizarNuevoPL(110, 5, 12)).toBe(12);

    expect(calcularCabeceraNormales(110, 15, 20)).toEqual({
      nuevoPresencial: 75,
      nuevoVirtual: 20,
    });
  });
});

describe('LRM distribution and editarRaciones floor preservation', () => {
  it('distributes full area x turno matrix with floor=1 against PL', async () => {
    const inserted: Array<{ area: number; turno: number; regP: number; regV: number; pl: number; prog: number }> = [];
    const mockSql = createMockSql((_q, params) => {
      inserted.push({
        area: Number(params[1]),
        turno: Number(params[2]),
        regP: Number(params[3]),
        regV: Number(params[4]),
        pl: Number(params[5]),
        prog: Number(params[6]),
      });
      return [];
    });

    await insertMatrixRaciones(
      1,
      10,
      4,
      [
        { id: 1, area: 'A1', capacidad: 50, activo: true },
        { id: 2, area: 'A2', capacidad: 50, activo: true },
      ],
      [
        { id: 11, numero: 1 },
        { id: 12, numero: 2 },
      ],
      new Map([[1, 3]]),
      mockSql,
    );

    expect(inserted).toHaveLength(4);
    const area1 = inserted.filter((r) => r.area === 1);
    // Area 1 got 5 P brutto -> [3, 2], minus 3 PL (j=1: -1->1, j=0: -2->1) => [1, 1] with floor=1
    expect(area1.map((r) => r.regP)).toEqual([1, 1]);
    expect(area1.map((r) => r.pl)).toEqual([2, 1]);
    expect(area1.every((r) => r.prog === r.regP + r.regV)).toBe(true);
  });

  it('rejects editarRaciones reduction below issued tickets floor', async () => {
    const mockSql = createMockSql((query) => {
      if (query.includes('FROM public.racion r')) {
        return [
          {
            id: 1,
            idArea: 1,
            idTurnoProgramado: 10,
            turnoNumero: 1,
            cantProgramado: 10,
            cantRegistroPresencial: 5,
            cantRegistroVirtual: 0,
            cantRecepcion: 0,
            cantPaseLibre: 0,
          },
        ];
      }
      return [];
    });

    await expect(editarRaciones(1, 2, 2, mockSql)).rejects.toBeInstanceOf(RacionesConflictError);
  });

  it('updates cant_programado preserving emitted ticket floors', async () => {
    const updates: Array<{ prog: number; regP: number; regV: number }> = [];
    const mockSql = createMockSql((query, params) => {
      if (query.includes('FROM public.racion r')) {
        return [
          {
            id: 1,
            idArea: 1,
            idTurnoProgramado: 10,
            turnoNumero: 1,
            cantProgramado: 10,
            cantRegistroPresencial: 5,
            cantRegistroVirtual: 1,
            cantRecepcion: 2,
            cantPaseLibre: 0,
          },
        ];
      }
      if (query.includes('UPDATE public.racion')) {
        updates.push({
          prog: Number(params[0]),
          regP: Number(params[1]),
          regV: Number(params[2]),
        });
      }
      return [];
    });

    await editarRaciones(1, 8, 2, mockSql);
    expect(updates).toEqual([{ prog: 10, regP: 5, regV: 1 }]);
  });
});

describe('Ticket entry & emission state transitions', () => {
  it('consumes a pending ticket (1 -> 2) in Caso 1 strict entry', async () => {
    const ops: string[] = [];
    let currentEstado = ESTADO_SIN_CONSUMIR;

    const mockSql = createMockSql((query, params) => {
      if (query.includes('FROM public.programacion_servicio ps')) {
        return [{ id: 100, idTipoServicio: 2, tipoServicioNombre: 'Almuerzo', fechaProgramacion: '2026-06-15', racionesPresencial: 50, racionesDisponLibre: 0 }];
      }
      if (query.includes('FROM public.area_recepcion')) return [{ id: 1, area: 'Area 1' }];
      if (query.includes('GREATEST(0, cant_programado + cant_pase_libre - cant_recepcion)')) return [{ total: 10 }];
      if (query.includes('FROM public.alumno a')) {
        return [{ id: 7, codAlumno: '20201234A', nombre: 'Ana', apellido: 'Perez', especialidad: 'CS', situacion: 'Regular', facultad: 'FC' }];
      }
      if (query.includes('FROM public.ticket_alumno t')) {
        return [{
          id: 55, idAlumno: 7, idProgramacion: 100, idArea: 1, areaNombre: 'Area 1',
          idEstado: currentEstado, estadoNombre: currentEstado === ESTADO_SIN_CONSUMIR ? 'Sin consumir' : 'Consumido',
          idTurnoProgramado: 20, turnoNumero: 1, modalidad: 'PRESENCIAL', fechaGeneracion: '2026-06-15 11:00:00',
        }];
      }
      if (query.includes('FROM public.sanciones s')) return [];
      if (query.includes('FROM public.pase_libre')) return [];
      if (query.includes('UPDATE public.ticket_alumno')) {
        currentEstado = Number(params[1]);
        ops.push(`ticket->${currentEstado}`);
        return [];
      }
      if (query.includes('INSERT INTO public.historial_ticket')) {
        ops.push(`hist->${params[1]}`);
        return [];
      }
      if (query.includes('UPDATE public.racion r')) {
        ops.push('reducirRaciones');
        return [{ id: 1 }];
      }
      return [];
    });

    const res = await procesarIngresoAlumno(
      {
        codigoAlumno: '20201234A',
        idProgramacion: 100,
        idArea: 1,
        permitirDobleteo: false,
        permitirSinTicket: false,
        turnoLimite: 2,
      },
      mockSql,
    );

    expect(res.codigo_ingreso).toBe(1);
    expect(res.mensaje).toBe('Ingreso Exitoso (Primer Consumo)');
    expect(ops).toEqual([`ticket->${ESTADO_CONSUMIDO}`, `hist->${ESTADO_CONSUMIDO}`, 'reducirRaciones']);
  });

  it('invalidates unconsumed VIRTUAL ticket in Caso 3 (Opcional ON) without incrementing rations', async () => {
    const ops: string[] = [];
    const mockSql = createMockSql((query) => {
      if (query.includes('FROM public.programacion_servicio ps')) {
        return [{ id: 100, idTipoServicio: 2, tipoServicioNombre: 'Almuerzo', fechaProgramacion: '2026-06-15', racionesPresencial: 50, racionesDisponLibre: 0 }];
      }
      if (query.includes('FROM public.area_recepcion')) return [{ id: 1, area: 'Area 1' }];
      if (query.includes('GREATEST(0, cant_programado + cant_pase_libre - cant_recepcion)')) return [{ total: 10 }];
      if (query.includes('FROM public.alumno a')) {
        return [{ id: 7, codAlumno: '20201234A', nombre: 'Ana', apellido: 'Perez', especialidad: 'CS', situacion: 'Regular', facultad: 'FC' }];
      }
      if (query.includes('FROM public.ticket_alumno t')) {
        if (query.includes('AND t.id_area =')) return [];
        return [{
          id: 55, idAlumno: 7, idProgramacion: 100, idArea: 2, areaNombre: 'Area 2',
          idEstado: ESTADO_SIN_CONSUMIR, estadoNombre: 'Sin consumir',
          idTurnoProgramado: 20, turnoNumero: 1, modalidad: 'VIRTUAL', fechaGeneracion: '2026-06-15 08:00:00',
        }];
      }
      if (query.includes('FROM public.sanciones s')) return [];
      if (query.includes('FROM public.pase_libre')) return [];
      if (query.includes('JOIN public.turno_programado tp')) return [{ cant_programado: 10, cant_pase_libre: 0, cant_recepcion: 0, tp_id: 20, numero: 1, hora_inicio: '12:00', hora_fin: '13:00' }];
      if (query.includes('UPDATE public.ticket_alumno SET id_estado')) {
        ops.push(`invalidate->${ESTADO_NO_REGISTRADO}`);
        return [];
      }
      if (query.includes('INSERT INTO public.historial_ticket')) {
        ops.push('hist');
        return [];
      }
      if (query.includes('UPDATE public.racion')) {
        ops.push('SHOULD_NOT_TOUCH_RACION');
        return [{ id: 1 }];
      }
      return [];
    });

    const res = await procesarIngresoAlumno(
      {
        codigoAlumno: '20201234A',
        idProgramacion: 100,
        idArea: 1,
        permitirDobleteo: false,
        permitirSinTicket: true,
        turnoLimite: 2,
      },
      mockSql,
    );

    expect(res.codigo_ingreso).toBe(0);
    expect(res.mensaje).toContain('Ticket virtual invalidado');
    expect(ops).toEqual([`invalidate->${ESTADO_NO_REGISTRADO}`, 'hist']);
  });

  it('allows PL claim in Caso 1 when no ticket exists and PL applies on date', async () => {
    const mockSql = createMockSql((query) => {
      if (query.includes('FROM public.programacion_servicio ps')) {
        return [{ id: 100, idTipoServicio: 2, tipoServicioNombre: 'Almuerzo', fechaProgramacion: '2026-06-15', racionesPresencial: 50, racionesDisponLibre: 3 }];
      }
      if (query.includes('FROM public.area_recepcion')) return [{ id: 1, area: 'Area 1' }];
      if (query.includes('GREATEST(0, cant_programado + cant_pase_libre - cant_recepcion)')) return [{ total: 10 }];
      if (query.includes('FROM public.alumno a')) {
        return [{ id: 8, codAlumno: '20219999B', nombre: 'Luis', apellido: 'Diaz', especialidad: 'CS', situacion: 'Regular', facultad: 'FC' }];
      }
      if (query.includes('FROM public.ticket_alumno t')) return [];
      if (query.includes('FROM public.sanciones s')) return [];
      if (query.includes('FROM public.pase_libre')) return [{ id: 9, idArea: 1, diasSemana: 'LUN,MAR' }];
      if (query.includes('FROM public.racion r')) return [{ cant_programado: 10, cant_pase_libre: 2, cant_recepcion: 0, tp_id: 20, numero: 1, hora_inicio: '12:00', hora_fin: '13:00' }];
      if (query.includes('INSERT INTO public.ticket_alumno')) return [{ id: 77 }];
      if (query.includes('UPDATE public.racion r')) return [{ id: 1 }];
      return [];
    });

    const res = await procesarIngresoAlumno(
      {
        codigoAlumno: '20219999B',
        idProgramacion: 100,
        idArea: 1,
        permitirDobleteo: false,
        permitirSinTicket: false,
        turnoLimite: 2,
      },
      mockSql,
    );

    expect(res.codigo_ingreso).toBe(3);
    expect(ESTADO_PL_CONSUMIDO).toBe(5);
    expect(ESTADO_DOBLETEADO).toBe(3);
  });

  it('throws TicketAlreadyExistsError on unique violation 23505 in procesarTicket', async () => {
    const mockSql = createMockSql((query) => {
      if (query.includes('FROM public.alumno a')) {
        return [{ id: 7, codAlumno: '20201234A', nombre: 'Ana', apellido: 'Perez', especialidad: 'CS', situacion: 'Regular', facultad: 'FC' }];
      }
      if (query.includes('FROM public.programacion_servicio ps')) {
        return [{ id: 100, idTipoServicio: 2, tipoServicioNombre: 'Almuerzo', fechaProgramacion: '2026-06-15', racionesPresencial: 50, racionesDisponLibre: 0 }];
      }
      if (query.includes('FROM public.area_recepcion')) return [{ id: 1, area: 'Area 1' }];
      if (query.includes('FROM public.sanciones s')) return [];
      if (query.includes('FROM public.ticket_alumno t')) return [];
      if (query.includes('FROM public.pase_libre')) return [];
      if (query.includes('FROM public.racion r')) {
        return [{ id: 1, idTurno: 20, turnoNum: 1, cantRecep: 0, cantProg: 10, cantPL: 0 }];
      }
      if (query.includes('UPDATE public.racion')) return [{ idTurno: 20 }];
      if (query.includes('INSERT INTO public.ticket_alumno')) {
        throw Object.assign(new Error('duplicate key'), { code: '23505' });
      }
      return [];
    });

    await expect(
      procesarTicket(
        { codigo: '20201234A', area: 1, servicioId: 2, fecha: '2026-06-15' },
        { omitirValidacionHorario: true },
        mockSql,
      ),
    ).rejects.toBeInstanceOf(TicketAlreadyExistsError);
  });
});
