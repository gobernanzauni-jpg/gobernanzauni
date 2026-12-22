package pe.edu.uni.entumano.data.remote

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import pe.edu.uni.entumano.data.mock.StudentProfileMode
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

data class AuthStudentDto(
    val id: Int,
    val codAlumno: String,
    val nombre: String,
    val apellido: String,
    val fullName: String,
    val initials: String,
    val facultadAbreviatura: String,
    val especialidad: String,
    val email: String?,
)

data class AuthSession(
    val token: String,
    val periodCode: String,
    val profileMode: StudentProfileMode,
    val mustChangePassword: Boolean,
    val student: AuthStudentDto,
)

data class QueueStateDto(
    val status: String,
    val position: Int?,
    val activeCount: Int,
    val windowSize: Int,
    val connectedCount: Int,
    val estimatedWaitSec: Int?,
    val leaseToken: String?,
    val expiresAt: String?,
)

data class ApiResult<T>(
    val ok: Boolean,
    val data: T? = null,
    val errorMessage: String? = null,
    val errorCode: String? = null,
)

/**
 * Lightweight zero-dependency client for the Gobernanza UNI API.
 * Default base URL targets the Render production API (`https://gobernanza-api.onrender.com`).
 */
object UniApiClient {
    const val PRODUCTION_URL: String = "https://gobernanza-api.onrender.com"
    var baseUrl: String = PRODUCTION_URL

