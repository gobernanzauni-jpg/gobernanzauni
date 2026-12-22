package pe.edu.uni.entumano.feature.comedor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.runtime.LaunchedEffect
import kotlinx.coroutines.delay
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.ScrollableTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRowDefaults.SecondaryIndicator
import androidx.compose.material3.TabRowDefaults.tabIndicatorOffset
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import pe.edu.uni.entumano.core.designsystem.UniArchitecturalHero
import pe.edu.uni.entumano.core.designsystem.UniPalette
import pe.edu.uni.entumano.core.designsystem.UniTheme
import pe.edu.uni.entumano.core.designsystem.uniCanvasTexture
import pe.edu.uni.entumano.core.ui.UniBadgePill
import pe.edu.uni.entumano.core.ui.UniGlassIconButton
import pe.edu.uni.entumano.core.ui.UniPrimaryButton
import pe.edu.uni.entumano.core.ui.UniTonalCard
import pe.edu.uni.entumano.data.mock.ComedorMeal
import pe.edu.uni.entumano.data.mock.ComedorSlot
import pe.edu.uni.entumano.ui.ComedorSubTab
import pe.edu.uni.entumano.ui.UniAppUiState

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ComedorShellScreen(
    uiState: UniAppUiState,
    onSelectSubTab: (ComedorSubTab) -> Unit,
    onSelectMeal: (ComedorMeal) -> Unit,
    onOpenSacarTurno: () -> Unit,
    onToggleBrightness: () -> Unit,
    onChangeSlot: (ComedorSlot) -> Unit,
    onLiveChangeSlot: (ticketId: Int, newAreaId: Int, newTurnoProgramadoId: Int) -> Unit = { _, _, _ -> },
    onCancelReservation: () -> Unit,
    onChangeAbsencesPreview: (Int) -> Unit,
    onRefreshLive: () -> Unit = {},
    onBackHome: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    var showNotifications by remember { mutableStateOf(false) }

    // Keep live policy, hours, stock and ticket status synced in near real-time while in Comedor
    LaunchedEffect(uiState.authToken) {
        if (!uiState.authToken.isNullOrBlank()) {
            onRefreshLive()
            while (true) {
                delay(10_000)
                onRefreshLive()
            }
        }
    }

    val activeSvc = uiState.serviceForMeal(uiState.selectedMeal)
    val activePolicy = activeSvc?.policy
    val alertRows = buildList {
        if (activePolicy != null) {
            if (activePolicy.requiereReserva) {
                val openSala = activeSvc.openSalaTime.ifBlank { activePolicy.horaInicioReserva }
                add(openSala to "Sala de espera de ${activeSvc.nombreServicio} habilitada (${activePolicy.minutosAperturaSala} min antes).")
                add(activePolicy.horaInicioReserva to "Inicia reserva de turnos (${activePolicy.horaInicioReserva} – ${activePolicy.horaFinReserva}).")
                add(activePolicy.horaFinCambio to "Límite para cambiar o cancelar turno (${activePolicy.horaInicioCambio} – ${activePolicy.horaFinCambio}).")
                add(activePolicy.horaInicioServicio to "Ingreso presencial al servicio (${activePolicy.horaInicioServicio} – ${activePolicy.horaFinServicio}).")
                activePolicy.horaInicioTurnoLibre?.let { tl ->
                    add(tl to "Se habilita Turno Libre según bolsa disponible (${activeSvc.racionesTurnoLibre} raciones).")
                }
            } else {
                add(activePolicy.horaInicioServicio to "${activeSvc.nombreServicio} sin reserva (${activePolicy.horaInicioServicio} – ${activePolicy.horaFinServicio}).")
            }
        } else {
            add("--:--" to "Sincronizando horarios desde el ERP del comedor…")
        }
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
                            text = "Comedor UNI",
                            style = MaterialTheme.typography.titleLarge,
                            color = Color.White,
                        )
                        Text(
                            text = uiState.liveComedorHoy?.let { "${it.fecha} · ${it.periodCode}" } ?: "Viernes 11 de diciembre",
                            style = MaterialTheme.typography.bodySmall,
                            color = UniPalette.Dorado200,
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        UniGlassIconButton(
                            icon = Icons.Rounded.Refresh,
                            contentDescription = "Actualizar horarios",
                            onClick = onRefreshLive,
                        )
                        UniGlassIconButton(
                            icon = Icons.Rounded.Notifications,
                            contentDescription = "Avisos de hoy",
                            badgeCount = alertRows.size,
                            onClick = { showNotifications = true },
                        )
                    }
                }

                ScrollableTabRow(
                    selectedTabIndex = ComedorSubTab.entries.indexOf(uiState.activeComedorTab),
                    containerColor = Color.Transparent,
                    contentColor = Color.White,
                    edgePadding = 14.dp,
                    divider = {},
                    indicator = { tabPositions ->
                        val idx = ComedorSubTab.entries.indexOf(uiState.activeComedorTab)
                        if (idx in tabPositions.indices) {
                            SecondaryIndicator(
                                modifier = Modifier.tabIndicatorOffset(tabPositions[idx]),
                                height = 3.dp,
                                color = UniPalette.Dorado400,
                            )
                        }
                    },
                ) {
                    ComedorSubTab.entries.forEach { tab ->
                        val selected = tab == uiState.activeComedorTab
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

        when (uiState.activeComedorTab) {
            ComedorSubTab.HOY -> ComedorHoyView(
                uiState = uiState,
                onSelectMeal = onSelectMeal,
                onOpenMenu = { onSelectSubTab(ComedorSubTab.MENU) },
                onOpenSacarTurno = onOpenSacarTurno,
                onOpenTicket = { onSelectSubTab(ComedorSubTab.MI_TICKET) },
                modifier = Modifier.weight(1f),
            )
            ComedorSubTab.MENU -> MenuView(
                selectedMeal = uiState.selectedMeal,
                onSelectMeal = onSelectMeal,
                modifier = Modifier.weight(1f),
            )
            ComedorSubTab.MI_TICKET -> MiTicketView(
                uiState = uiState,
                onToggleBrightness = onToggleBrightness,
                onChangeSlot = onChangeSlot,
                onLiveChangeSlot = onLiveChangeSlot,
                onCancelReservation = onCancelReservation,
                onOpenSacarTurno = onOpenSacarTurno,
                modifier = Modifier.weight(1f),
            )
            ComedorSubTab.MI_ASISTENCIA -> MiAsistenciaView(
                absencesCount = uiState.liveAsistencia?.faltas ?: uiState.absencesCount,
                liveAsistencia = uiState.liveAsistencia,
                onChangeAbsencesPreview = onChangeAbsencesPreview,
                modifier = Modifier.weight(1f),
            )
        }
    }

    if (showNotifications) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { showNotifications = false },
            sheetState = sheetState,
            containerColor = c.cardElevated,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp)
                    .padding(bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    text = "Avisos del Comedor hoy",
                    style = MaterialTheme.typography.headlineMedium,
                    color = c.textPrimary,
                )
                alertRows.forEach { (hour, msg) ->
                    NotificationAlertRow(hour, msg)
                }
                Spacer(Modifier.height(6.dp))
                UniPrimaryButton(
                    text = "Cerrar",
                    onClick = { showNotifications = false },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

@Composable
private fun NotificationAlertRow(hour: String, message: String) {
    val c = UniTheme.colors
    UniTonalCard(cornerRadius = 14.dp, modifier = Modifier.fillMaxWidth()) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            UniBadgePill(text = hour, containerColor = c.guindaTint, contentColor = c.guindaPrimary)
            Text(text = message, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        }
    }
}
