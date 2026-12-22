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
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.DirectionsBus
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.SwapHoriz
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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import pe.edu.uni.entumano.core.designsystem.UniArchitecturalHero
import pe.edu.uni.entumano.core.designsystem.UniPalette
import pe.edu.uni.entumano.core.designsystem.UniTheme
import pe.edu.uni.entumano.core.designsystem.uniCanvasTexture
import pe.edu.uni.entumano.core.ui.UniBadgePill
import pe.edu.uni.entumano.core.ui.UniElevatedCard
import pe.edu.uni.entumano.core.ui.UniGlassIconButton
import pe.edu.uni.entumano.core.ui.UniSecondaryButton
import pe.edu.uni.entumano.core.ui.UniTonalCard
import pe.edu.uni.entumano.core.ui.UniVectorQrCode
import pe.edu.uni.entumano.data.mock.TransportRoute
import pe.edu.uni.entumano.data.mock.UniMockRepository
import pe.edu.uni.entumano.ui.TransporteSubTab
import pe.edu.uni.entumano.ui.UniAppUiState

@Composable
fun TransporteScreen(
    uiState: UniAppUiState,
    onSelectSubTab: (TransporteSubTab) -> Unit,
    onSelectRoute: (String) -> Unit,
    onSelectStop: (String) -> Unit,
    onToggleBrightness: () -> Unit,
    onBackHome: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val route = UniMockRepository.transportRoutes.find { it.id == uiState.selectedRouteId }
        ?: UniMockRepository.transportRoutes.first()
    val activeStop = route.stops.find { it.name == uiState.selectedStopName }
        ?: route.stops[route.stops.size / 2]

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
                            text = "${route.name} · Unidad ${route.unitCode}",
                            style = MaterialTheme.typography.bodySmall,
                            color = UniPalette.Dorado200,
                        )
                    }
                    UniBadgePill(
                        text = "${route.etaMinutes} min",
                        containerColor = Color.White.copy(alpha = 0.16f),
                        contentColor = Color.White,
                        showPulseDot = true,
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
                route = route,
                selectedStopName = activeStop.name,
                onSelectRoute = onSelectRoute,
                onSelectStop = onSelectStop,
                modifier = Modifier.weight(1f),
            )
            TransporteSubTab.TICKET -> NightTicketView(
                route = route,
                selectedStopName = activeStop.name,
                onSelectStop = onSelectStop,
                modifier = Modifier.weight(1f),
            )
            TransporteSubTab.MI_QR -> MiQrView(
                brightBoost = uiState.scannerBrightBoost,
                onToggleBrightness = onToggleBrightness,
                modifier = Modifier.weight(1f),
            )
            TransporteSubTab.HORARIOS -> HorariosView(
                route = route,
                onSelectRoute = onSelectRoute,
                modifier = Modifier.weight(1f),
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MiBusView(
    route: TransportRoute,
    selectedStopName: String,
    onSelectRoute: (String) -> Unit,
    onSelectStop: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    var stopsExpanded by remember { mutableStateOf(false) }
    var panelMinimized by remember { mutableStateOf(false) }
    var showStopPicker by remember { mutableStateOf(false) }
    var mapWebView by remember { mutableStateOf<WebView?>(null) }

    Box(modifier = modifier.fillMaxSize()) {
        // Full-width, full-height realistic street map with animated top-down UNI buses
        LimaStreetMapWebView(
            routeId = route.id,
            selectedStopName = selectedStopName,
            onSelectRoute = onSelectRoute,
            onSelectStop = onSelectStop,
            onWebViewReady = { mapWebView = it },
            modifier = Modifier.fillMaxSize(),
        )

        // Floating Route Chips & Telemetry Bar over top of map
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .align(Alignment.TopCenter),
        ) {
            RouteChipRow(
                selectedRouteId = route.id,
                onSelectRoute = onSelectRoute,
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                UniBadgePill(
                    text = "${route.unitCode} · ${route.plate} · ${route.occupancy}/${route.capacity}",
                    containerColor = c.cardElevated.copy(alpha = 0.95f),
                    contentColor = c.textPrimary,
                    leadingIcon = Icons.Rounded.DirectionsBus,
                    showPulseDot = true,
                )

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
                        tint = route.color,
                        onClick = { mapWebView?.evaluateJavascript("window.recenterRoute()", null) },
                    )
                }
            }
        }

        // Collapsible Floating Route Sheet docked at bottom over the map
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
                                    .background(route.color),
                            )
                            Text(
                                text = route.name,
                                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                color = c.textPrimary,
                            )
                            UniBadgePill(
                                text = "Llega en ${route.etaMinutes} min",
                                containerColor = route.color.copy(alpha = 0.14f),
                                contentColor = route.color,
                                showPulseDot = true,
                            )
                        }
                        if (!panelMinimized) {
                            Spacer(Modifier.height(2.dp))
                            Text(
                                text = "${route.zone} · Paradero: $selectedStopName",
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
                    Column(modifier = Modifier.padding(top = 12.dp)) {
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
                                    Icon(Icons.Rounded.LocationOn, contentDescription = null, tint = route.color)
                                    Column {
                                        Text(text = "Tu paradero", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                                        Text(text = selectedStopName, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                    }
                                }
                                Text(
                                    text = "Cambiar",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = route.color,
                                )
                            }
                        }

                        Spacer(Modifier.height(8.dp))

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .clickable { stopsExpanded = !stopsExpanded }
                                .padding(vertical = 4.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = "Ver recorrido completo (${route.stops.size} paraderos)",
                                style = MaterialTheme.typography.labelLarge,
                                color = route.color,
                            )
                            Icon(
                                imageVector = if (stopsExpanded) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                                contentDescription = null,
                                tint = route.color,
                            )
                        }

                        AnimatedVisibility(visible = stopsExpanded) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(max = 180.dp)
                                    .verticalScroll(rememberScrollState())
                                    .padding(top = 6.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                route.stops.forEachIndexed { idx, stop ->
                                    val isChosen = stop.name == selectedStopName
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(if (isChosen) route.color.copy(alpha = 0.10f) else Color.Transparent)
                                            .clickable { onSelectStop(stop.name) }
                                            .padding(horizontal = 10.dp, vertical = 6.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(if (isChosen) 10.dp else 7.dp)
                                                    .clip(CircleShape)
                                                    .background(if (isChosen) route.color else c.textMuted.copy(alpha = 0.5f)),
                                            )
                                            Text(
                                                text = "${idx + 1}. ${stop.name}",
                                                style = MaterialTheme.typography.bodySmall.copy(
                                                    fontWeight = if (isChosen) FontWeight.Bold else FontWeight.Normal,
                                                ),
                                                color = if (isChosen) route.color else c.textPrimary,
                                            )
                                        }
                                        Text(
                                            text = "${stop.ingresoTime} / ${stop.salidaTime}",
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
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { showStopPicker = false },
            sheetState = sheetState,
            containerColor = c.cardElevated,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp)
                    .padding(bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    text = "Selecciona tu paradero · ${route.name}",
                    style = MaterialTheme.typography.titleLarge,
                    color = c.textPrimary,
                )
                route.stops.forEach { stop ->
                    val chosen = stop.name == selectedStopName
                    Surface(
                        onClick = {
                            onSelectStop(stop.name)
                            showStopPicker = false
                        },
                        shape = RoundedCornerShape(12.dp),
                        color = if (chosen) route.color.copy(alpha = 0.14f) else c.cardTonal,
                        border = BorderStroke(1.dp, if (chosen) route.color else c.borderSubtle),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 11.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = stop.name,
                                style = MaterialTheme.typography.bodyMedium.copy(
                                    fontWeight = if (chosen) FontWeight.Bold else FontWeight.Normal,
                                ),
                                color = if (chosen) route.color else c.textPrimary,
                            )
                            Text(
                                text = "Salida ${stop.salidaTime}",
                                style = MaterialTheme.typography.labelMedium,
                                color = c.textMuted,
                            )
                        }
                    }
                }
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
    routeId: String,
    selectedStopName: String,
    onSelectRoute: (String) -> Unit,
    onSelectStop: (String) -> Unit,
    onWebViewReady: (WebView) -> Unit,
    modifier: Modifier = Modifier,
) {
    var pageLoaded by remember { mutableStateOf(false) }
    var webViewRef by remember { mutableStateOf<WebView?>(null) }

    LaunchedEffect(pageLoaded, routeId, selectedStopName) {
        if (pageLoaded) {
            val safeStop = selectedStopName.replace("'", "\\'")
            webViewRef?.evaluateJavascript("window.setRouteState('$routeId', '$safeStop', true)", null)
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            webViewRef?.destroy()
        }
    }

    AndroidView(
        modifier = modifier,
        factory = { context ->
            WebView(context).apply {
                layoutParams = ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                )
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.allowFileAccess = true
                settings.userAgentString = "UniEnTuManoAndroid/0.2 (https://uni.edu.pe)"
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
                            return try {
                                WebResourceResponse(mime, "UTF-8", context.assets.open(assetName))
                            } catch (e: Exception) {
                                Log.e("BurraMap", "Missing asset $assetName", e)
                                null
                            }
                        }
                        return super.shouldInterceptRequest(view, request)
                    }

                    override fun onPageFinished(view: WebView?, url: String?) {
                        pageLoaded = true
                        val safeStop = selectedStopName.replace("'", "\\'")
                        view?.evaluateJavascript("window.setRouteState('$routeId', '$safeStop', true)", null)
                    }
                }
                loadUrl("https://uni-map.local/burra_map.html")
                webViewRef = this
                onWebViewReady(this)
            }
        },
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NightTicketView(
    route: TransportRoute,
    selectedStopName: String,
    onSelectStop: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    var showStopSheet by remember { mutableStateOf(false) }
    val stopObj = route.stops.find { it.name == selectedStopName } ?: route.stops.first()

    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 18.dp, bottom = 104.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            UniElevatedCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    UniBadgePill(
                        text = "Ticket de la noche",
                        containerColor = route.color.copy(alpha = 0.14f),
                        contentColor = route.color,
                        showPulseDot = true,
                    )
                    UniBadgePill(
                        text = "Abre 16:00",
                        containerColor = c.cardTonal,
                        contentColor = c.textSecondary,
                    )
                }

                Spacer(Modifier.height(14.dp))
                Text(
                    text = "${route.name} · ${route.zone}",
                    style = MaterialTheme.typography.headlineMedium,
                    color = c.textPrimary,
                )
                Spacer(Modifier.height(14.dp))

                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Box(
                            modifier = Modifier
                                .size(12.dp)
                                .clip(CircleShape)
                                .background(UniPalette.Guinda700),
                        )
                        Box(
                            modifier = Modifier
                                .width(2.dp)
                                .height(38.dp)
                                .background(route.color.copy(alpha = 0.5f)),
                        )
                        Box(
                            modifier = Modifier
                                .size(12.dp)
                                .clip(CircleShape)
                                .background(route.color),
                        )
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(18.dp)) {
                        Column {
                            Text(
                                text = "EMBARQUE EN UNI · 20:15",
                                style = MaterialTheme.typography.labelSmall,
                                color = c.textMuted,
                            )
                            Text(
                                text = route.departurePoint,
                                style = MaterialTheme.typography.titleMedium,
                                color = c.textPrimary,
                            )
                        }
                        Column {
                            Text(
                                text = "TU BAJADA · ${stopObj.salidaTime}",
                                style = MaterialTheme.typography.labelSmall,
                                color = c.textMuted,
                            )
                            Text(
                                text = stopObj.name,
                                style = MaterialTheme.typography.titleMedium,
                                color = route.color,
                            )
                        }
                    }
                }

                Spacer(Modifier.height(16.dp))
                UniSecondaryButton(
                    text = "Cambiar paradero",
                    icon = Icons.Rounded.SwapHoriz,
                    contentColor = route.color,
                    onClick = { showStopSheet = true },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }

        item {
            UniTonalCard(containerColor = c.tealSoft, cornerRadius = 16.dp) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Rounded.Schedule, contentDescription = null, tint = c.tealText)
                    Text(
                        text = "Abordaje nocturno desde las 19:45. Presenta tu QR al subir a la unidad ${route.unitCode}.",
                        style = MaterialTheme.typography.bodySmall,
                        color = c.tealText,
                    )
                }
            }
        }
    }

    if (showStopSheet) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { showStopSheet = false },
            sheetState = sheetState,
            containerColor = c.cardElevated,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp)
                    .padding(bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(text = "Elegir paradero de bajada", style = MaterialTheme.typography.titleLarge, color = c.textPrimary)
                route.stops.dropLast(1).forEach { stop ->
                    val chosen = stop.name == selectedStopName
                    Surface(
                        onClick = {
                            onSelectStop(stop.name)
                            showStopSheet = false
                        },
                        shape = RoundedCornerShape(12.dp),
                        color = if (chosen) route.color.copy(alpha = 0.14f) else c.cardTonal,
                        border = BorderStroke(1.dp, if (chosen) route.color else c.borderSubtle),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 11.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(text = stop.name, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
                            Text(text = stop.salidaTime, style = MaterialTheme.typography.labelMedium, color = route.color)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MiQrView(
    brightBoost: Boolean,
    onToggleBrightness: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val student = UniMockRepository.student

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
                        text = "Matrícula ${student.term} vigente",
                        containerColor = c.successSoft,
                        contentColor = c.successText,
                        leadingIcon = Icons.Rounded.CheckCircle,
                    )
                    Spacer(Modifier.height(14.dp))
                    UniVectorQrCode(
                        seed = "UNI-BURRA-${student.code}-2026-II",
                        modifier = Modifier.size(205.dp),
                    )
                    Spacer(Modifier.height(14.dp))
                    Text(
                        text = student.fullName,
                        style = MaterialTheme.typography.titleLarge,
                        color = if (brightBoost) UniPalette.InkPrimary else c.textPrimary,
                    )
                    Text(
                        text = "Código ${student.code} · ${student.faculty}",
                        style = MaterialTheme.typography.bodyMedium,
                        color = if (brightBoost) UniPalette.InkSecondary else c.textSecondary,
                    )
                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = "Válido para embarque de ingreso (mañana) y retorno (noche).",
                        style = MaterialTheme.typography.bodySmall,
                        color = if (brightBoost) UniPalette.InkMuted else c.textMuted,
                    )
                }
            }
        }

        item {
            UniSecondaryButton(
                text = if (brightBoost) "Desactivar modo escáner" else "Modo escáner (alto contraste)",
                icon = Icons.Rounded.BrightnessHigh,
                onClick = onToggleBrightness,
                modifier = Modifier.fillMaxWidth(),
            )
        }

        item {
            UniElevatedCard {
                Text(
                    text = "Mis viajes recientes",
                    style = MaterialTheme.typography.titleMedium,
                    color = c.textPrimary,
                )
                Spacer(Modifier.height(10.dp))
                UniMockRepository.nightTrips.forEachIndexed { idx, trip ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 6.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column {
                            Text(
                                text = "${trip.routeName} · ${trip.stopName}",
                                style = MaterialTheme.typography.titleSmall,
                                color = c.textPrimary,
                            )
                            Text(
                                text = trip.date,
                                style = MaterialTheme.typography.bodySmall,
                                color = c.textMuted,
                            )
                        }
                        UniBadgePill(
                            text = trip.status,
                            containerColor = c.successSoft,
                            contentColor = c.successText,
                        )
                    }
                    if (idx < UniMockRepository.nightTrips.lastIndex) {
                        HorizontalDivider(color = c.borderSubtle.copy(alpha = 0.55f))
                    }
                }
            }
        }
    }
}

