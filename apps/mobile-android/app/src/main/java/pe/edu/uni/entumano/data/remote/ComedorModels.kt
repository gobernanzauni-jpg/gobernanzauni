package pe.edu.uni.entumano.data.remote

import androidx.compose.runtime.Immutable
import org.json.JSONObject

@Immutable
data class LiveMenuItemDto(
    val tipo: String,
    val nombre: String,
    val porcion: String,
    val kcal: Int,
    val alergenos: String,
)

@Immutable
data class LiveMenuDto(
    val idMenu: Int?,
    val nombrePlato: String,
    val energia: Double,
    val proteinas: Double,
    val lipidos: Double,
    val carbohidratos: Double,
    val items: List<LiveMenuItemDto>,
)

@Immutable
data class LiveServicePolicyDto(
    val requiereReserva: Boolean,
    val minutosAperturaSala: Int,
    val maxActivosSala: Int,
    val ttlSeleccionSeg: Int,
    val horaInicioReserva: String,
    val horaFinReserva: String,
    val horaInicioServicio: String,
    val horaFinServicio: String,
    val horaInicioCambio: String,
    val horaFinCambio: String,
    val horaInicioCancelacion: String,
    val horaFinCancelacion: String,
    val maxCambiosTurno: Int,
    val horaInicioTurnoLibre: String?,
)

@Immutable
data class LiveAreaStockDto(
    val idArea: Int,
    val areaNombre: String,
    val available: Int,
)

@Immutable
data class LiveTicketDto(
    val id: Int,
    val idArea: Int,
    val areaNombre: String,
    val idEstado: Int,
    val estadoNombre: String,
    val idTurnoProgramado: Int,
    val turnoNumero: Int,
    val timeRange: String,
    val qrToken: String?,
    val qrVersion: Int,
    val cambioTurnoCount: Int,
)

@Immutable
data class LiveComedorServicioDto(
    val idProgramacion: Int,
    val idTipoServicio: Int,
    val nombreServicio: String,
    val requiereReserva: Boolean,
    val policy: LiveServicePolicyDto?,
    val stockAreas: List<LiveAreaStockDto>,
    val totalAvailable: Int,
    val racionesTurnoLibre: Int,
    val turnoLibreActivo: Boolean,
    val hasPaseLibreHoy: Boolean,
    val barcodeEnabled: Boolean,
    val openSalaTime: String = "",
    val salaState: String = "CLOSED",
    val turnosCount: Int = 0,
    val turnosRange: String? = null,
    val canEnterSala: Boolean,
    val canChange: Boolean,
    val canCancel: Boolean,
    val menu: LiveMenuDto,
    val ticket: LiveTicketDto?,
)

@Immutable
data class LiveComedorHoyDto(
    val fecha: String,
    val serverTime: String,
    val serverTimeLima: String = "",
    val periodCode: String,
    val dayEstado: String,
    val dayNota: String?,
    val servicios: List<LiveComedorServicioDto>,
)

@Immutable
data class LiveSlotDto(
    val idTurnoProgramado: Int,
    val numero: Int,
    val timeRange: String,
    val available: Int,
    val capacity: Int,
)

@Immutable
data class LiveAreaAvailabilityDto(
    val idArea: Int,
    val areaNombre: String,
    val totalAvailable: Int,
    val turnos: List<LiveSlotDto>,
)

@Immutable
data class LiveDisponibilidadDto(
    val idProgramacion: Int,
    val fecha: String,
    val racionesTurnoLibre: Int,
    val turnoLibreActivo: Boolean,
    val areas: List<LiveAreaAvailabilityDto>,
)

@Immutable
data class LiveAbsenceDetailDto(
    val id: Int,
    val title: String,
    val detail: String,
)

@Immutable
data class LiveAsistenciaDto(
    val periodCode: String,
    val asistencias: Int,
    val cancelados: Int,
    val faltas: Int,
    val totalReservas: Int,
    val attendancePct: Int,
    val level: String,
    val detalleFaltas: List<LiveAbsenceDetailDto>,
)

