package pe.edu.uni.entumano.feature.transporte

import android.annotation.SuppressLint
import android.util.Log
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.BrightnessHigh
import androidx.compose.material.icons.rounded.Campaign
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.DirectionsBus
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.ScrollableTabRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRowDefaults.SecondaryIndicator
import androidx.compose.material3.TabRowDefaults.tabIndicatorOffset
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import pe.edu.uni.entumano.core.designsystem.UniArchitecturalHero
import pe.edu.uni.entumano.core.designsystem.UniPalette
import pe.edu.uni.entumano.core.designsystem.UniTheme
import pe.edu.uni.entumano.core.designsystem.uniCanvasTexture
import pe.edu.uni.entumano.core.ui.UniBadgePill
import pe.edu.uni.entumano.core.ui.UniBarcodeView
import pe.edu.uni.entumano.core.ui.UniElevatedCard
import pe.edu.uni.entumano.core.ui.UniGlassIconButton
import pe.edu.uni.entumano.core.ui.UniPrimaryButton
import pe.edu.uni.entumano.core.ui.UniSecondaryButton
import pe.edu.uni.entumano.core.ui.UniTonalCard
import pe.edu.uni.entumano.core.ui.UniVectorQrCode
import pe.edu.uni.entumano.data.mock.UniMockRepository
import pe.edu.uni.entumano.data.remote.TransporteAvisoDto
import pe.edu.uni.entumano.data.remote.TransporteCatalogoDto
import pe.edu.uni.entumano.data.remote.TransporteQrDto
import pe.edu.uni.entumano.data.remote.TransporteRutaDto
import pe.edu.uni.entumano.data.remote.TransporteSentidoDto
import pe.edu.uni.entumano.data.remote.TransporteStopDto
import pe.edu.uni.entumano.data.remote.TransporteTrasladoDto
import pe.edu.uni.entumano.data.remote.TransporteViajeDto
import pe.edu.uni.entumano.data.remote.TransportesApiClient
import pe.edu.uni.entumano.ui.TransporteSubTab
import pe.edu.uni.entumano.ui.UniAppUiState
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private fun parseColorHex(hex: String, fallback: Color = UniPalette.Guinda700): Color = runCatching {
    Color(android.graphics.Color.parseColor(hex))
}.getOrDefault(fallback)

private fun formatLimaTime(iso: String?): String {
    if (iso.isNullOrBlank()) return "Sin registro"
    return runCatching {
        val dt = Instant.parse(iso).atZone(ZoneId.of("America/Lima"))
        dt.format(DateTimeFormatter.ofPattern("HH:mm"))
    }.getOrDefault(iso.take(5))
}

