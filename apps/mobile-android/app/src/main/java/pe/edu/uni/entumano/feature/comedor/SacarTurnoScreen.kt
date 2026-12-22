package pe.edu.uni.entumano.feature.comedor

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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import pe.edu.uni.entumano.data.remote.LiveDisponibilidadDto
import pe.edu.uni.entumano.data.remote.QueueStateDto
import pe.edu.uni.entumano.data.remote.UniApiClient
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import pe.edu.uni.entumano.core.designsystem.TabularKpiStyle
import pe.edu.uni.entumano.core.designsystem.UniArchitecturalHero
import pe.edu.uni.entumano.core.designsystem.UniPalette
import pe.edu.uni.entumano.core.designsystem.UniTheme
import pe.edu.uni.entumano.core.designsystem.uniCanvasTexture
import pe.edu.uni.entumano.core.ui.UniBadgePill
import pe.edu.uni.entumano.core.ui.UniElevatedCard
import pe.edu.uni.entumano.core.ui.UniGlassIconButton
import pe.edu.uni.entumano.core.ui.UniPrimaryButton
import pe.edu.uni.entumano.core.ui.UniSecondaryButton
import pe.edu.uni.entumano.core.ui.UniTonalCard
import pe.edu.uni.entumano.data.mock.ComedorSlot
import pe.edu.uni.entumano.data.mock.UniMockRepository

private enum class TurnoStage { WAITING_ROOM, SELECT_SLOT }

