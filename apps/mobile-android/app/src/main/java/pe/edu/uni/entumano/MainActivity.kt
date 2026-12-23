package pe.edu.uni.entumano

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Explore
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Campaign
import androidx.compose.material.icons.rounded.DirectionsBus
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Restaurant
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import pe.edu.uni.entumano.data.remote.UniApiClient
import pe.edu.uni.entumano.core.designsystem.UniEnTuManoTheme
import pe.edu.uni.entumano.core.designsystem.UniPalette
import pe.edu.uni.entumano.core.designsystem.UniTheme
import pe.edu.uni.entumano.core.ui.rememberRectorAudioPlayer
import pe.edu.uni.entumano.data.mock.StudentProfileMode
import pe.edu.uni.entumano.data.mock.UniMockRepository
import pe.edu.uni.entumano.feature.auth.LoginScreen
import pe.edu.uni.entumano.feature.comedor.ComedorShellScreen
import pe.edu.uni.entumano.feature.comedor.SacarTurnoScreen
import pe.edu.uni.entumano.feature.inicio.AvisosScreen
import pe.edu.uni.entumano.feature.inicio.FavoritosScreen
import pe.edu.uni.entumano.feature.inicio.PerfilScreen
import pe.edu.uni.entumano.feature.inicio.PortalScreen
import pe.edu.uni.entumano.feature.inicio.RectoradoScreen
import pe.edu.uni.entumano.feature.transporte.TransporteScreen
import pe.edu.uni.entumano.ui.ActiveServiceView
import pe.edu.uni.entumano.ui.ComedorSubTab
import pe.edu.uni.entumano.ui.MainShellTab
import pe.edu.uni.entumano.ui.TicketReservation
import pe.edu.uni.entumano.ui.TransporteSubTab
import pe.edu.uni.entumano.ui.UniAppUiState