@Composable
fun TransporteScreen(
    uiState: UniAppUiState,
    onSelectSubTab: (TransporteSubTab) -> Unit,
    onSelectRoute: (String) -> Unit,
    onSelectStop: (String) -> Unit,
    onSelectDirection: (String) -> Unit,
    onToggleBrightness: () -> Unit,
    onCatalogLoaded: (TransporteCatalogoDto) -> Unit,
    onTrasladosLoaded: (List<TransporteTrasladoDto>) -> Unit,
    onViajesLoaded: (List<TransporteViajeDto>) -> Unit,
    onAvisosLoaded: (List<TransporteAvisoDto>) -> Unit,
    onQrLoaded: (TransporteQrDto) -> Unit,
    onHabilitadoLoaded: (Boolean) -> Unit,
    onNotify: (String) -> Unit,
    onBackHome: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val scope = rememberCoroutineScope()
    val token = uiState.authToken

    // Live initial load + ETag catalog sync
    suspend fun refreshAll(forceFull: Boolean = false) {
        if (token.isNullOrBlank()) return
        val cachedEtag = if (forceFull) null else uiState.transportesCatalogo?.etag
        val meRes = TransportesApiClient.getMe(token)
        if (meRes.ok && meRes.data != null) {
            onHabilitadoLoaded(meRes.data.habilitado)
        }
        val catRes = TransportesApiClient.getRutas(token, cachedEtag)
        if (catRes.ok && catRes.data != null) {
            onCatalogLoaded(catRes.data)
        }
        val trRes = TransportesApiClient.getTraslados(token)
        if (trRes.ok && trRes.data != null) {
            onTrasladosLoaded(trRes.data)
        }
        val avRes = TransportesApiClient.getAvisos(token)
        if (avRes.ok && avRes.data != null) {
            onAvisosLoaded(avRes.data)
        }
        val vjRes = TransportesApiClient.getViajes(token)
        if (vjRes.ok && vjRes.data != null) {
            onViajesLoaded(vjRes.data)
        }
    }

    LaunchedEffect(token) {
        if (!token.isNullOrBlank()) {
            refreshAll()
        }
    }

    // Periodic live polling for GPS bus positions & occupancy (every 8s on Mi bus tab)
    LaunchedEffect(token, uiState.activeTransporteTab) {
        if (token.isNullOrBlank() || uiState.activeTransporteTab != TransporteSubTab.MI_BUS) return@LaunchedEffect
        while (true) {
            delay(8_000L)
            val trRes = TransportesApiClient.getTraslados(token)
            if (trRes.ok && trRes.data != null) {
                onTrasladosLoaded(trRes.data)
            }
        }
    }

    // Derive active route (API live catalog first, graceful offline fallback to bundled mock)
    val liveRutas = uiState.transportesCatalogo?.rutas.orEmpty()
    val fallbackRoutes = UniMockRepository.transportRoutes
    val selectedLiveRuta: TransporteRutaDto? = liveRutas.find { it.slug == uiState.selectedRouteId }
        ?: liveRutas.firstOrNull()
    val selectedFallback = fallbackRoutes.find { it.id == uiState.selectedRouteId } ?: fallbackRoutes.first()

    val routeSlug = selectedLiveRuta?.slug ?: selectedFallback.id
    val routeName = selectedLiveRuta?.name ?: selectedFallback.name
    val routeZone = selectedLiveRuta?.zone ?: selectedFallback.zone
    val routeColor = selectedLiveRuta?.colorHex?.let(::parseColorHex) ?: selectedFallback.color
    val activeSentido: TransporteSentidoDto? = selectedLiveRuta?.sentido(uiState.transportesDirection)
        ?: selectedLiveRuta?.ida

    val activeTraslado: TransporteTrasladoDto? = uiState.transportesTraslados.firstOrNull {
        it.rutaSlug == routeSlug && it.direction == uiState.transportesDirection
    } ?: uiState.transportesTraslados.firstOrNull { it.rutaSlug == routeSlug }

    val activeStopName = run {
        val liveStops = activeSentido?.paraderos.orEmpty()
        if (liveStops.isNotEmpty()) {
            liveStops.find { it.name == uiState.selectedStopName }?.name ?: liveStops.first().name
        } else {
            selectedFallback.stops.find { it.name == uiState.selectedStopName }?.name
                ?: selectedFallback.stops.first().name
        }
    }

    val headerSubtitle = if (activeTraslado?.unidadCodigo != null) {
        "$routeName · ${activeTraslado.unidadCodigo} (${uiState.transportesDirection})"
    } else {
        "$routeName · ${uiState.transportesDirection}"
    }

    val badgeText = when {
        activeTraslado?.estadoTraslado == "en_curso" -> "En curso"
        activeTraslado?.estadoTraslado == "suspendido" -> "Suspendido"
        activeTraslado?.posicion?.sinSenal == true -> "Sin señal"
        activeSentido != null -> "Salida ${activeSentido.horaPartida}"
        else -> "${selectedFallback.etaMinutes} min"
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(c.canvas)
            .uniCanvasTexture(c.isDark),
    ) {
        UniArchitecturalHero(modifier = Modifier.fillMaxWidth()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .statusBarsPadding(),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 18.dp, vertical = 14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    UniGlassIconButton(
                        icon = Icons.AutoMirrored.Rounded.ArrowBack,
                        contentDescription = "Volver al inicio",
                        onClick = onBackHome,
                    )
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(
                            text = "Transporte · La Burra",
                            style = MaterialTheme.typography.titleLarge,
                            color = Color.White,
                        )
                        Text(
                            text = headerSubtitle,
                            style = MaterialTheme.typography.bodySmall,
                            color = UniPalette.Dorado200,
                        )
                    }
                    UniBadgePill(
                        text = badgeText,
                        containerColor = Color.White.copy(alpha = 0.16f),
                        contentColor = Color.White,
                        showPulseDot = activeTraslado?.estadoTraslado == "en_curso",
                    )
                }

                ScrollableTabRow(
                    selectedTabIndex = TransporteSubTab.entries.indexOf(uiState.activeTransporteTab),
                    containerColor = Color.Transparent,
                    contentColor = Color.White,
                    edgePadding = 14.dp,
                    divider = {},
                    indicator = { tabPositions ->
                        val idx = TransporteSubTab.entries.indexOf(uiState.activeTransporteTab)
                        if (idx in tabPositions.indices) {
                            SecondaryIndicator(
                                modifier = Modifier.tabIndicatorOffset(tabPositions[idx]),
                                height = 3.dp,
                                color = UniPalette.Dorado400,
                            )
                        }
                    },
                ) {
                    TransporteSubTab.entries.forEach { tab ->
                        val selected = tab == uiState.activeTransporteTab
                        Tab(
                            selected = selected,
                            onClick = { onSelectSubTab(tab) },
                            text = {
                                Text(
                                    text = tab.label,
                                    style = MaterialTheme.typography.labelLarge.copy(
                                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                    ),
                                    color = if (selected) Color.White else Color.White.copy(alpha = 0.70f),
                                )
                            },
                        )
                    }
                }
            }
        }

        when (uiState.activeTransporteTab) {
            TransporteSubTab.MI_BUS -> MiBusView(
                liveRutas = liveRutas,
                selectedRouteSlug = routeSlug,
                selectedRouteName = routeName,
                selectedRouteZone = routeZone,
                selectedRouteColor = routeColor,
                direction = uiState.transportesDirection,
                activeSentido = activeSentido,
                activeTraslado = activeTraslado,
                traslados = uiState.transportesTraslados,
                avisos = uiState.transportesAvisos,
                selectedStopName = activeStopName,
                authToken = token,
                onSelectRoute = onSelectRoute,
                onSelectStop = { stop ->
                    onSelectStop(stop)
                    val rId = selectedLiveRuta?.id
                    val sId = activeSentido?.paraderos?.find { it.name == stop }?.id
                    if (!token.isNullOrBlank() && rId != null) {
                        scope.launch { TransportesApiClient.savePreferencias(token, rId, sId) }
                    }
                },
                onSelectDirection = onSelectDirection,
                onNotify = onNotify,
                modifier = Modifier.weight(1f),
            )

            TransporteSubTab.MI_QR -> MiQrView(
                uiState = uiState,
                qrDto = uiState.transportesQr,
                habilitado = uiState.transportesHabilitado,
                brightBoost = uiState.scannerBrightBoost,
                onToggleBrightness = onToggleBrightness,
                onQrLoaded = onQrLoaded,
                onNotify = onNotify,
                modifier = Modifier.weight(1f),
            )

            TransporteSubTab.MIS_VIAJES -> MisViajesView(
                viajes = uiState.transportesViajes,
                avisos = uiState.transportesAvisos,
                onRefresh = { scope.launch { refreshAll(forceFull = true) } },
                modifier = Modifier.weight(1f),
            )

            TransporteSubTab.HORARIOS -> HorariosView(
                liveRutas = liveRutas,
                selectedRouteSlug = routeSlug,
                selectedRouteName = routeName,
                selectedRouteZone = routeZone,
                selectedRouteColor = routeColor,
                direction = uiState.transportesDirection,
                activeSentido = activeSentido,
                onSelectRoute = onSelectRoute,
                onSelectDirection = onSelectDirection,
                modifier = Modifier.weight(1f),
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MiBusView(
    liveRutas: List<TransporteRutaDto>,
    selectedRouteSlug: String,
    selectedRouteName: String,
    selectedRouteZone: String,
    selectedRouteColor: Color,
    direction: String,
    activeSentido: TransporteSentidoDto?,
    activeTraslado: TransporteTrasladoDto?,
    traslados: List<TransporteTrasladoDto>,
    avisos: List<TransporteAvisoDto>,
    selectedStopName: String,
    authToken: String?,
    onSelectRoute: (String) -> Unit,
    onSelectStop: (String) -> Unit,
    onSelectDirection: (String) -> Unit,
    onNotify: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val scope = rememberCoroutineScope()
    var stopsExpanded by remember { mutableStateOf(false) }
    var panelMinimized by remember { mutableStateOf(false) }
    var showStopPicker by remember { mutableStateOf(false) }
    var sendingAviso by remember { mutableStateOf(false) }
    var mapWebView by remember { mutableStateOf<WebView?>(null) }

    val stopsList: List<TransporteStopDto> = activeSentido?.paraderos ?: emptyList()
    val relevantAviso = avisos.firstOrNull { it.rutaId == null || it.rutaId == activeTraslado?.rutaId }

    Box(modifier = modifier.fillMaxSize()) {
        LimaStreetMapWebView(
            liveRutas = liveRutas,
            traslados = traslados,
            routeId = selectedRouteSlug,
            selectedStopName = selectedStopName,
            direction = direction,
            onSelectRoute = onSelectRoute,
            onSelectStop = onSelectStop,
            onWebViewReady = { mapWebView = it },
            modifier = Modifier.fillMaxSize(),
        )

        // Floating controls at top of map
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .align(Alignment.TopCenter),
        ) {
            RouteChipRow(
                liveRutas = liveRutas,
                selectedRouteSlug = selectedRouteSlug,
                onSelectRoute = onSelectRoute,
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    // IDA / RETORNO quick toggle
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = c.cardElevated.copy(alpha = 0.96f),
                        border = BorderStroke(1.dp, c.borderSubtle),
                        shadowElevation = 3.dp,
                    ) {
                        Row {
                            listOf("IDA", "RETORNO").forEach { dir ->
                                val active = direction == dir
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(if (active) selectedRouteColor else Color.Transparent)
                                        .clickable { onSelectDirection(dir) }
                                        .padding(horizontal = 10.dp, vertical = 6.dp),
                                ) {
                                    Text(
                                        text = if (dir == "IDA") "Ida" else "Retorno",
                                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                        color = if (active) Color.White else c.textSecondary,
                                    )
                                }
                            }
                        }
                    }

                    if (activeTraslado != null) {
                        UniBadgePill(
                            text = "${activeTraslado.unidadCodigo ?: "Bus"} · ${activeTraslado.ocupacionActual}/${activeTraslado.aforoReferencial}",
                            containerColor = if (activeTraslado.sobreAforo) {
                                c.warningSoft.copy(alpha = 0.96f)
                            } else {
                                c.cardElevated.copy(alpha = 0.95f)
                            },
                            contentColor = if (activeTraslado.sobreAforo) c.warningText else c.textPrimary,
                            leadingIcon = Icons.Rounded.DirectionsBus,
                            showPulseDot = activeTraslado.estadoTraslado == "en_curso",
                        )
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    MapControlPill(
                        icon = Icons.Rounded.Add,
                        contentDescription = "Acercar mapa",
                        onClick = { mapWebView?.evaluateJavascript("window.zoomIn()", null) },
                    )
                    MapControlPill(
                        icon = Icons.Rounded.Remove,
                        contentDescription = "Alejar mapa",
                        onClick = { mapWebView?.evaluateJavascript("window.zoomOut()", null) },
                    )
                    MapControlPill(
                        icon = Icons.Rounded.MyLocation,
                        contentDescription = "Centrar ruta",
                        tint = selectedRouteColor,
                        onClick = { mapWebView?.evaluateJavascript("window.recenterRoute()", null) },
                    )
                }
            }

            if (relevantAviso != null) {
                Surface(
                    modifier = Modifier
                        .padding(horizontal = 14.dp, vertical = 8.dp)
                        .fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    color = c.warningSoft.copy(alpha = 0.95f),
                    border = BorderStroke(1.dp, UniPalette.Dorado400),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Campaign,
                            contentDescription = null,
                            tint = c.warningText,
                            modifier = Modifier.size(16.dp),
                        )
                        Text(
                            text = "${relevantAviso.titulo}: ${relevantAviso.mensaje}",
                            style = MaterialTheme.typography.labelSmall,
                            color = c.warningText,
                            maxLines = 2,
                        )
                    }
                }
            }
        }

        // Bottom docked panel
        Surface(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(start = 12.dp, end = 12.dp, bottom = 84.dp)
                .shadow(
                    elevation = 16.dp,
                    shape = RoundedCornerShape(22.dp),
                    ambientColor = Color.Black.copy(alpha = 0.22f),
                ),
            shape = RoundedCornerShape(22.dp),
            color = c.cardElevated.copy(alpha = 0.97f),
            border = BorderStroke(1.dp, c.borderSubtle.copy(alpha = 0.85f)),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 14.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(10.dp)
                                    .clip(CircleShape)
                                    .background(selectedRouteColor),
                            )
                            Text(
                                text = selectedRouteName,
                                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                color = c.textPrimary,
                            )
                            if (activeTraslado?.sobreAforo == true) {
                                UniBadgePill(
                                    text = "Sobre aforo (ref.)",
                                    containerColor = c.warningSoft,
                                    contentColor = c.warningText,
                                )
                            } else if (activeTraslado?.posicion?.source == "SIMULATED") {
                                UniBadgePill(
                                    text = "GPS Sim",
                                    containerColor = selectedRouteColor.copy(alpha = 0.14f),
                                    contentColor = selectedRouteColor,
                                )
                            }
                        }
                        if (!panelMinimized) {
                            Spacer(Modifier.height(2.dp))
                            Text(
                                text = "$selectedRouteZone · Paradero: $selectedStopName",
                                style = MaterialTheme.typography.bodySmall,
                                color = c.textSecondary,
                            )
                        }
                    }

                    Surface(
                        onClick = { panelMinimized = !panelMinimized },
                        shape = CircleShape,
                        color = c.cardTonal,
                        border = BorderStroke(1.dp, c.borderSubtle),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Icon(
                                imageVector = if (panelMinimized) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                                contentDescription = if (panelMinimized) "Expandir" else "Minimizar",
                                tint = c.textSecondary,
                                modifier = Modifier.size(16.dp),
                            )
                            Text(
                                text = if (panelMinimized) "Ver" else "Minimizar",
                                style = MaterialTheme.typography.labelSmall,
                                color = c.textSecondary,
                            )
                        }
                    }
                }

                AnimatedVisibility(visible = !panelMinimized) {
                    Column(modifier = Modifier.padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { showStopPicker = true },
                            shape = RoundedCornerShape(14.dp),
                            color = c.cardTonal,
                            border = BorderStroke(1.dp, c.borderSubtle),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    Icon(Icons.Rounded.LocationOn, contentDescription = null, tint = selectedRouteColor)
                                    Column {
                                        Text(text = "Tu paradero", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                                        Text(text = selectedStopName, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                    }
                                }
                                Text(
                                    text = "Cambiar",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = selectedRouteColor,
                                )
                            }
                        }

                        if (activeTraslado != null && !authToken.isNullOrBlank()) {
                            val selectedStopObj = stopsList.find { it.name == selectedStopName }
                            UniSecondaryButton(
                                text = if (sendingAviso) "Enviando aviso…" else "Avisar: estoy en el paradero",
                                icon = Icons.Rounded.NotificationsActive,
                                onClick = {
                                    if (sendingAviso || selectedStopObj == null) return@UniSecondaryButton
                                    sendingAviso = true
                                    scope.launch {
                                        val res = TransportesApiClient.enviarAvisoParadero(
                                            authToken,
                                            activeTraslado.id,
                                            selectedStopObj.id,
                                        )
                                        sendingAviso = false
                                        onNotify(
                                            if (res.ok) res.data ?: "Aviso enviado al conductor."
                                            else res.errorMessage ?: "No se pudo avisar.",
                                        )
                                    }
                                },
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .clickable { stopsExpanded = !stopsExpanded }
                                .padding(vertical = 2.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = "Paraderos (${stopsList.size}) · Salida ${activeSentido?.horaPartida ?: "--:--"}",
                                style = MaterialTheme.typography.labelMedium,
                                color = c.textSecondary,
                            )
                            Text(
                                text = if (stopsExpanded) "Ocultar" else "Ver lista",
                                style = MaterialTheme.typography.labelSmall,
                                color = selectedRouteColor,
                            )
                        }

                        AnimatedVisibility(visible = stopsExpanded) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(max = 170.dp)
                                    .verticalScroll(rememberScrollState()),
                            ) {
                                stopsList.forEach { stop ->
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clickable {
                                                onSelectStop(stop.name)
                                                stopsExpanded = false
                                            }
                                            .padding(vertical = 6.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                    ) {
                                        Text(
                                            text = "${stop.seqOrder}. ${stop.name}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = if (stop.name == selectedStopName) selectedRouteColor else c.textPrimary,
                                            fontWeight = if (stop.name == selectedStopName) FontWeight.Bold else FontWeight.Normal,
                                        )
                                        Text(
                                            text = stop.scheduledTime ?: "+${stop.minutesFromStart.toInt()}m",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = c.textMuted,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showStopPicker) {
        ModalBottomSheet(
            onDismissRequest = { showStopPicker = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = c.cardElevated,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 420.dp)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp)
                    .padding(bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(text = "Elegir paradero ($direction)", style = MaterialTheme.typography.titleLarge, color = c.textPrimary)
                stopsList.forEach { stop ->
                    val chosen = stop.name == selectedStopName
                    Surface(
                        onClick = {
                            onSelectStop(stop.name)
                            showStopPicker = false
                        },
                        shape = RoundedCornerShape(12.dp),
                        color = if (chosen) selectedRouteColor.copy(alpha = 0.14f) else c.cardTonal,
                        border = BorderStroke(1.dp, if (chosen) selectedRouteColor else c.borderSubtle),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 11.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(text = "${stop.seqOrder}. ${stop.name}", style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
                            Text(text = stop.scheduledTime ?: "--:--", style = MaterialTheme.typography.labelMedium, color = selectedRouteColor)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MiQrView(
    uiState: UniAppUiState,
    qrDto: TransporteQrDto?,
    habilitado: Boolean,
    brightBoost: Boolean,
    onToggleBrightness: () -> Unit,
    onQrLoaded: (TransporteQrDto) -> Unit,
    onNotify: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val scope = rememberCoroutineScope()
    val token = uiState.authToken
    var remainingSec by remember(qrDto?.qrToken) { mutableIntStateOf(qrDto?.ttlSec ?: 0) }
    var loadingQr by remember { mutableStateOf(false) }

    suspend fun fetchFreshQr() {
        if (token.isNullOrBlank() || loadingQr) return
        loadingQr = true
        val res = TransportesApiClient.getMiCodigo(token)
        loadingQr = false
        if (res.ok && res.data != null) {
            onQrLoaded(res.data)
            remainingSec = res.data.ttlSec
        } else {
            onNotify(res.errorMessage ?: "No se pudo renovar tu QR.")
        }
    }

    LaunchedEffect(token) {
        if (!token.isNullOrBlank() && qrDto == null) {
            fetchFreshQr()
        }
    }

    // Countdown + auto-refresh opaque QR before expiring
    LaunchedEffect(qrDto?.qrToken) {
        if (qrDto == null) return@LaunchedEffect
        remainingSec = qrDto.ttlSec
        while (remainingSec > 0) {
            delay(1_000L)
            remainingSec--
            if (remainingSec == 5) {
                fetchFreshQr()
                return@LaunchedEffect
            }
        }
    }

    val displayCode = uiState.studentCode.ifBlank { UniMockRepository.student.code }
    val displayName = uiState.studentFullName.ifBlank { UniMockRepository.student.fullName }
    val displayFaculty = uiState.studentFaculty.ifBlank { UniMockRepository.student.faculty }
    val qrSeed = qrDto?.qrToken ?: "LOADING"

    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 18.dp, bottom = 104.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            UniElevatedCard(
                containerColor = if (brightBoost) Color.White else c.cardElevated,
                borderBrush = if (brightBoost) SolidColor(UniPalette.Dorado400) else null,
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    UniBadgePill(
                        text = if (habilitado) "Matrícula ${uiState.periodCode} vigente" else "Sin matrícula vigente",
                        containerColor = if (habilitado) c.successSoft else c.warningSoft,
                        contentColor = if (habilitado) c.successText else c.warningText,
                        leadingIcon = if (habilitado) Icons.Rounded.CheckCircle else Icons.Rounded.WarningAmber,
                    )
                    Spacer(Modifier.height(14.dp))
                    if (qrDto != null) {
                        UniVectorQrCode(
                            seed = qrSeed,
                            modifier = Modifier.size(200.dp),
                        )
                    } else {
                        Box(
                            modifier = Modifier
                                .size(200.dp)
                                .clip(RoundedCornerShape(16.dp))
                                .background(c.cardTonal),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = if (loadingQr) "Generando QR…" else "Toca renovar",
                                style = MaterialTheme.typography.bodySmall,
                                color = c.textMuted,
                            )
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = if (qrDto != null) "QR dinámico sin datos personales · renueva en ${remainingSec}s" else "Sin conexión con servidor",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (brightBoost) UniPalette.InkSecondary else c.textMuted,
                    )
                    Spacer(Modifier.height(14.dp))

                    // 1D Barcode fallback for physical barcode readers
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(0.86f)
                            .background(Color.White, RoundedCornerShape(10.dp))
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                    ) {
                        UniBarcodeView(
                            code = displayCode,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(38.dp),
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = displayName,
                        style = MaterialTheme.typography.titleLarge,
                        color = if (brightBoost) UniPalette.InkPrimary else c.textPrimary,
                    )
                    Text(
                        text = "Código $displayCode · $displayFaculty",
                        style = MaterialTheme.typography.bodyMedium,
                        color = if (brightBoost) UniPalette.InkSecondary else c.textSecondary,
                    )
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "Orden de llegada en mañana (IDA) y noche (RETORNO). Sin reserva ni ticket previo.",
                        style = MaterialTheme.typography.bodySmall,
                        color = if (brightBoost) UniPalette.InkMuted else c.textMuted,
                    )
                }
            }
        }

        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                UniSecondaryButton(
                    text = if (brightBoost) "Normal" else "Alto contraste",
                    icon = Icons.Rounded.BrightnessHigh,
                    onClick = onToggleBrightness,
                    modifier = Modifier.weight(1f),
                )
                UniPrimaryButton(
                    text = "Renovar QR",
                    onClick = { scope.launch { fetchFreshQr() } },
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

@Composable
private fun MisViajesView(
    viajes: List<TransporteViajeDto>,
    avisos: List<TransporteAvisoDto>,
    onRefresh: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors

    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 16.dp, bottom = 104.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text(
                        text = "Mis viajes",
                        style = MaterialTheme.typography.titleLarge,
                        color = c.textPrimary,
                    )
                    Text(
                        text = "Historial real de embarques y bajadas (${viajes.size})",
                        style = MaterialTheme.typography.bodySmall,
                        color = c.textSecondary,
                    )
                }
                Surface(
                    onClick = onRefresh,
                    shape = CircleShape,
                    color = c.cardElevated,
                    border = BorderStroke(1.dp, c.borderSubtle),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Refresh,
                        contentDescription = "Actualizar viajes",
                        tint = c.textPrimary,
                        modifier = Modifier.padding(9.dp).size(18.dp),
                    )
                }
            }
        }

        if (viajes.isEmpty()) {
            item {
                UniTonalCard {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.History,
                            contentDescription = null,
                            tint = c.textMuted,
                            modifier = Modifier.size(32.dp),
                        )
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = "Aún no registras viajes en La Burra",
                            style = MaterialTheme.typography.titleSmall,
                            color = c.textPrimary,
                        )
                        Text(
                            text = "Muestra tu QR o carné al abordar para que aparezcan aquí.",
                            style = MaterialTheme.typography.bodySmall,
                            color = c.textMuted,
                        )
                    }
                }
            }
        } else {
            items(viajes, key = { it.id }) { v ->
                val color = parseColorHex(v.colorHex)
                UniElevatedCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Box(modifier = Modifier.size(10.dp).clip(CircleShape).background(color))
                            Text(
                                text = "${v.rutaNombre} · ${v.direction}",
                                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                color = c.textPrimary,
                            )
                        }
                        UniBadgePill(
                            text = v.fecha,
                            containerColor = color.copy(alpha = 0.14f),
                            contentColor = color,
                        )
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(text = "SUBIDA", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                            Text(
                                text = "${formatLimaTime(v.subidaAt)} · ${v.paraderoSubida}",
                                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                                color = c.textPrimary,
                            )
                        }
                        Column(modifier = Modifier.weight(1f), horizontalAlignment = Alignment.End) {
                            Text(text = "BAJADA", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                            Text(
                                text = if (v.bajadaAt != null) "${formatLimaTime(v.bajadaAt)} · ${v.paraderoBajada}" else "Sin registro",
                                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                                color = if (v.bajadaAt != null) c.textPrimary else c.textMuted,
                            )
                        }
                    }
                }
            }
        }

        if (avisos.isNotEmpty()) {
            item {
                Text(
                    text = "Avisos del servicio",
                    style = MaterialTheme.typography.titleMedium,
                    color = c.textPrimary,
                    modifier = Modifier.padding(top = 6.dp),
                )
            }
            items(avisos, key = { it.id }) { a ->
                UniTonalCard {
                    Text(
                        text = "${a.rutaNombre} · ${a.severidad}",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (a.severidad == "URGENTE") UniPalette.Guinda700 else c.textMuted,
                    )
                    Text(
                        text = a.titulo,
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                        color = c.textPrimary,
                    )
                    Text(
                        text = a.mensaje,
                        style = MaterialTheme.typography.bodySmall,
                        color = c.textSecondary,
                    )
                }
            }
        }
    }
}