@Composable
fun SacarTurnoScreen(
    onBack: () -> Unit,
    onConfirmReservation: (area: Int, slot: ComedorSlot) -> Unit,
    authToken: String? = null,
    idProgramacion: Int? = null,
    serviceName: String = "Almuerzo",
    fechaLabel: String = "Hoy",
    onLiveReservationConfirmed: (areaLabel: String, timeRange: String) -> Unit = { _, _ -> },
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val scope = rememberCoroutineScope()
    val useLive = !authToken.isNullOrBlank() && idProgramacion != null && idProgramacion > 0

    var stage by remember { mutableStateOf(if (useLive) TurnoStage.WAITING_ROOM else TurnoStage.SELECT_SLOT) }
    var selectedArea by remember { mutableIntStateOf(1) }
    var selectedSlotNumber by remember { mutableIntStateOf(5) }
    var queueState by remember { mutableStateOf<QueueStateDto?>(null) }
    var liveDisp by remember { mutableStateOf<LiveDisponibilidadDto?>(null) }
    var liveAreaId by remember { mutableIntStateOf(1) }
    var liveTurnoId by remember { mutableIntStateOf(0) }
    var liveError by remember { mutableStateOf<String?>(null) }
    var submitting by remember { mutableStateOf(false) }
    var leaseRemainSec by remember { mutableIntStateOf(0) }

    LaunchedEffect(stage, queueState?.expiresAt) {
        if (stage == TurnoStage.SELECT_SLOT && !queueState?.expiresAt.isNullOrBlank()) {
            val expMs = runCatching { java.time.Instant.parse(queueState!!.expiresAt).toEpochMilli() }.getOrNull()
            if (expMs != null) {
                while (true) {
                    val left = ((expMs - System.currentTimeMillis()) / 1000L).toInt().coerceAtLeast(0)
                    leaseRemainSec = left
                    if (left == 0) break
                    delay(1000)
                }
            }
        }
    }

    if (useLive) {
        LaunchedEffect(authToken, idProgramacion) {
            val entered = UniApiClient.enterWaitingRoom(authToken!!, idProgramacion!!)
            if (entered.ok && entered.data != null) {
                queueState = entered.data
                if (entered.data.status == "ADMITTED") {
                    stage = TurnoStage.SELECT_SLOT
                    val d = UniApiClient.getDisponibilidad(authToken, idProgramacion)
                    if (d.ok && d.data != null) {
                        liveDisp = d.data
                        val firstArea = d.data.areas.firstOrNull()
                        if (firstArea != null) {
                            liveAreaId = firstArea.idArea
                            selectedArea = firstArea.idArea
                            val firstAvail = firstArea.turnos.firstOrNull { it.available > 0 }
                            if (firstAvail != null) {
                                liveTurnoId = firstAvail.idTurnoProgramado
                                selectedSlotNumber = firstAvail.numero
                            }
                        }
                    }
                }
            } else {
                liveError = entered.errorMessage
            }
        }

        LaunchedEffect(stage, queueState?.status) {
            while (stage == TurnoStage.WAITING_ROOM && queueState?.status == "WAITING") {
                delay(3500)
                val poll = UniApiClient.getWaitingRoomStatus(authToken!!, idProgramacion!!)
                if (poll.ok && poll.data != null) {
                    queueState = poll.data
                    if (poll.data.status == "ADMITTED") {
                        stage = TurnoStage.SELECT_SLOT
                        val d = UniApiClient.getDisponibilidad(authToken, idProgramacion)
                        if (d.ok && d.data != null) {
                            liveDisp = d.data
                            val firstArea = d.data.areas.firstOrNull()
                            if (firstArea != null) {
                                liveAreaId = firstArea.idArea
                                selectedArea = firstArea.idArea
                                val firstAvail = firstArea.turnos.firstOrNull { it.available > 0 }
                                if (firstAvail != null) {
                                    liveTurnoId = firstAvail.idTurnoProgramado
                                    selectedSlotNumber = firstAvail.numero
                                }
                            }
                        }
                        break
                    }
                }
            }
        }
    }

    val liveAreaObj = liveDisp?.areas?.find { it.idArea == liveAreaId } ?: liveDisp?.areas?.firstOrNull()
    val slots = if (useLive && liveAreaObj != null) {
        liveAreaObj.turnos.map { t ->
            ComedorSlot(
                number = t.numero,
                timeRange = t.timeRange,
                availableA1 = t.available,
                availableA2 = t.available,
            )
        }
    } else {
        UniMockRepository.lunchSlots
    }
    val chosenSlot = slots.find { it.number == selectedSlotNumber }

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(c.canvas)
            .uniCanvasTexture(c.isDark),
    ) {
        UniArchitecturalHero(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .statusBarsPadding()
                    .padding(horizontal = 18.dp, vertical = 14.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                UniGlassIconButton(
                    icon = Icons.AutoMirrored.Rounded.ArrowBack,
                    contentDescription = "Volver",
                    onClick = onBack,
                )
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = if (stage == TurnoStage.WAITING_ROOM) "Sala de espera" else "Elige tu área y turno",
                        style = MaterialTheme.typography.titleLarge,
                        color = Color.White,
                    )
                    Text(
                        text = "$serviceName · $fechaLabel",
                        style = MaterialTheme.typography.bodySmall,
                        color = UniPalette.Dorado200,
                    )
                }
                val badgeText = if (stage == TurnoStage.WAITING_ROOM) {
                    "Cola"
                } else {
                    val m = (leaseRemainSec / 60).toString().padStart(2, '0')
                    val s = (leaseRemainSec % 60).toString().padStart(2, '0')
                    "$m:$s"
                }
                UniBadgePill(
                    text = badgeText,
                    containerColor = Color.White.copy(alpha = 0.16f),
                    contentColor = Color.White,
                    showPulseDot = true,
                )
            }
        }

        if (stage == TurnoStage.WAITING_ROOM) {
            LazyColumn(
                modifier = Modifier.weight(1f),
                contentPadding = PaddingValues(18.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                item {
                    UniArchitecturalHero(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(22.dp)),
                    ) {
                        Column(modifier = Modifier.padding(20.dp)) {
                            Text(
                                text = "TU POSICIÓN EN LA SALA",
                                style = MaterialTheme.typography.labelSmall,
                                color = UniPalette.Dorado200,
                            )
                            Spacer(Modifier.height(6.dp))
                            Text(
                                text = queueState?.position?.toString() ?: if (useLive) "…" else "1,597",
                                style = TabularKpiStyle,
                                color = Color.White,
                            )
                            Text(
                                text = liveError
                                    ?: queueState?.estimatedWaitSec?.let { "Espera estimada ≈ ${it}s" }
                                    ?: "Esperando turno en ventana de ${queueState?.windowSize ?: 50}…",
                                style = MaterialTheme.typography.bodyMedium,
                                color = Color.White.copy(alpha = 0.85f),
                            )
                            Spacer(Modifier.height(14.dp))
                            LinearProgressIndicator(
                                progress = { 0.34f },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(8.dp),
                                color = UniPalette.Dorado400,
                                trackColor = Color.White.copy(alpha = 0.20f),
                                strokeCap = StrokeCap.Round,
                            )
                        }
                    }
                }

                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        QueueMetricBox("Activos", "${queueState?.activeCount ?: 0}", Modifier.weight(1.3f))
                        QueueMetricBox("Conectados", "${queueState?.connectedCount ?: 0}", Modifier.weight(1f))
                        QueueMetricBox("Ventana", "${queueState?.windowSize ?: 50}", Modifier.weight(0.8f))
                    }
                }

                item {
                    UniTonalCard(containerColor = c.infoSoft) {
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            verticalAlignment = Alignment.Top,
                        ) {
                            Icon(Icons.Rounded.Info, contentDescription = null, tint = c.infoText)
                            Text(
                                text = "Si actualizas o cambias de red conservas tu lugar durante 2 minutos de gracia.",
                                style = MaterialTheme.typography.bodySmall,
                                color = c.infoText,
                            )
                        }
                    }
                }

                if (!useLive) {
                    item {
                        UniPrimaryButton(
                            text = "Simular mi turno ahora",
                            icon = Icons.Rounded.Bolt,
                            onClick = { stage = TurnoStage.SELECT_SLOT },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }
        } else {
            LazyColumn(
                modifier = Modifier.weight(1f),
                contentPadding = PaddingValues(18.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                item {
                    UniTonalCard(
                        containerColor = c.successSoft,
                        cornerRadius = 14.dp,
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.weight(1f),
                            ) {
                                Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = c.successText)
                                Text(
                                    text = "¡Te tocó! Stock en vivo",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = c.successText,
                                )
                            }
                            Text(
                                text = "Ver sala",
                                style = MaterialTheme.typography.labelMedium,
                                color = c.successText,
                                modifier = Modifier.clickable { stage = TurnoStage.WAITING_ROOM },
                            )
                        }
                    }
                }

                item {
                    Text(
                        text = "1 · Elige tu área",
                        style = MaterialTheme.typography.titleMedium,
                        color = c.textPrimary,
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        if (useLive && liveDisp != null && liveDisp!!.areas.isNotEmpty()) {
                            liveDisp!!.areas.forEach { a ->
                                AreaSelectorCard(
                                    areaNumber = a.idArea,
                                    available = a.totalAvailable,
                                    selected = liveAreaId == a.idArea,
                                    onClick = {
                                        liveAreaId = a.idArea
                                        selectedArea = a.idArea
                                        val firstAvail = a.turnos.firstOrNull { it.available > 0 }
                                        if (firstAvail != null) {
                                            liveTurnoId = firstAvail.idTurnoProgramado
                                            selectedSlotNumber = firstAvail.numero
                                        }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                            }
                        } else {
                            AreaSelectorCard(
                                areaNumber = 1,
                                available = 178,
                                selected = selectedArea == 1,
                                onClick = { selectedArea = 1 },
                                modifier = Modifier.weight(1f),
                            )
                            AreaSelectorCard(
                                areaNumber = 2,
                                available = 321,
                                selected = selectedArea == 2,
                                onClick = { selectedArea = 2 },
                                modifier = Modifier.weight(1f),
                            )
                        }
                    }
                }

                item {
                    Text(
                        text = "2 · Elige tu turno",
                        style = MaterialTheme.typography.titleMedium,
                        color = c.textPrimary,
                    )
                }

                slots.chunked(2).forEach { pair ->
                    item {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            pair.forEach { slot ->
                                val remaining = if (selectedArea == 1) slot.availableA1 else slot.availableA2
                                val soldOut = remaining <= 0
                                val isSelected = selectedSlotNumber == slot.number && !soldOut
                                SlotTile(
                                    slot = slot,
                                    remaining = remaining,
                                    selected = isSelected,
                                    soldOut = soldOut,
                                    onClick = {
                                        if (!soldOut) {
                                            selectedSlotNumber = slot.number
                                            if (useLive && liveAreaObj != null) {
                                                liveAreaObj.turnos.find { it.numero == slot.number }?.let {
                                                    liveTurnoId = it.idTurnoProgramado
                                                }
                                            }
                                        }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                            }
                        }
                    }
                }
            }

            // Sticky Confirm Bar
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = c.cardElevated,
                shadowElevation = 12.dp,
                border = BorderStroke(1.dp, c.borderSubtle),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .navigationBarsPadding()
                        .padding(horizontal = 18.dp, vertical = 14.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    val slotStock = chosenSlot?.let { if (selectedArea == 1) it.availableA1 else it.availableA2 } ?: 0
                    val canConfirm = chosenSlot != null && slotStock > 0
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (canConfirm) "Área $selectedArea · Turno ${chosenSlot.number}" else "Elige un turno con cupo",
                            style = MaterialTheme.typography.titleSmall,
                            color = c.textPrimary,
                        )
                        Text(
                            text = chosenSlot?.timeRange ?: "Sin horario seleccionado",
                            style = MaterialTheme.typography.bodySmall,
                            color = c.textSecondary,
                        )
                    }
                    UniPrimaryButton(
                        text = if (submitting) "Confirmando…" else "Confirmar",
                        enabled = canConfirm && !submitting,
                        onClick = {
                            if (chosenSlot == null) return@UniPrimaryButton
                            if (useLive && queueState?.leaseToken != null && liveTurnoId > 0) {
                                submitting = true
                                liveError = null
                                scope.launch {
                                    val res = UniApiClient.reserveTicket(
                                        token = authToken!!,
                                        idProgramacion = idProgramacion!!,
                                        idArea = liveAreaId,
                                        idTurnoProgramado = liveTurnoId,
                                        leaseToken = queueState!!.leaseToken!!,
                                    )
                                    submitting = false
                                    if (res.ok && res.data != null) {
                                        onLiveReservationConfirmed(
                                            res.data.optString("areaNombre", "$liveAreaId"),
                                            res.data.optString("timeRange", chosenSlot.timeRange),
                                        )
                                    } else {
                                        liveError = res.errorMessage ?: "No se pudo reservar."
                                    }
                                }
                            } else {
                                onConfirmReservation(selectedArea, chosenSlot)
                            }
                        },
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }
    }
}