internal fun parseComedorHoy(root: JSONObject): LiveComedorHoyDto {
    val periodCode = root.optJSONObject("period")?.optString("code").orEmpty().ifBlank { "2026-I" }
    val dayObj = root.optJSONObject("dayStatus")
    val serviciosArr = root.optJSONArray("servicios")
    val servicios = buildList {
        if (serviciosArr != null) {
            for (i in 0 until serviciosArr.length()) {
                val o = serviciosArr.getJSONObject(i)
                val pObj = o.optJSONObject("policy")
                val policy = pObj?.let {
                    LiveServicePolicyDto(
                        requiereReserva = it.optBoolean("requiereReserva", true),
                        minutosAperturaSala = it.optInt("minutosAperturaSala", 10),
                        maxActivosSala = it.optInt("maxActivosSala", 50),
                        ttlSeleccionSeg = it.optInt("ttlSeleccionSeg", 120),
                        horaInicioReserva = it.optString("horaInicioReserva", "07:00"),
                        horaFinReserva = it.optString("horaFinReserva", "11:00"),
                        horaInicioServicio = it.optString("horaInicioServicio", "12:00"),
                        horaFinServicio = it.optString("horaFinServicio", "14:30"),
                        horaInicioCambio = it.optString("horaInicioCambio", "07:00"),
                        horaFinCambio = it.optString("horaFinCambio", "11:00"),
                        horaInicioCancelacion = it.optString("horaInicioCancelacion", "07:00"),
                        horaFinCancelacion = it.optString("horaFinCancelacion", "11:00"),
                        maxCambiosTurno = it.optInt("maxCambiosTurno", 1),
                        horaInicioTurnoLibre = if (it.isNull("horaInicioTurnoLibre")) null else it.optString("horaInicioTurnoLibre"),
                    )
                }
                val areasArr = o.optJSONArray("stockAreas")
                val stockAreas = buildList {
                    if (areasArr != null) {
                        for (j in 0 until areasArr.length()) {
                            val a = areasArr.getJSONObject(j)
                            add(LiveAreaStockDto(a.getInt("idArea"), a.getString("areaNombre"), a.optInt("available", 0)))
                        }
                    }
                }
                val mObj = o.optJSONObject("menu") ?: JSONObject()
                val itemsArr = mObj.optJSONArray("items")
                val menuItems = buildList {
                    if (itemsArr != null) {
                        for (j in 0 until itemsArr.length()) {
                            val it = itemsArr.getJSONObject(j)
                            add(
                                LiveMenuItemDto(
                                    tipo = it.optString("tipo"),
                                    nombre = it.optString("nombre"),
                                    porcion = it.optString("porcion"),
                                    kcal = it.optInt("kcal", 0),
                                    alergenos = it.optString("alergenos"),
                                )
                            )
                        }
                    }
                }
                val tObj = if (o.isNull("ticket")) null else o.optJSONObject("ticket")
                val ticket = tObj?.let {
                    LiveTicketDto(
                        id = it.getInt("id"),
                        idArea = it.getInt("idArea"),
                        areaNombre = it.optString("areaNombre", "${it.getInt("idArea")}"),
                        idEstado = it.optInt("idEstado", 1),
                        estadoNombre = it.optString("estadoNombre", "Sin consumir"),
                        idTurnoProgramado = it.getInt("idTurnoProgramado"),
                        turnoNumero = it.optInt("turnoNumero", 1),
                        timeRange = it.optString("timeRange", ""),
                        qrToken = if (it.isNull("qrToken")) null else it.optString("qrToken").ifBlank { null },
                        qrVersion = it.optInt("qrVersion", 1),
                        cambioTurnoCount = it.optInt("cambioTurnoCount", 0),
                    )
                }
                add(
                    LiveComedorServicioDto(
                        idProgramacion = o.getInt("idProgramacion"),
                        idTipoServicio = o.getInt("idTipoServicio"),
                        nombreServicio = o.optString("nombreServicio"),
                        requiereReserva = o.optBoolean("requiereReserva", true),
                        policy = policy,
                        stockAreas = stockAreas,
                        totalAvailable = o.optInt("totalAvailable", 0),
                        racionesTurnoLibre = o.optInt("racionesTurnoLibre", 0),
                        turnoLibreActivo = o.optBoolean("turnoLibreActivo", false),
                        hasPaseLibreHoy = o.optBoolean("hasPaseLibreHoy", false),
                        barcodeEnabled = o.optBoolean("barcodeEnabled", false),
                        openSalaTime = o.optString("openSalaTime", ""),
                        salaState = o.optString("salaState", "CLOSED"),
                        turnosCount = o.optInt("turnosCount", 0),
                        turnosRange = if (o.isNull("turnosRange")) null else o.optString("turnosRange").ifBlank { null },
                        canEnterSala = o.optBoolean("canEnterSala", false),
                        canChange = o.optBoolean("canChange", false),
                        canCancel = o.optBoolean("canCancel", false),
                        menu = LiveMenuDto(
                            idMenu = if (mObj.isNull("idMenu")) null else mObj.optInt("idMenu"),
                            nombrePlato = mObj.optString("nombrePlato"),
                            energia = mObj.optDouble("energia", 0.0),
                            proteinas = mObj.optDouble("proteinas", 0.0),
                            lipidos = mObj.optDouble("lipidos", 0.0),
                            carbohidratos = mObj.optDouble("carbohidratos", 0.0),
                            items = menuItems,
                        ),
                        ticket = ticket,
                    )
                )
            }
        }
    }
    return LiveComedorHoyDto(
        fecha = root.optString("fecha"),
        serverTime = root.optString("serverTime"),
        serverTimeLima = root.optString("serverTimeLima", ""),
        periodCode = periodCode,
        dayEstado = dayObj?.optString("estado") ?: "NORMAL",
        dayNota = if (dayObj == null || dayObj.isNull("nota")) null else dayObj.optString("nota").ifBlank { null },
        servicios = servicios,
    )
}