    private fun requestRaw(
        method: String,
        path: String,
        token: String? = null,
        bodyJson: JSONObject? = null,
        idempotencyKey: String? = null,
    ): Pair<Int, String> {
        val url = URL("${baseUrl.trimEnd('/')}$path")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 25000
            readTimeout = 30000
            setRequestProperty("Accept", "application/json")
            if (token != null) {
                setRequestProperty("Authorization", "Bearer $token")
            }
            if (idempotencyKey != null) {
                setRequestProperty("Idempotency-Key", idempotencyKey)
            }
            if (bodyJson != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=UTF-8")
                OutputStreamWriter(outputStream, Charsets.UTF_8).use { writer ->
                    writer.write(bodyJson.toString())
                }
            }
        }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.use { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).readText() } ?: ""
        conn.disconnect()
        return code to text
    }

    private fun parseError(text: String, fallback: String): Pair<String, String?> {
        return runCatching {
            val obj = JSONObject(text)
            val msg = obj.optString("message").ifBlank { obj.optString("error").ifBlank { fallback } }
            val code = obj.optString("code").ifBlank { null }
            msg to code
        }.getOrDefault(fallback to null)
    }

    suspend fun login(codigoUni: String, password: String): ApiResult<AuthSession> =
        withContext(Dispatchers.IO) {
            val payload = JSONObject()
                .put("codigoUni", codigoUni.trim().uppercase())
                .put("password", password)
            val candidates = listOf(baseUrl)
            var lastError: String? = null
            for (candidate in candidates) {
                val res = runCatching {
                    baseUrl = candidate
                    val (status, text) = requestRaw("POST", "/api/mobile/auth/login", bodyJson = payload)
                    if (status !in 200..299) {
                        val (msg, code) = parseError(text, "No se pudo iniciar sesión ($status)")
                        return@withContext ApiResult(ok = false, errorMessage = msg, errorCode = code)
                    }
                    val root = JSONObject(text)
                    val s = root.getJSONObject("student")
                    val periodObj = root.optJSONObject("period")
                    val mode = when (root.optString("profileMode")) {
                        "RESIDENTE" -> StudentProfileMode.RESIDENTE
                        "SIN_MATRICULA" -> StudentProfileMode.SIN_MATRICULA
                        else -> StudentProfileMode.ESTUDIANTE
                    }
                    return@withContext ApiResult(
                        ok = true,
                        data = AuthSession(
                            token = root.getString("token"),
                            periodCode = periodObj?.optString("code")?.ifBlank { "2026-I" } ?: "2026-I",
                            profileMode = mode,
                            mustChangePassword = root.optBoolean("mustChangePassword", false),
                            student = AuthStudentDto(
                                id = s.getInt("id"),
                                codAlumno = s.getString("codAlumno"),
                                nombre = s.getString("nombre"),
                                apellido = s.getString("apellido"),
                                fullName = s.getString("fullName"),
                                initials = s.optString("initials", "U"),
                                facultadAbreviatura = s.optString("facultadAbreviatura", "UNI"),
                                especialidad = s.optString("especialidad", ""),
                                email = s.optString("email").ifBlank { null },
                            ),
                        ),
                    )
                }
                lastError = res.exceptionOrNull()?.localizedMessage
            }
            ApiResult(
                ok = false,
                errorMessage = "No se pudo conectar al servidor (${lastError ?: "sin red"}).",
            )
        }

    suspend fun getComedorHoy(token: String, period: String? = null): ApiResult<LiveComedorHoyDto> =
        withContext(Dispatchers.IO) {
            runCatching {
                val q = if (period.isNullOrBlank()) "" else "?period=$period"
                val (status, text) = requestRaw("GET", "/api/mobile/comedor/hoy$q", token = token)
                if (status !in 200..299) {
                    val (msg, code) = parseError(text, "Error al consultar comedor hoy ($status)")
                    return@withContext ApiResult(ok = false, errorMessage = msg, errorCode = code)
                }
                ApiResult(ok = true, data = parseComedorHoy(JSONObject(text)))
            }.getOrElse { e ->
                ApiResult(ok = false, errorMessage = e.localizedMessage ?: "Error de red")
            }
        }

    suspend fun getDisponibilidad(token: String, idProgramacion: Int): ApiResult<LiveDisponibilidadDto> =
        withContext(Dispatchers.IO) {
            runCatching {
                val (status, text) = requestRaw(
                    "GET",
                    "/api/mobile/comedor/disponibilidad/$idProgramacion",
                    token = token,
                )
                if (status !in 200..299) {
                    val (msg, code) = parseError(text, "Error consultando disponibilidad")
                    return@withContext ApiResult(ok = false, errorMessage = msg, errorCode = code)
                }
                ApiResult(ok = true, data = parseDisponibilidad(JSONObject(text)))
            }.getOrElse { e ->
                ApiResult(ok = false, errorMessage = e.localizedMessage ?: "Error de red")
            }
        }

    suspend fun leaveWaitingRoom(token: String, idProgramacion: Int): ApiResult<Boolean> =
        withContext(Dispatchers.IO) {
            runCatching {
                val (status, text) = requestRaw(
                    "POST",
                    "/api/mobile/comedor/sala/$idProgramacion/salir",
                    token = token,
                )
                if (status !in 200..299) {
                    val (msg, code) = parseError(text, "No se pudo salir de la sala")
                    return@withContext ApiResult(ok = false, errorMessage = msg, errorCode = code)
                }
                ApiResult(ok = true, data = true)
            }.getOrElse { e ->
                ApiResult(ok = false, errorMessage = e.localizedMessage ?: "Error de red")
            }
        }

    suspend fun enterWaitingRoom(token: String, idProgramacion: Int): ApiResult<QueueStateDto> =
        withContext(Dispatchers.IO) {
            runCatching {
                val (status, text) = requestRaw(
                    "POST",
                    "/api/mobile/comedor/sala/$idProgramacion/entrar",
                    token = token,
                )
                if (status !in 200..299) {
                    val (msg, code) = parseError(text, "No se pudo entrar a la sala de espera")
                    return@withContext ApiResult(ok = false, errorMessage = msg, errorCode = code)
                }
                ApiResult(ok = true, data = parseQueue(JSONObject(text)))
            }.getOrElse { e ->
                ApiResult(ok = false, errorMessage = e.localizedMessage ?: "Error de red")
            }
        }

    suspend fun getWaitingRoomStatus(token: String, idProgramacion: Int): ApiResult<QueueStateDto> =
        withContext(Dispatchers.IO) {
            runCatching {
                val (status, text) = requestRaw(
                    "GET",
                    "/api/mobile/comedor/sala/$idProgramacion/estado",
                    token = token,
                )
                if (status !in 200..299) {
                    val (msg, code) = parseError(text, "Error consultando sala")
                    return@withContext ApiResult(ok = false, errorMessage = msg, errorCode = code)
                }
                ApiResult(ok = true, data = parseQueue(JSONObject(text)))
            }.getOrElse { e ->
                ApiResult(ok = false, errorMessage = e.localizedMessage ?: "Error de red")
            }
        }

    suspend fun reserveTicket(
        token: String,
        idProgramacion: Int,
        idArea: Int,
        idTurnoProgramado: Int,
        leaseToken: String,
    ): ApiResult<JSONObject> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject()
                .put("idProgramacion", idProgramacion)
                .put("idArea", idArea)
                .put("idTurnoProgramado", idTurnoProgramado)
                .put("leaseToken", leaseToken)
            val (status, text) = requestRaw(
                "POST",
                "/api/mobile/comedor/reservar",
                token = token,
                bodyJson = payload,
                idempotencyKey = UUID.randomUUID().toString(),
            )
            if (status !in 200..299) {
                val (msg, code) = parseError(text, "No se pudo confirmar la reserva")
                return@withContext ApiResult(ok = false, errorMessage = msg, errorCode = code)
            }
            ApiResult(ok = true, data = JSONObject(text))
        }.getOrElse { e ->
            ApiResult(ok = false, errorMessage = e.localizedMessage ?: "Error de red")
        }
    }

    suspend fun changeTicketSlot(
        token: String,
        ticketId: Int,
        newAreaId: Int,
        newTurnoProgramadoId: Int,
    ): ApiResult<JSONObject> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject()
                .put("newAreaId", newAreaId)
                .put("newTurnoProgramadoId", newTurnoProgramadoId)
            val (status, text) = requestRaw(
                "PUT",
                "/api/mobile/comedor/ticket/$ticketId/cambiar-turno",
                token = token,
                bodyJson = payload,
            )
            if (status !in 200..299) {
                val (msg, code) = parseError(text, "No se pudo cambiar el turno")
                return@withContext ApiResult(ok = false, errorMessage = msg, errorCode = code)
            }
            ApiResult(ok = true, data = JSONObject(text))
        }.getOrElse { e ->
            ApiResult(ok = false, errorMessage = e.localizedMessage ?: "Error de red")
        }
    }

    suspend fun cancelTicket(token: String, ticketId: Int): ApiResult<JSONObject> =
        withContext(Dispatchers.IO) {
            runCatching {
                val (status, text) = requestRaw(
                    "POST",
                    "/api/mobile/comedor/ticket/$ticketId/cancelar",
                    token = token,
                )
                if (status !in 200..299) {
                    val (msg, code) = parseError(text, "No se pudo cancelar el ticket")
                    return@withContext ApiResult(ok = false, errorMessage = msg, errorCode = code)
                }
                ApiResult(ok = true, data = JSONObject(text))
            }.getOrElse { e ->
                ApiResult(ok = false, errorMessage = e.localizedMessage ?: "Error de red")
            }
        }

    suspend fun getMiAsistencia(token: String, period: String? = null): ApiResult<LiveAsistenciaDto> =
        withContext(Dispatchers.IO) {
            runCatching {
                val q = if (period.isNullOrBlank()) "" else "?period=$period"
                val (status, text) = requestRaw("GET", "/api/mobile/comedor/mi-asistencia$q", token = token)
                if (status !in 200..299) {
                    val (msg, code) = parseError(text, "No se pudo cargar asistencia")
                    return@withContext ApiResult(ok = false, errorMessage = msg, errorCode = code)
                }
                ApiResult(ok = true, data = parseAsistencia(JSONObject(text)))
            }.getOrElse { e ->
                ApiResult(ok = false, errorMessage = e.localizedMessage ?: "Error de red")
            }
        }

    private fun parseQueue(o: JSONObject) = QueueStateDto(
        status = o.optString("status", "NOT_IN_QUEUE"),
        position = if (o.isNull("position")) null else o.optInt("position"),
        activeCount = o.optInt("activeCount", 0),
        windowSize = o.optInt("windowSize", 50),
        connectedCount = o.optInt("connectedCount", 0),
        estimatedWaitSec = if (o.isNull("estimatedWaitSec")) null else o.optInt("estimatedWaitSec"),
        leaseToken = if (o.isNull("leaseToken")) null else o.optString("leaseToken"),
        expiresAt = if (o.isNull("expiresAt")) null else o.optString("expiresAt"),
    )
}