@Composable
private fun QueueMetricBox(label: String, value: String, modifier: Modifier = Modifier) {
    val c = UniTheme.colors
    UniElevatedCard(modifier = modifier, contentPadding = PaddingValues(12.dp)) {
        Text(text = label, style = MaterialTheme.typography.labelSmall, color = c.textMuted)
        Spacer(Modifier.height(4.dp))
        Text(
            text = value,
            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
            color = c.textPrimary,
        )
    }
}

@Composable
private fun AreaSelectorCard(
    areaNumber: Int,
    available: Int,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    Surface(
        modifier = modifier.clickable(onClick = onClick),
        shape = RoundedCornerShape(16.dp),
        color = if (selected) c.guindaTint else c.cardElevated,
        border = BorderStroke(if (selected) 2.dp else 1.dp, if (selected) c.guindaPrimary else c.borderSubtle),
        shadowElevation = if (selected) 4.dp else 1.dp,
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Área $areaNumber",
                    style = MaterialTheme.typography.titleMedium,
                    color = if (selected) c.guindaPrimary else c.textPrimary,
                )
                if (selected) {
                    Icon(
                        Icons.Rounded.CheckCircle,
                        contentDescription = null,
                        tint = c.guindaPrimary,
                        modifier = Modifier.padding(start = 4.dp),
                    )
                }
            }
            Spacer(Modifier.height(4.dp))
            Text(
                text = "$available disponibles",
                style = MaterialTheme.typography.bodySmall,
                color = c.textSecondary,
            )
        }
    }
}