@Composable
private fun HorariosView(
    liveRutas: List<TransporteRutaDto>,
    selectedRouteSlug: String,
    selectedRouteName: String,
    selectedRouteZone: String,
    selectedRouteColor: Color,
    direction: String,
    activeSentido: TransporteSentidoDto?,
    onSelectRoute: (String) -> Unit,
    onSelectDirection: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors

    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(bottom = 104.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            RouteChipRow(
                liveRutas = liveRutas,
                selectedRouteSlug = selectedRouteSlug,
                onSelectRoute = onSelectRoute,
            )
        }

        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                listOf("IDA" to "Mañana (IDA)", "RETORNO" to "Noche (RETORNO)").forEach { (dir, label) ->
                    val selected = direction == dir
                    FilterChip(
                        selected = selected,
                        onClick = { onSelectDirection(dir) },
                        label = { Text(label, style = MaterialTheme.typography.labelMedium) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = selectedRouteColor,
                            selectedLabelColor = Color.White,
                        ),
                    )
                }
            }
        }

        item {
            UniElevatedCard(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "$selectedRouteName · $direction",
                            style = MaterialTheme.typography.titleLarge,
                            color = c.textPrimary,
                        )
                        Text(
                            text = "$selectedRouteZone · Punto UNI: ${activeSentido?.puntoUni ?: "Coliseo UNI"}",
                            style = MaterialTheme.typography.bodySmall,
                            color = c.textSecondary,
                        )
                    }
                    if (activeSentido?.horarioPorConfirmar == true) {
                        UniBadgePill(
                            text = "Por confirmar",
                            containerColor = c.warningSoft,
                            contentColor = c.warningText,
                        )
                    }
                }
                Spacer(Modifier.height(14.dp))

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(c.cardTonal)
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                ) {
                    Text(
                        text = "PARADERO",
                        style = MaterialTheme.typography.labelSmall,
                        color = c.textMuted,
                        modifier = Modifier.weight(1.5f),
                    )
                    Text(
                        text = "HORA EST.",
                        style = MaterialTheme.typography.labelSmall,
                        color = c.textMuted,
                        modifier = Modifier.weight(0.6f),
                    )
                    Text(
                        text = "+MIN",
                        style = MaterialTheme.typography.labelSmall,
                        color = c.textMuted,
                        modifier = Modifier.weight(0.4f),
                    )
                }

                Spacer(Modifier.height(4.dp))

                val stops = activeSentido?.paraderos.orEmpty()
                stops.forEachIndexed { idx, stop ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "${stop.seqOrder}. ${stop.name}",
                            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                            color = c.textPrimary,
                            modifier = Modifier.weight(1.5f),
                        )
                        Text(
                            text = stop.scheduledTime ?: "--:--",
                            style = MaterialTheme.typography.labelMedium,
                            color = selectedRouteColor,
                            modifier = Modifier.weight(0.6f),
                        )
                        Text(
                            text = "+${stop.minutesFromStart.toInt()}m",
                            style = MaterialTheme.typography.labelSmall,
                            color = c.textMuted,
                            modifier = Modifier.weight(0.4f),
                        )
                    }
                    if (idx < stops.lastIndex) {
                        HorizontalDivider(color = c.borderSubtle.copy(alpha = 0.5f))
                    }
                }
            }
        }
    }
}

