import {
  bigint,
  boolean,
  date,
  doublePrecision,
  integer,
  pgTable,
  primaryKey,
  serial,
  bigserial,
  text,
  time,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';

export const tipoServicio = pgTable('tipo_servicio', {
  id: serial('id').primaryKey(),
  nombre: varchar('nombre').notNull(),
});

export const areaRecepcion = pgTable('area_recepcion', {
  id: serial('id').primaryKey(),
  area: varchar('area').notNull(),
  capacidad: integer('capacidad'),
  activo: boolean('activo').default(true),
});

export const facultad = pgTable('facultad', {
  id: serial('id').primaryKey(),
  nombre: varchar('nombre').notNull(),
  abreviatura: varchar('abreviatura').notNull(),
  codigo: varchar('codigo').notNull(),
});

export const especialidad = pgTable('especialidad', {
  id: serial('id').primaryKey(),
  especialidad: varchar('especialidad').notNull(),
  codigo: varchar('codigo').notNull(),
  idFacultad: integer('id_facultad')
    .notNull()
    .references(() => facultad.id),
});

export const situacionAlumno = pgTable('situacion_alumno', {
  id: serial('id').primaryKey(),
  situacion: varchar('situacion').notNull(),
});

export const alumno = pgTable('alumno', {
  id: serial('id').primaryKey(),
  codAlumno: varchar('cod_alumno').notNull().unique(),
  nombre: varchar('nombre').notNull(),
  apellido: varchar('apellido').notNull(),
  idFacultad: integer('id_facultad')
    .notNull()
    .references(() => facultad.id),
  idSituacion: integer('id_situacion')
    .notNull()
    .references(() => situacionAlumno.id),
  idEspecialidad: integer('id_especialidad')
    .notNull()
    .references(() => especialidad.id),
  creditos: integer('creditos'),
  sexo: varchar('sexo'),
  googleEmail: varchar('google_email').unique(),
  currentToken: text('current_token'),
  expoPushToken: text('expo_push_token'),
});

export const configEmisionTicket = pgTable('config_emision_ticket', {
  id: serial('id').primaryKey(),
  horaInicioEmision: time('hora_inicio_emision').notNull(),
  horaFinEmision: time('hora_fin_emision').notNull(),
  activo: boolean('activo').notNull().default(true),
  modalidad: varchar('modalidad').notNull(),
  idTipoServicio: integer('id_tipo_servicio')
    .notNull()
    .references(() => tipoServicio.id),
});

export const estadoSanciones = pgTable('estado_sanciones', {
  id: serial('id').primaryKey(),
  estado: varchar('estado').notNull(),
});

export const sanciones = pgTable('sanciones', {
  id: serial('id').primaryKey(),
  fechaInicial: date('fecha_inicial').notNull(),
  fechaFinal: date('fecha_final').notNull(),
  descripcion: varchar('descripcion').notNull(),
  codAlumno: varchar('cod_alumno')
    .notNull()
    .references(() => alumno.codAlumno),
  idEstado: integer('id_estado')
    .notNull()
    .references(() => estadoSanciones.id),
});

export const estadoTicket = pgTable('estado_ticket', {
  id: serial('id').primaryKey(),
  estado: varchar('estado').notNull(),
});

export const menuDiario = pgTable('menu_diario', {
  id: serial('id').primaryKey(),
  nombrePlato: varchar('nombre_plato').notNull(),
  energia: doublePrecision('energia').notNull(),
  proteinas: doublePrecision('proteinas').notNull(),
  lipidos: doublePrecision('lipidos').notNull(),
  carbohidratos: doublePrecision('carbohidratos').notNull(),
});

export const programacionServicio = pgTable('programacion_servicio', {
  id: serial('id').primaryKey(),
  racionesPresencial: integer('raciones_presencial').notNull(),
  racionesProgLibre: integer('raciones_prog_libre').notNull(),
  racionesDisponLibre: integer('raciones_dispon_libre').notNull(),
  racionesVirtual: integer('raciones_virtual').notNull(),
  fechaProgramacion: date('fecha_programacion').notNull(),
  fechaCreacion: timestamp('fecha_creacion', { mode: 'string' }).notNull(),
  idTipoServicio: integer('id_tipo_servicio')
    .notNull()
    .references(() => tipoServicio.id),
  idMenu: integer('id_menu').references(() => menuDiario.id),
});

export const programacionArea = pgTable(
  'programacion_area',
  {
    idProgramacion: integer('id_programacion')
      .notNull()
      .references(() => programacionServicio.id),
    idArea: integer('id_area')
      .notNull()
      .references(() => areaRecepcion.id),
  },
  (table) => [primaryKey({ columns: [table.idProgramacion, table.idArea] })],
);

export const turno = pgTable('turno', {
  id: serial('id').primaryKey(),
  numero: integer('numero').notNull(),
  horaInicio: time('hora_inicio').notNull(),
  horaFin: time('hora_fin').notNull(),
  idTipoServicio: integer('id_tipo_servicio')
    .notNull()
    .references(() => tipoServicio.id),
});

export const turnoProgramado = pgTable('turno_programado', {
  id: serial('id').primaryKey(),
  numero: integer('numero').notNull(),
  horaInicio: time('hora_inicio').notNull(),
  horaFin: time('hora_fin').notNull(),
  idProgramacion: integer('id_programacion')
    .notNull()
    .references(() => programacionServicio.id),
});

export const racion = pgTable('racion', {
  id: serial('id').primaryKey(),
  cantProgramado: integer('cant_programado').notNull(),
  cantRegistroPresencial: integer('cant_registro_presencial').notNull(),
  cantRegistroVirtual: integer('cant_registro_virtual').notNull(),
  cantRecepcion: integer('cant_recepcion').notNull(),
  cantPaseLibre: integer('cant_pase_libre').notNull(),
  idArea: integer('id_area')
    .notNull()
    .references(() => areaRecepcion.id),
  idProgramacion: integer('id_programacion')
    .notNull()
    .references(() => programacionServicio.id),
  idTurnoProgramado: integer('id_turno_programado')
    .notNull()
    .references(() => turnoProgramado.id),
});

export const ticketAlumno = pgTable('ticket_alumno', {
  id: serial('id').primaryKey(),
  fechaGeneracion: timestamp('fecha_generacion', { mode: 'string' }).notNull(),
  modalidad: varchar('modalidad').notNull(),
  idAlumno: integer('id_alumno')
    .notNull()
    .references(() => alumno.id),
  idProgramacion: integer('id_programacion')
    .notNull()
    .references(() => programacionServicio.id),
  idArea: integer('id_area')
    .notNull()
    .references(() => areaRecepcion.id),
  idEstado: integer('id_estado')
    .notNull()
    .references(() => estadoTicket.id),
  idTurnoProgramado: integer('id_turno_programado')
    .notNull()
    .references(() => turnoProgramado.id),
});

export const historialTicket = pgTable('historial_ticket', {
  id: serial('id').primaryKey(),
  fechaGeneracion: timestamp('fecha_generacion', { mode: 'string' }).notNull(),
  idTicket: integer('id_ticket')
    .notNull()
    .references(() => ticketAlumno.id),
  idEstado: integer('id_estado')
    .notNull()
    .references(() => estadoTicket.id),
  idArea: integer('id_area').references(() => areaRecepcion.id),
});

export const paseLibre = pgTable('pase_libre', {
  id: serial('id').primaryKey(),
  codAlumno: varchar('cod_alumno')
    .notNull()
    .references(() => alumno.codAlumno),
  motivo: varchar('motivo').notNull(),
  fechaPaseLibre: timestamp('fecha_pase_libre', { mode: 'string' }).notNull(),
  diasSemana: varchar('dias_semana'),
  idArea: integer('id_area')
    .notNull()
    .references(() => areaRecepcion.id),
  idTipoServicio: integer('id_tipo_servicio')
    .notNull()
    .references(() => tipoServicio.id),
});

export const usuarios = pgTable('usuarios', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  nombre: varchar('nombre').notNull(),
  apellido: varchar('apellido').notNull(),
  username: varchar('username').notNull().unique(),
  password: varchar('password').notNull(),
  rol: varchar('rol').notNull(),
  contrasenaPorDefecto: boolean('contrasena_por_defecto').notNull().default(true),
  currentToken: text('current_token'),
  tokenExpiraEn: timestamp('token_expira_en', { mode: 'string' }),
});

export const mensajeChat = pgTable('mensaje_chat', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  mensaje: varchar('mensaje').notNull(),
  fechaEnvio: timestamp('fecha_envio', { mode: 'string' }).notNull(),
  idUsuario: bigint('id_usuario', { mode: 'number' })
    .notNull()
    .references(() => usuarios.id),
});

export const paseManualState = pgTable(
  'pase_manual_state',
  {
    idProgramacion: integer('id_programacion')
      .notNull()
      .references(() => programacionServicio.id),
    idArea: integer('id_area')
      .notNull()
      .references(() => areaRecepcion.id),
    cantidad: integer('cantidad').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.idProgramacion, table.idArea] })],
);
