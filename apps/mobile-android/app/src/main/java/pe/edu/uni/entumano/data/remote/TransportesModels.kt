package pe.edu.uni.entumano.data.remote

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

data class TransporteStopDto(
    val id: Int,
    val name: String,
    val lat: Double,
    val lon: Double,
    val geofenceRadiusM: Int,
    val reference: String?,
    val seqOrder: Int,
    val minutesFromStart: Double,
    val scheduledTime: String?,
)

data class TransporteSentidoDto(
    val id: Int,
    val direction: String,
    val puntoUni: String,
    val horaPartida: String,
    val horarioPorConfirmar: Boolean,
    val notaHorario: String?,
    val polyline: List<Pair<Double, Double>>,
    val distanceKm: Double,
    val estimatedMin: Int,
    val paraderos: List<TransporteStopDto>,
)

data class TransporteRutaDto(
    val id: Int,
    val slug: String,
    val name: String,
    val zone: String,
    val colorHex: String,
    val version: Int,
    val ida: TransporteSentidoDto?,
    val retorno: TransporteSentidoDto?,
) {
    fun sentido(dir: String): TransporteSentidoDto? = if (dir == "RETORNO") retorno else ida
}

data class TransporteCatalogoDto(
    val versionTag: String,
    val etag: String?,
    val rutas: List<TransporteRutaDto>,
)

data class TransportePosicionDto(
    val lat: Double,
    val lon: Double,
    val speedKmh: Double,
    val heading: Double,
    val source: String,
    val ageSec: Int,
    val sinSenal: Boolean,
)

data class TransporteTrasladoDto(
    val id: Int,
    val fecha: String,
    val estadoTraslado: String,
    val direction: String,
    val puntoUni: String,
    val horaPartida: String,
    val horarioPorConfirmar: Boolean,
    val rutaId: Int,
    val rutaSlug: String,
    val rutaNombre: String,
    val colorHex: String,
    val unidadCodigo: String?,
    val unidadPlaca: String?,
    val aforoReferencial: Int,
    val ocupacionActual: Int,
    val porcentajeAforo: Double,
    val sobreAforo: Boolean,
    val posicion: TransportePosicionDto?,
    val suspensionMotivo: String?,
)

data class TransporteQrDto(
    val qrToken: String,
    val expiresAt: String,
    val ttlSec: Int,
)

data class TransporteViajeDto(
    val id: Int,
    val trasladoId: Int,
    val fecha: String,
    val rutaNombre: String,
    val colorHex: String,
    val direction: String,
    val subidaAt: String,
    val paraderoSubida: String,
    val bajadaAt: String?,
    val paraderoBajada: String,
    val tipoBajada: String,
)

data class TransporteAvisoDto(
    val id: Int,
    val rutaId: Int?,
    val rutaNombre: String,
    val titulo: String,
    val mensaje: String,
    val severidad: String,
    val leido: Boolean,
    val createdAt: String,
)

data class TransporteProfileDto(
    val habilitado: Boolean,
    val motivo: String?,
    val prefRutaId: Int?,
    val prefParaderoId: Int?,
)

object TransportesApiClient {
    private data class RawResponse(val code: Int, val body: String, val etag: String?)