@Composable
private fun RouteChipRow(
    liveRutas: List<TransporteRutaDto>,
    selectedRouteSlug: String,
    onSelectRoute: (String) -> Unit,
) {
    val c = UniTheme.colors
    LazyRow(
        contentPadding = PaddingValues(horizontal = 18.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (liveRutas.isNotEmpty()) {
            items(liveRutas, key = { it.id }) { route ->
                val selected = route.slug == selectedRouteSlug
                val col = parseColorHex(route.colorHex)
                FilterChip(
                    selected = selected,
                    onClick = { onSelectRoute(route.slug) },
                    label = { Text(text = route.name.removePrefix("Ruta "), style = MaterialTheme.typography.labelLarge) },
                    shape = RoundedCornerShape(12.dp),
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = col,
                        selectedLabelColor = Color.White,
                        containerColor = c.cardElevated,
                        labelColor = c.textSecondary,
                    ),
                )
            }
        } else {
            items(UniMockRepository.transportRoutes, key = { it.id }) { route ->
                val selected = route.id == selectedRouteSlug
                FilterChip(
                    selected = selected,
                    onClick = { onSelectRoute(route.id) },
                    label = { Text(text = route.shortName, style = MaterialTheme.typography.labelLarge) },
                    shape = RoundedCornerShape(12.dp),
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = route.color,
                        selectedLabelColor = Color.White,
                        containerColor = c.cardElevated,
                        labelColor = c.textSecondary,
                    ),
                )
            }
        }
    }
}