private enum class FullScreenOverlay { NONE, RECTORADO, SACAR_TURNO }

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            UniEnTuManoApp()
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun UniEnTuManoApp() {
    var uiState by remember { mutableStateOf(UniAppUiState()) }
    var overlay by remember { mutableStateOf(FullScreenOverlay.NONE) }
    var showQuickActions by remember { mutableStateOf(false) }
    val systemDark = isSystemInDarkTheme()
    val snackbarHostState = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()

    fun notify(message: String) {
        scope.launch {
            snackbarHostState.currentSnackbarData?.dismiss()
            snackbarHostState.showSnackbar(message)
        }
    }

    fun refreshLiveComedor(
        token: String? = uiState.authToken,
        period: String? = uiState.periodCode,
        silent: Boolean = false,
    ) {
        if (token.isNullOrBlank()) return
        scope.launch {
            if (!silent) {
                uiState = uiState.copy(isComedorLoading = true)
            }
            val hoyRes = UniApiClient.getComedorHoy(token, period)
            val asistRes = if (!silent) UniApiClient.getMiAsistencia(token, period) else null
            var next = if (!silent) uiState.copy(isComedorLoading = false) else uiState
            if (hoyRes.ok && hoyRes.data != null) {
                next = next.copy(liveComedorHoy = hoyRes.data)
                val activeMealSvc = next.serviceForMeal(next.selectedMeal)
                val liveT = activeMealSvc?.ticket
                next = next.copy(
                    reservation = liveT?.let {
                        TicketReservation(
                            area = it.idArea,
                            slotNumber = it.turnoNumero,
                            timeRange = it.timeRange,
                            meal = next.selectedMeal,
                            isCanceled = it.idEstado == 8,
                        )
                    }
                )
            }
            if (asistRes != null && asistRes.ok && asistRes.data != null) {
                next = next.copy(liveAsistencia = asistRes.data, absencesCount = asistRes.data.faltas)
            }
            uiState = next
        }
    }

    fun openService(service: ActiveServiceView) {
        if (uiState.profileMode == StudentProfileMode.SIN_MATRICULA) {
            notify("Matrícula sin vigencia para acceder a este servicio.")
        } else {
            uiState = uiState.copy(activeService = service)
        }
    }

    UniEnTuManoTheme(darkTheme = uiState.forceDarkTheme ?: systemDark) {
        val c = UniTheme.colors

        if (!uiState.isLoggedIn) {
            LoginScreen(
                onAuthenticated = { session ->
                    uiState = uiState.copy(
                        isLoggedIn = true,
                        authToken = session.token,
                        periodCode = session.periodCode,
                        profileMode = session.profileMode,
                        studentCode = session.student.codAlumno,
                        studentFullName = session.student.fullName,
                        studentFirstName = session.student.nombre,
                        studentFaculty = session.student.facultadAbreviatura,
                        studentSpecialty = session.student.especialidad,
                        studentEmail = session.student.email.orEmpty(),
                        studentInitials = session.student.initials,
                        reservation = null,
                        activeMainTab = MainShellTab.INICIO,
                        activeService = ActiveServiceView.NONE,
                    )
                    refreshLiveComedor(session.token, session.periodCode)
                },
            )
        } else {
            val rectorAudio = rememberRectorAudioPlayer()
            AnimatedContent(targetState = overlay, label = "overlayNav") { currentOverlay ->
                when (currentOverlay) {
                    FullScreenOverlay.RECTORADO -> {
                        RectoradoScreen(
                            audio = rectorAudio,
                            onBack = {
                                uiState = uiState.copy(rectoradoRead = true)
                                overlay = FullScreenOverlay.NONE
                            },
                        )
                    }

                    FullScreenOverlay.SACAR_TURNO -> {
                        val liveMealSvc = uiState.serviceForMeal(uiState.selectedMeal)
                        SacarTurnoScreen(
                            onBack = { overlay = FullScreenOverlay.NONE },
                            authToken = uiState.authToken,
                            idProgramacion = liveMealSvc?.idProgramacion,
                            serviceName = liveMealSvc?.nombreServicio ?: uiState.selectedMeal.label,
                            fechaLabel = uiState.liveComedorHoy?.fecha ?: "Hoy",
                            onLiveReservationConfirmed = { areaLabel, timeRange ->
                                overlay = FullScreenOverlay.NONE
                                uiState = uiState.copy(
                                    activeService = ActiveServiceView.COMEDOR,
                                    activeComedorTab = ComedorSubTab.MI_TICKET,
                                )
                                refreshLiveComedor()
                                notify("Reserva confirmada: Área $areaLabel · $timeRange")
                            },
                            onConfirmReservation = { area, slot ->
                                uiState = uiState.copy(
                                    reservation = TicketReservation(
                                        area = area,
                                        slotNumber = slot.number,
                                        timeRange = slot.timeRange,
                                        meal = uiState.selectedMeal,
                                        isCanceled = false,
                                    ),
                                    activeService = ActiveServiceView.COMEDOR,
                                    activeComedorTab = ComedorSubTab.MI_TICKET,
                                )
                                overlay = FullScreenOverlay.NONE
                                notify("Reserva confirmada: Área $area · ${slot.timeRange}")
                            },
                        )
                    }

                    FullScreenOverlay.NONE -> {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .background(c.canvas),
                        ) {
                            Box(modifier = Modifier.fillMaxSize()) {
                                when (uiState.activeService) {
                                    ActiveServiceView.COMEDOR -> ComedorShellScreen(
                                        uiState = uiState,
                                        onSelectSubTab = { sub ->
                                            uiState = uiState.copy(activeComedorTab = sub)
                                        },
                                        onSelectMeal = { meal ->
                                            uiState = uiState.copy(selectedMeal = meal)
                                        },
                                        onOpenSacarTurno = { overlay = FullScreenOverlay.SACAR_TURNO },
                                        onToggleBrightness = {
                                            uiState = uiState.copy(scannerBrightBoost = !uiState.scannerBrightBoost)
                                        },
                                        onChangeSlot = { newSlot ->
                                            val current = uiState.reservation
                                            if (current != null) {
                                                uiState = uiState.copy(
                                                    reservation = current.copy(
                                                        slotNumber = newSlot.number,
                                                        timeRange = newSlot.timeRange,
                                                    ),
                                                )
                                                notify("Horario cambiado a ${newSlot.timeRange}")
                                            }
                                        },
                                        onLiveChangeSlot = { ticketId, newAreaId, newTurnoId ->
                                            val tok = uiState.authToken
                                            if (!tok.isNullOrBlank()) {
                                                scope.launch {
                                                    val res = UniApiClient.changeTicketSlot(tok, ticketId, newAreaId, newTurnoId)
                                                    if (res.ok) {
                                                        refreshLiveComedor()
                                                        notify("Turno cambiado. Tu QR anterior quedó inválido.")
                                                    } else {
                                                        notify(res.errorMessage ?: "No se pudo cambiar de turno.")
                                                    }
                                                }
                                            }
                                        },
                                        onCancelReservation = {
                                            val tok = uiState.authToken
                                            val liveTicket = uiState.serviceForMeal(uiState.selectedMeal)?.ticket
                                            if (!tok.isNullOrBlank() && liveTicket != null) {
                                                scope.launch {
                                                    val res = UniApiClient.cancelTicket(tok, liveTicket.id)
                                                    if (res.ok) {
                                                        refreshLiveComedor()
                                                        notify("Reserva cancelada. Cupo liberado al Turno Libre.")
                                                    } else {
                                                        notify(res.errorMessage ?: "No se pudo cancelar.")
                                                    }
                                                }
                                            } else {
                                                val current = uiState.reservation
                                                if (current != null) {
                                                    uiState = uiState.copy(
                                                        reservation = current.copy(isCanceled = true),
                                                    )
                                                    notify("Reserva cancelada. Cupo liberado al Turno Libre.")
                                                }
                                            }
                                        },
                                        onRefreshLive = { refreshLiveComedor(silent = true) },
                                        onChangeAbsencesPreview = { count ->
                                            uiState = uiState.copy(absencesCount = count)
                                        },
                                        onBackHome = {
                                            uiState = uiState.copy(activeService = ActiveServiceView.NONE)
                                        },
                                    )

                                    ActiveServiceView.TRANSPORTE -> TransporteScreen(
                                        uiState = uiState,
                                        onSelectSubTab = { sub ->
                                            uiState = uiState.copy(activeTransporteTab = sub)
                                        },
                                        onSelectRoute = { routeId ->
                                            val liveRuta = uiState.transportesCatalogo?.rutas?.find { it.slug == routeId }
                                            val defaultStop = liveRuta?.sentido(uiState.transportesDirection)?.paraderos?.firstOrNull()?.name
                                                ?: UniMockRepository.transportRoutes.find { it.id == routeId }?.stops?.firstOrNull()?.name
                                                ?: uiState.selectedStopName
                                            uiState = uiState.copy(
                                                selectedRouteId = routeId,
                                                selectedStopName = defaultStop,
                                            )
                                        },
                                        onSelectStop = { stop ->
                                            uiState = uiState.copy(selectedStopName = stop)
                                            notify("Paradero seleccionado: $stop")
                                        },
                                        onSelectDirection = { dir ->
                                            uiState = uiState.copy(transportesDirection = dir)
                                        },
                                        onToggleBrightness = {
                                            uiState = uiState.copy(scannerBrightBoost = !uiState.scannerBrightBoost)
                                        },
                                        onCatalogLoaded = { cat ->
                                            uiState = uiState.copy(transportesCatalogo = cat)
                                        },
                                        onTrasladosLoaded = { tr ->
                                            uiState = uiState.copy(transportesTraslados = tr)
                                        },
                                        onViajesLoaded = { vj ->
                                            uiState = uiState.copy(transportesViajes = vj)
                                        },
                                        onAvisosLoaded = { av ->
                                            uiState = uiState.copy(transportesAvisos = av)
                                        },
                                        onQrLoaded = { qr ->
                                            uiState = uiState.copy(transportesQr = qr)
                                        },
                                        onHabilitadoLoaded = { ok ->
                                            uiState = uiState.copy(transportesHabilitado = ok)
                                        },
                                        onNotify = ::notify,
                                        onBackHome = {
                                            uiState = uiState.copy(activeService = ActiveServiceView.NONE)
                                        },
                                    )

                                    ActiveServiceView.NONE -> when (uiState.activeMainTab) {
                                        MainShellTab.INICIO -> PortalScreen(
                                            uiState = uiState,
                                            rectorAudio = rectorAudio,
                                            onOpenRectorado = { overlay = FullScreenOverlay.RECTORADO },
                                            onOpenComedor = {
                                                uiState = uiState.copy(
                                                    activeService = ActiveServiceView.COMEDOR,
                                                    activeComedorTab = ComedorSubTab.HOY,
                                                )
                                            },
                                            onOpenTransporte = {
                                                uiState = uiState.copy(
                                                    activeService = ActiveServiceView.TRANSPORTE,
                                                    activeTransporteTab = TransporteSubTab.MI_BUS,
                                                )
                                            },
                                            onOpenAvisos = {
                                                uiState = uiState.copy(activeMainTab = MainShellTab.EXPLORAR)
                                            },
                                            onChangeProfileMode = { mode ->
                                                uiState = uiState.copy(profileMode = mode)
                                                notify("Modo de vista: ${mode.label}")
                                            },
                                            onToggleDarkMode = { dark ->
                                                uiState = uiState.copy(forceDarkTheme = dark)
                                            },
                                            onLogout = {
                                                uiState = UniAppUiState(isLoggedIn = false)
                                            },
                                        )

                                        MainShellTab.EXPLORAR -> AvisosScreen(
                                            selectedFilter = uiState.avisoFilter,
                                            savedIds = uiState.savedAvisos,
                                            onSelectFilter = { filter ->
                                                uiState = uiState.copy(avisoFilter = filter)
                                            },
                                            onToggleSave = { id ->
                                                val next = if (id in uiState.savedAvisos) {
                                                    uiState.savedAvisos - id
                                                } else {
                                                    uiState.savedAvisos + id
                                                }
                                                uiState = uiState.copy(savedAvisos = next)
                                                notify(
                                                    if (id in next) "Guardado en tus favoritos" else "Quitado de tus favoritos",
                                                )
                                            },
                                        )

                                        MainShellTab.FAVORITOS -> FavoritosScreen(
                                            favoriteServiceIds = uiState.favoriteServiceIds,
                                            savedAvisoIds = uiState.savedAvisos,
                                            blockedPhase1 = uiState.profileMode == StudentProfileMode.SIN_MATRICULA,
                                            onOpenService = { serviceId ->
                                                when (serviceId) {
                                                    "comedor" -> openService(ActiveServiceView.COMEDOR)
                                                    "transporte" -> openService(ActiveServiceView.TRANSPORTE)
                                                }
                                            },
                                            onToggleFavoriteService = { serviceId ->
                                                val next = if (serviceId in uiState.favoriteServiceIds) {
                                                    uiState.favoriteServiceIds - serviceId
                                                } else {
                                                    uiState.favoriteServiceIds + serviceId
                                                }
                                                uiState = uiState.copy(favoriteServiceIds = next)
                                            },
                                            onToggleSaveAviso = { id ->
                                                uiState = uiState.copy(savedAvisos = uiState.savedAvisos - id)
                                            },
                                        )

                                        MainShellTab.PERFIL -> PerfilScreen(
                                            uiState = uiState,
                                            onChangeProfileMode = { mode ->
                                                uiState = uiState.copy(profileMode = mode)
                                                notify("Modo de vista: ${mode.label}")
                                            },
                                            onToggleDarkMode = { dark ->
                                                uiState = uiState.copy(forceDarkTheme = dark)
                                            },
                                            onLogout = {
                                                uiState = UniAppUiState(isLoggedIn = false)
                                            },
                                        )
                                    }
                                }
                            }

                            SnackbarHost(
                                hostState = snackbarHostState,
                                modifier = Modifier
                                    .align(Alignment.BottomCenter)
                                    .navigationBarsPadding()
                                    .padding(bottom = 92.dp),
                            )

                            FloatingPillNavigationBar(
                                activeTab = if (uiState.activeService == ActiveServiceView.NONE) {
                                    uiState.activeMainTab
                                } else {
                                    null
                                },
                                onSelectTab = { tab ->
                                    uiState = uiState.copy(
                                        activeMainTab = tab,
                                        activeService = ActiveServiceView.NONE,
                                    )
                                },
                                onCenterActionClick = { showQuickActions = true },
                                modifier = Modifier
                                    .align(Alignment.BottomCenter)
                                    .navigationBarsPadding()
                                    .padding(horizontal = 16.dp, vertical = 10.dp),
                            )

                            if (showQuickActions) {
                                ModalBottomSheet(
                                    onDismissRequest = { showQuickActions = false },
                                    sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
                                    containerColor = c.cardElevated,
                                ) {
                                    QuickActionsSheetContent(
                                        onOpenComedor = {
                                            showQuickActions = false
                                            openService(ActiveServiceView.COMEDOR)
                                        },
                                        onOpenTransporte = {
                                            showQuickActions = false
                                            openService(ActiveServiceView.TRANSPORTE)
                                        },
                                        onOpenQr = {
                                            showQuickActions = false
                                            if (uiState.profileMode == StudentProfileMode.SIN_MATRICULA) {
                                                notify("Matrícula sin vigencia para mostrar QR.")
                                            } else {
                                                uiState = uiState.copy(
                                                    activeService = ActiveServiceView.TRANSPORTE,
                                                    activeTransporteTab = TransporteSubTab.MI_QR,
                                                )
                                            }
                                        },
                                        onOpenRectorado = {
                                            showQuickActions = false
                                            overlay = FullScreenOverlay.RECTORADO
                                        },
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

@Composable
private fun FloatingPillNavigationBar(
    activeTab: MainShellTab?,
    onSelectTab: (MainShellTab) -> Unit,
    onCenterActionClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors

    Box(
        modifier = modifier.fillMaxWidth(),
        contentAlignment = Alignment.Center,
    ) {
        // Horizontal floating pill dock matching Option 2 (soft tonal pill on active tab + center gap)
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .shadow(
                    elevation = 18.dp,
                    shape = CircleShape,
                    ambientColor = Color.Black.copy(alpha = 0.16f),
                    spotColor = Color.Black.copy(alpha = 0.14f),
                ),
            shape = CircleShape,
            color = c.cardElevated.copy(alpha = 0.97f),
            border = BorderStroke(
                1.dp,
                if (c.isDark) Color.White.copy(alpha = 0.14f) else Color.White.copy(alpha = 0.9f),
            ),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                PillNavTabItem(
                    tab = MainShellTab.INICIO,
                    selected = activeTab == MainShellTab.INICIO,
                    activeIcon = Icons.Rounded.Home,
                    inactiveIcon = Icons.Outlined.Home,
                    onClick = { onSelectTab(MainShellTab.INICIO) },
                    modifier = Modifier.weight(1f),
                )
                PillNavTabItem(
                    tab = MainShellTab.EXPLORAR,
                    selected = activeTab == MainShellTab.EXPLORAR,
                    activeIcon = Icons.Rounded.Explore,
                    inactiveIcon = Icons.Outlined.Explore,
                    onClick = { onSelectTab(MainShellTab.EXPLORAR) },
                    modifier = Modifier.weight(1f),
                )

                // Breathing space for the elevated central action button
                Spacer(Modifier.width(64.dp))

                PillNavTabItem(
                    tab = MainShellTab.FAVORITOS,
                    selected = activeTab == MainShellTab.FAVORITOS,
                    activeIcon = Icons.Rounded.Favorite,
                    inactiveIcon = Icons.Outlined.FavoriteBorder,
                    onClick = { onSelectTab(MainShellTab.FAVORITOS) },
                    modifier = Modifier.weight(1f),
                )
                PillNavTabItem(
                    tab = MainShellTab.PERFIL,
                    selected = activeTab == MainShellTab.PERFIL,
                    activeIcon = Icons.Rounded.Person,
                    inactiveIcon = Icons.Outlined.Person,
                    onClick = { onSelectTab(MainShellTab.PERFIL) },
                    modifier = Modifier.weight(1f),
                )
            }
        }

        // Elevated central circular action button in UNI Guinda + Dorado identity
        Box(
            modifier = Modifier
                .size(56.dp)
                .shadow(
                    elevation = 14.dp,
                    shape = CircleShape,
                    ambientColor = UniPalette.Guinda700.copy(alpha = 0.55f),
                    spotColor = UniPalette.Guinda700.copy(alpha = 0.55f),
                )
                .clip(CircleShape)
                .background(
                    Brush.linearGradient(
                        colors = listOf(UniPalette.Guinda600, UniPalette.Guinda800),
                    ),
                )
                .border(
                    width = 1.6.dp,
                    brush = Brush.linearGradient(
                        colors = listOf(UniPalette.Dorado200, UniPalette.Dorado400),
                    ),
                    shape = CircleShape,
                )
                .clickable(onClick = onCenterActionClick),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = Icons.Rounded.Add,
                contentDescription = "Accesos rápidos",
                tint = Color.White,
                modifier = Modifier.size(28.dp),
            )
        }
    }
}

@Composable
private fun PillNavTabItem(
    tab: MainShellTab,
    selected: Boolean,
    activeIcon: ImageVector,
    inactiveIcon: ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val interactionSource = remember { MutableInteractionSource() }

    val pillBg by animateColorAsState(
        targetValue = when {
            selected && c.isDark -> UniPalette.Guinda600.copy(alpha = 0.30f)
            selected -> UniPalette.Guinda100
            else -> Color.Transparent
        },
        label = "tabPillBg",
    )
    val contentTint by animateColorAsState(
        targetValue = when {
            selected && c.isDark -> UniPalette.Dorado200
            selected -> UniPalette.Guinda700
            else -> c.textSecondary
        },
        label = "tabContentTint",
    )
    val scale by animateFloatAsState(
        targetValue = if (selected) 1f else 0.96f,
        animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
        label = "tabScale",
    )

    Column(
        modifier = modifier
            .scale(scale)
            .clip(RoundedCornerShape(20.dp))
            .background(pillBg)
            .clickable(
                interactionSource = interactionSource,
                indication = null,
                onClick = onClick,
            )
            .padding(vertical = 7.dp, horizontal = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(
            imageVector = if (selected) activeIcon else inactiveIcon,
            contentDescription = tab.label,
            tint = contentTint,
            modifier = Modifier.size(21.dp),
        )
        Spacer(Modifier.height(2.dp))
        Text(
            text = tab.label,
            style = MaterialTheme.typography.labelSmall.copy(
                fontSize = 10.5.sp,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            ),
            color = contentTint,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun QuickActionsSheetContent(
    onOpenComedor: () -> Unit,
    onOpenTransporte: () -> Unit,
    onOpenQr: () -> Unit,
    onOpenRectorado: () -> Unit,
) {
    val c = UniTheme.colors
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = 20.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(
            text = "Accesos rápidos",
            style = MaterialTheme.typography.titleLarge,
            color = c.textPrimary,
        )
        Text(
            text = "Abre directo tus servicios prioritarios UNI",
            style = MaterialTheme.typography.bodySmall,
            color = c.textSecondary,
        )
        Spacer(Modifier.height(4.dp))

        QuickActionRow(
            icon = Icons.Rounded.QrCode2,
            title = "Mi QR universitario",
            subtitle = "Pase digital para abordaje y validación",
            onClick = onOpenQr,
        )
        QuickActionRow(
            icon = Icons.Rounded.Restaurant,
            title = "Comedor Universitario",
            subtitle = "Menú del día, turno y ticket",
            onClick = onOpenComedor,
        )
        QuickActionRow(
            icon = Icons.Rounded.DirectionsBus,
            title = "Transporte La Burra",
            subtitle = "Mapa en vivo de buses y paraderos",
            onClick = onOpenTransporte,
        )
        QuickActionRow(
            icon = Icons.Rounded.Campaign,
            title = "Mensaje del Rectorado",
            subtitle = "Escuchar audio y leer comunicado",
            onClick = onOpenRectorado,
        )
        Spacer(Modifier.height(8.dp))
    }
}

@Composable
private fun QuickActionRow(
    icon: ImageVector,
    title: String,
    subtitle: String,
    onClick: () -> Unit,
) {
    val c = UniTheme.colors
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        color = c.cardTonal,
        border = BorderStroke(1.dp, c.borderSubtle.copy(alpha = 0.6f)),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(c.guindaTint),
                contentAlignment = Alignment.Center,
            ) {
                Icon(icon, contentDescription = null, tint = c.guindaPrimary, modifier = Modifier.size(20.dp))
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                    color = c.textPrimary,
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = c.textSecondary,
                )
            }
        }
    }
}