internal fun parseDisponibilidad(root: JSONObject): LiveDisponibilidadDto {
    val areasArr = root.optJSONArray("areas")
    val areas = buildList {
        if (areasArr != null) {
            for (i in 0 until areasArr.length()) {
                val a = areasArr.getJSONObject(i)
                val tArr = a.optJSONArray("turnos")
                val turnos = buildList {
                    if (tArr != null) {
                        for (j in 0 until tArr.length()) {
                            val t = tArr.getJSONObject(j)
                            add(
                                LiveSlotDto(
                                    idTurnoProgramado = t.getInt("idTurnoProgramado"),
                                    numero = t.getInt("numero"),
                                    timeRange = t.optString("timeRange"),
                                    available = t.optInt("available", 0),
                                    capacity = t.optInt("capacity", 0),
                                )
                            )
                        }
                    }
                }
                add(
                    LiveAreaAvailabilityDto(
                        idArea = a.getInt("idArea"),
                        areaNombre = a.optString("areaNombre"),
                        totalAvailable = a.optInt("totalAvailable", 0),
                        turnos = turnos,
                    )
                )
            }
        }
    }
    return LiveDisponibilidadDto(
        idProgramacion = root.getInt("idProgramacion"),
        fecha = root.optString("fecha"),
        racionesTurnoLibre = root.optInt("racionesTurnoLibre", 0),
        turnoLibreActivo = root.optBoolean("turnoLibreActivo", false),
        areas = areas,
    )
}

internal fun parseAsistencia(root: JSONObject): LiveAsistenciaDto {
    val detArr = root.optJSONArray("detalleFaltas")
    val detalles = buildList {
        if (detArr != null) {
            for (i in 0 until detArr.length()) {
                val d = detArr.getJSONObject(i)
                add(LiveAbsenceDetailDto(d.optInt("id"), d.optString("title"), d.optString("detail")))
            }
        }
    }
    return LiveAsistenciaDto(
        periodCode = root.optJSONObject("period")?.optString("code").orEmpty().ifBlank { "2026-I" },
        asistencias = root.optInt("asistencias", 0),
        cancelados = root.optInt("cancelados", 0),
        faltas = root.optInt("faltas", 0),
        totalReservas = root.optInt("totalReservas", 0),
        attendancePct = root.optInt("attendancePct", 100),
        level = root.optString("level", "SIN_FALTAS"),
        detalleFaltas = detalles,
    )
}