@Composable
private fun HorariosView(
    route: TransportRoute,
    onSelectRoute: (String) -> Unit,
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
                selectedRouteId = route.id,
                onSelectRoute = onSelectRoute,
            )
        }

        item {
            UniElevatedCard(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp),
            ) {
                Text(
                    text = "${route.name} · Paraderos",
                    style = MaterialTheme.typography.titleLarge,
                    color = c.textPrimary,
                )
                Text(
                    text = "${route.zone} · Punto UNI: ${route.departurePoint}",
                    style = MaterialTheme.typography.bodySmall,
                    color = c.textSecondary,
                )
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
                        modifier = Modifier.weight(1.4f),
                    )
                    Text(
                        text = "INGRESO",
                        style = MaterialTheme.typography.labelSmall,
                        color = c.textMuted,
                        modifier = Modifier.weight(0.6f),
                    )
                    Text(
                        text = "SALIDA",
                        style = MaterialTheme.typography.labelSmall,
                        color = c.textMuted,
                        modifier = Modifier.weight(0.6f),
                    )
                }

                Spacer(Modifier.height(4.dp))

                route.stops.forEachIndexed { idx, stop ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = stop.name,
                            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                            color = c.textPrimary,
                            modifier = Modifier.weight(1.4f),
                        )
                        Text(
                            text = stop.ingresoTime,
                            style = MaterialTheme.typography.labelMedium,
                            color = c.textSecondary,
                            modifier = Modifier.weight(0.6f),
                        )
                        Text(
                            text = stop.salidaTime,
                            style = MaterialTheme.typography.labelMedium,
                            color = route.color,
                            modifier = Modifier.weight(0.6f),
                        )
                    }
                    if (idx < route.stops.lastIndex) {
                        HorizontalDivider(color = c.borderSubtle.copy(alpha = 0.5f))
                    }
                }
            }
        }
    }
}

@Composable
private fun RouteChipRow(
    selectedRouteId: String,
    onSelectRoute: (String) -> Unit,
) {
    val c = UniTheme.colors
    LazyRow(
        contentPadding = PaddingValues(horizontal = 18.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        items(UniMockRepository.transportRoutes, key = { it.id }) { route ->
            val selected = route.id == selectedRouteId
            FilterChip(
                selected = selected,
                onClick = { onSelectRoute(route.id) },
                label = {
                    Text(
                        text = route.shortName,
                        style = MaterialTheme.typography.labelLarge,
                    )
                },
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