@Composable
private fun MapControlPill(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    contentDescription: String,
    onClick: () -> Unit,
    tint: Color = UniTheme.colors.textPrimary,
) {
    val c = UniTheme.colors
    Surface(
        onClick = onClick,
        modifier = Modifier.size(36.dp),
        shape = CircleShape,
        color = c.cardElevated.copy(alpha = 0.95f),
        shadowElevation = 4.dp,
        border = BorderStroke(1.dp, c.borderSubtle),
    ) {
        Box(contentAlignment = Alignment.Center) {
            Icon(icon, contentDescription = contentDescription, tint = tint, modifier = Modifier.size(18.dp))
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun LimaStreetMapWebView(
    liveRutas: List<TransporteRutaDto>,
    traslados: List<TransporteTrasladoDto>,
    routeId: String,
    selectedStopName: String,
    direction: String,
    onSelectRoute: (String) -> Unit,
    onSelectStop: (String) -> Unit,
    onWebViewReady: (WebView) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    var pageLoaded by remember { mutableStateOf(false) }
    var webViewRef by remember { mutableStateOf<WebView?>(null) }

    // Push live API catalog into Leaflet WebView when loaded or updated
    LaunchedEffect(pageLoaded, liveRutas) {
        if (!pageLoaded || liveRutas.isEmpty()) return@LaunchedEffect
        val geoObj = JSONObject()
        val metaObj = JSONObject()
        for (r in liveRutas) {
            val rObj = JSONObject()
            for ((key, s) in listOf("ida" to r.ida, "retorno" to r.retorno)) {
                if (s == null) continue
                val lineArr = JSONArray()
                s.polyline.forEach { (lat, lon) ->
                    lineArr.put(JSONArray().put(lat).put(lon))
                }
                val stopsArr = JSONArray()
                s.paraderos.forEach { p ->
                    stopsArr.put(JSONArray().put(p.name).put(p.lat).put(p.lon))
                }
                rObj.put(key, JSONObject().put("linea", lineArr).put("paraderos", stopsArr))
            }
            geoObj.put(r.slug, rObj)
            metaObj.put(
                r.slug,
                JSONObject()
                    .put("color", r.colorHex)
                    .put("unit", r.slug.uppercase().take(3))
                    .put("startOffset", 0.4),
            )
        }
        webViewRef?.evaluateJavascript("window.applyLiveCatalog($geoObj, $metaObj)", null)
    }

    // Push live GPS positions from ERP simulator / hardware
    LaunchedEffect(pageLoaded, traslados, direction) {
        if (!pageLoaded) return@LaunchedEffect
        val posObj = JSONObject()
        for (t in traslados) {
            val p = t.posicion ?: continue
            if (t.direction != direction && posObj.has(t.rutaSlug)) continue
            posObj.put(
                t.rutaSlug,
                JSONObject()
                    .put("lat", p.lat)
                    .put("lon", p.lon)
                    .put("heading", p.heading)
                    .put("unit", t.unidadCodigo ?: "BUS")
                    .put("sinSenal", p.sinSenal),
            )
        }
        if (posObj.length() > 0) {
            webViewRef?.evaluateJavascript("window.setLiveBuses($posObj)", null)
        }
    }

    LaunchedEffect(pageLoaded, routeId, selectedStopName, direction) {
        if (pageLoaded) {
            val safeStop = selectedStopName.replace("'", "\\'")
            webViewRef?.evaluateJavascript("window.setRouteState('$routeId', '$safeStop', true, '$direction')", null)
        }
    }

    DisposableEffect(Unit) {
        onDispose { webViewRef?.destroy() }
    }

    AndroidView(
        modifier = modifier,
        factory = {
            WebView(context).apply {
                layoutParams = ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                )
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.allowFileAccess = true
                settings.userAgentString = "UniEnTuManoAndroid/0.4 (https://uni.edu.pe)"
                addJavascriptInterface(
                    object {
                        @JavascriptInterface
                        fun onRouteSelected(rid: String) {
                            post { onSelectRoute(rid) }
                        }

                        @JavascriptInterface
                        fun onStopSelected(stopName: String) {
                            post { onSelectStop(stopName) }
                        }
                    },
                    "AndroidBridge",
                )
                webChromeClient = object : WebChromeClient() {
                    override fun onConsoleMessage(msg: ConsoleMessage): Boolean {
                        Log.d("BurraMap", "${msg.messageLevel()}: ${msg.message()} (${msg.lineNumber()})")
                        return true
                    }
                }
                webViewClient = object : WebViewClient() {
                    override fun shouldInterceptRequest(
                        view: WebView?,
                        request: WebResourceRequest?,
                    ): WebResourceResponse? {
                        val uri = request?.url ?: return null
                        if (uri.host == "uni-map.local") {
                            val assetName = uri.path?.trimStart('/') ?: return null
                            if (assetName == "favicon.ico") {
                                return WebResourceResponse("image/x-icon", null, null)
                            }
                            val mime = when {
                                assetName.endsWith(".html") -> "text/html"
                                assetName.endsWith(".js") -> "application/javascript"
                                assetName.endsWith(".css") -> "text/css"
                                else -> "application/octet-stream"
                            }
                            return runCatching {
                                WebResourceResponse(mime, "UTF-8", context.assets.open(assetName))
                            }.getOrNull()
                        }
                        return super.shouldInterceptRequest(view, request)
                    }

                    override fun onPageFinished(view: WebView?, url: String?) {
                        pageLoaded = true
                        onWebViewReady(this@apply)
                    }
                }
                webViewRef = this
                loadUrl("https://uni-map.local/burra_map.html")
            }
        },
    )
}