    private fun requestRaw(
        method: String,
        path: String,
        token: String,
        ifNoneMatch: String? = null,
        bodyJson: JSONObject? = null,
    ): RawResponse {
        val url = URL("${UniApiClient.baseUrl.trimEnd('/')}$path")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 20000
            readTimeout = 25000
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Authorization", "Bearer $token")
            if (!ifNoneMatch.isNullOrBlank()) {
                setRequestProperty("If-None-Match", ifNoneMatch)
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
        val etag = conn.getHeaderField("ETag")
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val text = if (code == 304) "" else stream?.use {
            BufferedReader(InputStreamReader(it, Charsets.UTF_8)).readText()
        } ?: ""
        conn.disconnect()
        return RawResponse(code, text, etag)
    }

    private fun parseError(text: String, fallback: String): String = runCatching {
        val o = JSONObject(text)
        o.optString("message").ifBlank { o.optString("error").ifBlank { fallback } }
    }.getOrDefault(fallback)

    suspend fun getMe(token: String): ApiResult<TransporteProfileDto> = withContext(Dispatchers.IO) {
        runCatching {
            val res = requestRaw("GET", "/api/mobile/transportes/me", token)
            if (res.code !in 200..299) {
                return@withContext ApiResult(false, errorMessage = parseError(res.body, "Error ${res.code}"))
            }
            val o = JSONObject(res.body)
            val pref = o.optJSONObject("preferencias")
            ApiResult(
                ok = true,
                data = TransporteProfileDto(
                    habilitado = o.optBoolean("habilitado", true),
                    motivo = if (o.isNull("motivo")) null else o.optString("motivo"),
                    prefRutaId = if (pref == null || pref.isNull("rutaId")) null else pref.optInt("rutaId"),
                    prefParaderoId = if (pref == null || pref.isNull("paraderoId")) null else pref.optInt("paraderoId"),
                ),
            )
        }.getOrElse { ApiResult(false, errorMessage = it.localizedMessage ?: "Error de red") }
    }

    /**
     * Supports ETag/304 conditional requests: returns `ApiResult(ok=true, data=null)` when HTTP 304 (unchanged).
     */
    suspend fun getRutas(token: String, cachedEtag: String?): ApiResult<TransporteCatalogoDto?> =
        withContext(Dispatchers.IO) {
            runCatching {
                val res = requestRaw("GET", "/api/mobile/transportes/rutas", token, ifNoneMatch = cachedEtag)
                if (res.code == 304) {
                    return@withContext ApiResult<TransporteCatalogoDto?>(ok = true, data = null)
                }
                if (res.code !in 200..299) {
                    return@withContext ApiResult<TransporteCatalogoDto?>(false, errorMessage = parseError(res.body, "Error ${res.code}"))
                }
                val root = JSONObject(res.body)
                val arr = root.optJSONArray("rutas") ?: JSONArray()
                val rutas = (0 until arr.length()).map { i -> parseRuta(arr.getJSONObject(i)) }
                ApiResult<TransporteCatalogoDto?>(
                    ok = true,
                    data = TransporteCatalogoDto(
                        versionTag = root.optString("versionTag", ""),
                        etag = res.etag,
                        rutas = rutas,
                    ),
                )
            }.getOrElse { ApiResult<TransporteCatalogoDto?>(false, errorMessage = it.localizedMessage ?: "Error de red") }
        }

    suspend fun getTraslados(token: String): ApiResult<List<TransporteTrasladoDto>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val res = requestRaw("GET", "/api/mobile/transportes/traslados", token)
                if (res.code !in 200..299) {
                    return@withContext ApiResult(false, errorMessage = parseError(res.body, "Error ${res.code}"))
                }
                val arr = JSONObject(res.body).optJSONArray("traslados") ?: JSONArray()
                val list = (0 until arr.length()).map { i ->
                    val o = arr.getJSONObject(i)
                    val p = o.optJSONObject("posicion")
                    TransporteTrasladoDto(
                        id = o.getInt("id"),
                        fecha = o.optString("fecha", ""),
                        estadoTraslado = o.optString("estadoTraslado", "programado"),
                        direction = o.optString("direction", "IDA"),
                        puntoUni = o.optString("puntoUni", "Coliseo UNI"),
                        horaPartida = o.optString("horaPartida", "--:--"),
                        horarioPorConfirmar = o.optBoolean("horarioPorConfirmar", false),
                        rutaId = o.optInt("rutaId", 0),
                        rutaSlug = o.optString("rutaSlug", ""),
                        rutaNombre = o.optString("rutaNombre", ""),
                        colorHex = o.optString("colorHex", "#7A1610"),
                        unidadCodigo = if (o.isNull("unidadCodigo")) null else o.optString("unidadCodigo"),
                        unidadPlaca = if (o.isNull("unidadPlaca")) null else o.optString("unidadPlaca"),
                        aforoReferencial = o.optInt("aforoReferencial", 80),
                        ocupacionActual = o.optInt("ocupacionActual", 0),
                        porcentajeAforo = o.optDouble("porcentajeAforo", 0.0),
                        sobreAforo = o.optBoolean("sobreAforo", false),
                        posicion = if (p != null) {
                            TransportePosicionDto(
                                lat = p.optDouble("lat", 0.0),
                                lon = p.optDouble("lon", 0.0),
                                speedKmh = p.optDouble("speedKmh", 0.0),
                                heading = p.optDouble("heading", 0.0),
                                source = p.optString("source", "SIMULATED"),
                                ageSec = p.optInt("ageSec", 0),
                                sinSenal = p.optBoolean("sinSenal", false),
                            )
                        } else {
                            null
                        },
                        suspensionMotivo = if (o.isNull("suspensionMotivo")) null else o.optString("suspensionMotivo"),
                    )
                }
                ApiResult(ok = true, data = list)
            }.getOrElse { ApiResult(false, errorMessage = it.localizedMessage ?: "Error de red") }
        }

    suspend fun getMiCodigo(token: String): ApiResult<TransporteQrDto> = withContext(Dispatchers.IO) {
        runCatching {
            val res = requestRaw("GET", "/api/mobile/transportes/mi-codigo", token)
            if (res.code !in 200..299) {
                return@withContext ApiResult(false, errorMessage = parseError(res.body, "Error ${res.code}"))
            }
            val o = JSONObject(res.body)
            ApiResult(
                ok = true,
                data = TransporteQrDto(
                    qrToken = o.getString("qrToken"),
                    expiresAt = o.optString("expiresAt", ""),
                    ttlSec = o.optInt("ttlSec", 120),
                ),
            )
        }.getOrElse { ApiResult(false, errorMessage = it.localizedMessage ?: "Error de red") }
    }

    suspend fun getViajes(token: String): ApiResult<List<TransporteViajeDto>> = withContext(Dispatchers.IO) {
        runCatching {
            val res = requestRaw("GET", "/api/mobile/transportes/viajes", token)
            if (res.code !in 200..299) {
                return@withContext ApiResult(false, errorMessage = parseError(res.body, "Error ${res.code}"))
            }
            val arr = JSONObject(res.body).optJSONArray("viajes") ?: JSONArray()
            val list = (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                TransporteViajeDto(
                    id = o.getInt("id"),
                    trasladoId = o.optInt("trasladoId", 0),
                    fecha = o.optString("fecha", ""),
                    rutaNombre = o.optString("rutaNombre", ""),
                    colorHex = o.optString("colorHex", "#7A1610"),
                    direction = o.optString("direction", "IDA"),
                    subidaAt = o.optString("subidaAt", ""),
                    paraderoSubida = o.optString("paraderoSubida", "Sin registro"),
                    bajadaAt = if (o.isNull("bajadaAt")) null else o.optString("bajadaAt"),
                    paraderoBajada = o.optString("paraderoBajada", "Sin registro"),
                    tipoBajada = o.optString("tipoBajada", "SIN_REGISTRO"),
                )
            }
            ApiResult(ok = true, data = list)
        }.getOrElse { ApiResult(false, errorMessage = it.localizedMessage ?: "Error de red") }
    }

    suspend fun getAvisos(token: String, rutaId: Int? = null): ApiResult<List<TransporteAvisoDto>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val q = if (rutaId != null) "?rutaId=$rutaId" else ""
                val res = requestRaw("GET", "/api/mobile/transportes/avisos$q", token)
                if (res.code !in 200..299) {
                    return@withContext ApiResult(false, errorMessage = parseError(res.body, "Error ${res.code}"))
                }
                val arr = JSONObject(res.body).optJSONArray("avisos") ?: JSONArray()
                val list = (0 until arr.length()).map { i ->
                    val o = arr.getJSONObject(i)
                    TransporteAvisoDto(
                        id = o.getInt("id"),
                        rutaId = if (o.isNull("rutaId")) null else o.optInt("rutaId"),
                        rutaNombre = o.optString("rutaNombre", "Todas las rutas"),
                        titulo = o.optString("titulo", ""),
                        mensaje = o.optString("mensaje", ""),
                        severidad = o.optString("severidad", "INFO"),
                        leido = o.optBoolean("leido", false),
                        createdAt = o.optString("createdAt", ""),
                    )
                }
                ApiResult(ok = true, data = list)
            }.getOrElse { ApiResult(false, errorMessage = it.localizedMessage ?: "Error de red") }
        }

    suspend fun enviarAvisoParadero(
        token: String,
        trasladoId: Int,
        paraderoId: Int,
    ): ApiResult<String> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject()
                .put("paraderoId", paraderoId)
                .put("tipo", "EN_PARADERO")
            val res = requestRaw("POST", "/api/mobile/transportes/traslados/$trasladoId/aviso-paradero", token, bodyJson = payload)
            if (res.code !in 200..299) {
                return@withContext ApiResult(false, errorMessage = parseError(res.body, "No se pudo avisar al conductor."))
            }
            val msg = JSONObject(res.body).optString("mensaje", "Aviso enviado al conductor.")
            ApiResult(ok = true, data = msg)
        }.getOrElse { ApiResult(false, errorMessage = it.localizedMessage ?: "Error de red") }
    }

    suspend fun savePreferencias(
        token: String,
        rutaId: Int?,
        paraderoId: Int?,
    ): ApiResult<Boolean> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject()
                .put("rutaId", rutaId ?: JSONObject.NULL)
                .put("paraderoId", paraderoId ?: JSONObject.NULL)
            val res = requestRaw("PUT", "/api/mobile/transportes/me/preferencias", token, bodyJson = payload)
            ApiResult(ok = res.code in 200..299, data = res.code in 200..299)
        }.getOrElse { ApiResult(false, errorMessage = it.localizedMessage ?: "Error de red") }
    }

    private fun parseRuta(o: JSONObject): TransporteRutaDto {
        val sentidos = o.optJSONObject("sentidos")
        return TransporteRutaDto(
            id = o.getInt("id"),
            slug = o.optString("slug", ""),
            name = o.optString("name", ""),
            zone = o.optString("zone", ""),
            colorHex = o.optString("colorHex", "#7A1610"),
            version = o.optInt("version", 1),
            ida = sentidos?.optJSONObject("IDA")?.let(::parseSentido),
            retorno = sentidos?.optJSONObject("RETORNO")?.let(::parseSentido),
        )
    }

    private fun parseSentido(o: JSONObject): TransporteSentidoDto {
        val polyArr = o.optJSONArray("polyline") ?: JSONArray()
        val poly = (0 until polyArr.length()).mapNotNull { i ->
            val p = polyArr.optJSONArray(i)
            if (p != null && p.length() >= 2) p.getDouble(0) to p.getDouble(1) else null
        }
        val stopsArr = o.optJSONArray("paraderos") ?: JSONArray()
        val stops = (0 until stopsArr.length()).map { i ->
            val s = stopsArr.getJSONObject(i)
            TransporteStopDto(
                id = s.getInt("id"),
                name = s.optString("name", ""),
                lat = s.optDouble("lat", 0.0),
                lon = s.optDouble("lon", 0.0),
                geofenceRadiusM = s.optInt("geofenceRadiusM", 60),
                reference = if (s.isNull("reference")) null else s.optString("reference"),
                seqOrder = s.optInt("seqOrder", i + 1),
                minutesFromStart = s.optDouble("minutesFromStart", 0.0),
                scheduledTime = if (s.isNull("scheduledTime")) null else s.optString("scheduledTime"),
            )
        }
        return TransporteSentidoDto(
            id = o.getInt("id"),
            direction = o.optString("direction", "IDA"),
            puntoUni = o.optString("puntoUni", "Coliseo UNI"),
            horaPartida = o.optString("horaPartida", "--:--"),
            horarioPorConfirmar = o.optBoolean("horarioPorConfirmar", false),
            notaHorario = if (o.isNull("notaHorario")) null else o.optString("notaHorario"),
            polyline = poly,
            distanceKm = o.optDouble("distanceKm", 0.0),
            estimatedMin = o.optInt("estimatedMin", 0),
            paraderos = stops,
        )
    }
}
