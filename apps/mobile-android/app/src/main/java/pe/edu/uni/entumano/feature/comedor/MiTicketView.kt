package pe.edu.uni.entumano.feature.comedor

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BrightnessHigh
import androidx.compose.material.icons.rounded.Cancel
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import pe.edu.uni.entumano.core.designsystem.TabularKpiStyle
import pe.edu.uni.entumano.core.designsystem.UniPalette
import pe.edu.uni.entumano.core.designsystem.UniTheme
import pe.edu.uni.entumano.core.ui.PerforatedTicketShape
import pe.edu.uni.entumano.core.ui.UniBadgePill
import pe.edu.uni.entumano.core.ui.UniBarcodeView
import pe.edu.uni.entumano.core.ui.UniPrimaryButton
import pe.edu.uni.entumano.core.ui.UniSecondaryButton
import pe.edu.uni.entumano.core.ui.UniTicketTearDivider
import pe.edu.uni.entumano.core.ui.UniTonalCard
import pe.edu.uni.entumano.core.ui.UniVectorQrCode
import pe.edu.uni.entumano.data.mock.ComedorSlot
import pe.edu.uni.entumano.data.mock.StudentProfileMode
import pe.edu.uni.entumano.data.mock.UniMockRepository
import pe.edu.uni.entumano.data.remote.LiveDisponibilidadDto
import pe.edu.uni.entumano.data.remote.UniApiClient
import pe.edu.uni.entumano.ui.UniAppUiState
import androidx.compose.runtime.LaunchedEffect

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MiTicketView(
    uiState: UniAppUiState,
    onToggleBrightness: () -> Unit,
    onChangeSlot: (ComedorSlot) -> Unit,
    onLiveChangeSlot: (ticketId: Int, newAreaId: Int, newTurnoProgramadoId: Int) -> Unit = { _, _, _ -> },
    onCancelReservation: () -> Unit,
    onOpenSacarTurno: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val liveSvc = uiState.serviceForMeal(uiState.selectedMeal)
    val liveTicket = liveSvc?.ticket
    val isLive = uiState.authToken != null && liveSvc != null
    val reservation = uiState.reservation
    val displayCode = uiState.studentCode.ifBlank { UniMockRepository.student.code }
    val displayFullName = uiState.studentFullName.ifBlank { UniMockRepository.student.fullName }
    val displayFaculty = uiState.studentFaculty.ifBlank { UniMockRepository.student.faculty }
    var showChangeSheet by remember { mutableStateOf(false) }
    var showCancelSheet by remember { mutableStateOf(false) }
    var liveDispForChange by remember { mutableStateOf<LiveDisponibilidadDto?>(null) }

    LaunchedEffect(showChangeSheet, isLive, liveSvc?.idProgramacion) {
        if (showChangeSheet && isLive && liveSvc != null && !uiState.authToken.isNullOrBlank()) {
            val d = UniApiClient.getDisponibilidad(uiState.authToken, liveSvc.idProgramacion)
            if (d.ok) liveDispForChange = d.data
        }
    }

    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 14.dp, bottom = 104.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (reservation == null || reservation.isCanceled) {
            item {
                UniTonalCard(
                    containerColor = if (reservation?.isCanceled == true) c.dangerSoft else c.cardElevated,
                    cornerRadius = 20.dp,
                    contentPadding = PaddingValues(20.dp),
                ) {
                    UniBadgePill(
                        text = if (reservation?.isCanceled == true) "CANCELADO" else "SIN RESERVA ACTIVA",
                        containerColor = if (reservation?.isCanceled == true) c.dangerSoft else c.cardMuted,
                        contentColor = if (reservation?.isCanceled == true) c.dangerText else c.textSecondary,
                    )
                    Spacer(Modifier.height(12.dp))
                    Text(
                        text = if (reservation?.isCanceled == true) {
                            "Tu reserva fue cancelada a tiempo"
                        } else {
                            "Aún no tienes un ticket para hoy"
                        },
                        style = MaterialTheme.typography.headlineMedium,
                        color = c.textPrimary,
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = if (reservation?.isCanceled == true) {
                            "Tu cupo regresó al Turno Libre y no suma inasistencia."
                        } else {
                            "Ingresa a la sala de espera o elige un turno disponible para generar tu pase digital."
                        },
                        style = MaterialTheme.typography.bodyMedium,
                        color = c.textSecondary,
                    )
                    Spacer(Modifier.height(16.dp))
                    UniPrimaryButton(
                        text = "Sacar turno ahora",
                        onClick = onOpenSacarTurno,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
            return@LazyColumn
        }

        item {
            val ticketShape = PerforatedTicketShape(cornerRadius = 22.dp, notchRadius = 13.dp, notchFraction = 0.50f)
            val ticketBg = if (uiState.scannerBrightBoost) Color.White else c.cardElevated
            val ticketPrimaryText = if (uiState.scannerBrightBoost) UniPalette.InkPrimary else c.textPrimary
            val ticketSecondaryText = if (uiState.scannerBrightBoost) UniPalette.InkSecondary else c.textSecondary

            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .shadow(
                        elevation = 14.dp,
                        shape = ticketShape,
                        ambientColor = UniPalette.Guinda900.copy(alpha = 0.16f),
                    ),
                shape = ticketShape,
                color = ticketBg,
                border = BorderStroke(
                    1.dp,
                    if (uiState.scannerBrightBoost) UniPalette.Dorado400 else c.borderSubtle,
                ),
            ) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    // Upper Pass Header
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 22.dp, vertical = 20.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            UniBadgePill(
                                text = if (uiState.profileMode == StudentProfileMode.RESIDENTE) "Residencia" else "Reservado",
                                containerColor = if (uiState.profileMode == StudentProfileMode.RESIDENTE) c.infoSoft else c.successSoft,
                                contentColor = if (uiState.profileMode == StudentProfileMode.RESIDENTE) c.infoText else c.successText,
                                showPulseDot = true,
                            )
                            Text(
                                text = "${reservation.meal.label} · ${uiState.liveComedorHoy?.fecha ?: "Hoy"}",
                                style = MaterialTheme.typography.labelMedium,
                                color = ticketSecondaryText,
                            )
                        }

                        Spacer(Modifier.height(16.dp))

                        Text(
                            text = "TU PUERTA DE INGRESO",
                            style = MaterialTheme.typography.labelSmall,
                            color = ticketSecondaryText,
                        )
                        Spacer(Modifier.height(2.dp))
                        Text(
                            text = if (uiState.profileMode == StudentProfileMode.RESIDENTE) {
                                "PUNTO RESIDENCIA"
                            } else {
                                "ÁREA ${reservation.area}"
                            },
                            style = TabularKpiStyle,
                            color = UniPalette.Guinda700,
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "${liveTicket?.timeRange ?: reservation.timeRange} · Turno ${liveTicket?.turnoNumero ?: reservation.slotNumber}",
                            style = MaterialTheme.typography.titleMedium,
                            color = ticketPrimaryText,
                        )
                        Text(
                            text = "$displayFullName · $displayFaculty",
                            style = MaterialTheme.typography.bodySmall,
                            color = ticketSecondaryText,
                        )
                    }

                    UniTicketTearDivider(color = c.borderSubtle)

                    // Lower Verification Codes (QR + Barcode unified!)
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 22.dp, vertical = 20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        UniVectorQrCode(
                            seed = liveTicket?.qrToken ?: "UNI-COMEDOR-$displayCode-A${reservation.area}-T${reservation.slotNumber}",
                            modifier = Modifier.size(164.dp),
                        )
                        Spacer(Modifier.height(14.dp))
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(0.84f)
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
                            text = displayCode.toCharArray().joinToString(" "),
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                            color = ticketPrimaryText,
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "Presenta este QR, código de barras o tu carné en la puerta.",
                            style = MaterialTheme.typography.bodySmall,
                            color = ticketSecondaryText,
                        )
                    }
                }
            }
        }

        item {
            UniSecondaryButton(
                text = if (uiState.scannerBrightBoost) "Desactivar modo escáner" else "Modo escáner (alto contraste)",
                icon = Icons.Rounded.BrightnessHigh,
                onClick = onToggleBrightness,
                modifier = Modifier.fillMaxWidth(),
            )
        }

        if (uiState.profileMode != StudentProfileMode.RESIDENTE) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    val canChangeNow = if (isLive) liveSvc?.canChange == true else true
                    val canCancelNow = if (isLive) liveSvc?.canCancel == true else true
                    UniSecondaryButton(
                        text = "Cambiar horario",
                        icon = Icons.Rounded.SwapHoriz,
                        enabled = canChangeNow,
                        onClick = { showChangeSheet = true },
                        modifier = Modifier.weight(1f),
                    )
                    UniSecondaryButton(
                        text = "Cancelar",
                        icon = Icons.Rounded.Cancel,
                        enabled = canCancelNow,
                        contentColor = c.danger,
                        onClick = { showCancelSheet = true },
                        modifier = Modifier.weight(0.85f),
                    )
                }
                Spacer(Modifier.height(6.dp))
                val changeWindowTxt = liveSvc?.policy?.let { "${it.horaInicioCambio} – ${it.horaFinCambio}" } ?: "la ventana configurada"
                val cancelWindowTxt = liveSvc?.policy?.let { "${it.horaInicioCancelacion} – ${it.horaFinCancelacion}" } ?: "la ventana configurada"
                Text(
                    text = "Cambio (máx. ${liveSvc?.policy?.maxCambiosTurno ?: 1} vez): $changeWindowTxt · Cancelación: $cancelWindowTxt. Si cancelas, tu cupo pasa a Turno Libre y no podrás volver a reservar hoy.",
                    style = MaterialTheme.typography.bodySmall,
                    color = c.textMuted,
                )
            }
        }
    }

    // Properly filtered bottom sheet (supports switching across ANY area & slot with live stock)
    if (showChangeSheet && reservation != null) {
        data class ChangeOption(
            val areaId: Int,
            val areaLabel: String,
            val turnoId: Int,
            val slotNumber: Int,
            val timeRange: String,
            val stock: Int,
        )
        val liveOptions = if (isLive && liveTicket != null && liveDispForChange != null) {
            liveDispForChange!!.areas.flatMap { area ->
                area.turnos.filter { t ->
                    t.available > 0 && !(area.idArea == liveTicket.idArea && t.idTurnoProgramado == liveTicket.idTurnoProgramado)
                }.map { t ->
                    ChangeOption(area.idArea, area.areaNombre, t.idTurnoProgramado, t.numero, t.timeRange, t.available)
                }
            }
        } else {
            emptyList()
        }
        val availableSlots = UniMockRepository.lunchSlots.filter { slot ->
            val stock = if (reservation.area == 1) slot.availableA1 else slot.availableA2
            stock > 0 && slot.number != reservation.slotNumber
        }
        val options = if (liveOptions.isNotEmpty()) {
            liveOptions
        } else {
            availableSlots.map { s ->
                val stock = if (reservation.area == 1) s.availableA1 else s.availableA2
                ChangeOption(reservation.area, "${reservation.area}", s.number, s.number, s.timeRange, stock)
            }
        }
        var pickedIdx by remember(options.size) { mutableIntStateOf(if (options.isNotEmpty()) 0 else -1) }
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

        ModalBottomSheet(
            onDismissRequest = { showChangeSheet = false },
            sheetState = sheetState,
            containerColor = c.cardElevated,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp)
                    .padding(bottom = 26.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    text = "Cambiar área y horario (máx. 1 vez)",
                    style = MaterialTheme.typography.headlineMedium,
                    color = c.textPrimary,
                )
                Text(
                    text = "Solo se muestran áreas y turnos con cupo disponible en vivo. Tu QR anterior quedará inválido.",
                    style = MaterialTheme.typography.bodySmall,
                    color = c.textSecondary,
                )

                options.take(10).forEachIndexed { idx, opt ->
                    val selected = idx == pickedIdx
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { pickedIdx = idx },
                        shape = RoundedCornerShape(14.dp),
                        color = if (selected) c.guindaTint else c.cardTonal,
                        border = BorderStroke(
                            if (selected) 2.dp else 1.dp,
                            if (selected) c.guindaPrimary else c.borderSubtle,
                        ),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column {
                                Text(
                                    text = "Área ${opt.areaLabel} · Turno ${opt.slotNumber} (${opt.timeRange})",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = if (selected) c.guindaPrimary else c.textPrimary,
                                )
                                Text(
                                    text = "${opt.stock} cupos disponibles",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = c.textSecondary,
                                )
                            }
                            if (selected) {
                                Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = c.guindaPrimary)
                            }
                        }
                    }
                }

                Spacer(Modifier.height(4.dp))
                UniPrimaryButton(
                    text = "Confirmar cambio",
                    enabled = pickedIdx in options.indices,
                    onClick = {
                        val opt = options.getOrNull(pickedIdx) ?: return@UniPrimaryButton
                        if (isLive && liveTicket != null && liveOptions.isNotEmpty()) {
                            onLiveChangeSlot(liveTicket.id, opt.areaId, opt.turnoId)
                        } else {
                            availableSlots.find { it.number == opt.slotNumber }?.let(onChangeSlot)
                        }
                        showChangeSheet = false
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
                UniSecondaryButton(
                    text = "Mantener mi horario actual",
                    onClick = { showChangeSheet = false },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }

    if (showCancelSheet && reservation != null) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { showCancelSheet = false },
            sheetState = sheetState,
            containerColor = c.cardElevated,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 22.dp)
                    .padding(bottom = 26.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    text = "¿Seguro que quieres cancelar?",
                    style = MaterialTheme.typography.headlineMedium,
                    color = c.textPrimary,
                )
                UniTonalCard(containerColor = c.cardTonal, modifier = Modifier.fillMaxWidth()) {
                    Text(
                        text = "${reservation.meal.label} · Área ${reservation.area} · ${reservation.timeRange}",
                        style = MaterialTheme.typography.titleSmall,
                        color = c.textPrimary,
                    )
                }
                Text(
                    text = "Tu cupo regresará inmediatamente al Turno Libre para otro compañero y no contará como inasistencia.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = c.textSecondary,
                )
                UniPrimaryButton(
                    text = "No, mantener mi reserva",
                    onClick = { showCancelSheet = false },
                    modifier = Modifier.fillMaxWidth(),
                )
                UniSecondaryButton(
                    text = "Sí, cancelar reserva",
                    contentColor = c.danger,
                    onClick = {
                        showCancelSheet = false
                        onCancelReservation()
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}