@Composable
private fun SlotTile(
    slot: ComedorSlot,
    remaining: Int,
    selected: Boolean,
    soldOut: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    Surface(
        modifier = modifier
            .alpha(if (soldOut) 0.55f else 1f)
            .clickable(enabled = !soldOut, onClick = onClick),
        shape = RoundedCornerShape(14.dp),
        color = when {
            selected -> UniPalette.Guinda700
            soldOut -> c.cardMuted
            else -> c.cardElevated
        },
        border = BorderStroke(
            width = if (selected) 2.dp else 1.dp,
            color = if (selected) UniPalette.Guinda700 else c.borderSubtle,
        ),
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = "Turno ${slot.number}",
                    style = MaterialTheme.typography.labelMedium,
                    color = if (selected) UniPalette.Dorado200 else c.textMuted,
                    textDecoration = if (soldOut) TextDecoration.LineThrough else TextDecoration.None,
                )
                val badgeColor = when {
                    selected -> Color.White.copy(alpha = 0.2f)
                    soldOut -> c.dangerSoft
                    remaining <= 10 -> c.warningSoft
                    else -> c.successSoft
                }
                val badgeTextColor = when {
                    selected -> Color.White
                    soldOut -> c.dangerText
                    remaining <= 10 -> c.warningText
                    else -> c.successText
                }
                UniBadgePill(
                    text = when {
                        soldOut -> "Agotado"
                        remaining <= 10 -> "Quedan $remaining"
                        else -> "$remaining cupos"
                    },
                    containerColor = badgeColor,
                    contentColor = badgeTextColor,
                )
            }
            Spacer(Modifier.height(6.dp))
            Text(
                text = slot.timeRange,
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                color = if (selected) Color.White else c.textPrimary,
                textDecoration = if (soldOut) TextDecoration.LineThrough else TextDecoration.None,
            )
        }
    }
}
