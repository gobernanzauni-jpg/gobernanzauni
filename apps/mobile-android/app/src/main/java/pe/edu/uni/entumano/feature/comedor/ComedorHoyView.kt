package pe.edu.uni.entumano.feature.comedor

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.AccessTime
import androidx.compose.material.icons.rounded.ConfirmationNumber
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.RestaurantMenu
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import kotlinx.coroutines.delay
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import pe.edu.uni.entumano.core.designsystem.TabularKpiStyle
import pe.edu.uni.entumano.core.designsystem.UniTheme
import pe.edu.uni.entumano.core.ui.UniBadgePill
import pe.edu.uni.entumano.core.ui.UniBarcodeView
import pe.edu.uni.entumano.core.ui.UniElevatedCard
import pe.edu.uni.entumano.core.ui.UniPrimaryButton
import pe.edu.uni.entumano.core.ui.UniSecondaryButton
import pe.edu.uni.entumano.core.ui.UniSegmentedSelector
import pe.edu.uni.entumano.core.ui.UniTonalCard
import pe.edu.uni.entumano.core.ui.UniVectorQrCode
import pe.edu.uni.entumano.data.mock.ComedorMeal
import pe.edu.uni.entumano.data.mock.StudentProfileMode
import pe.edu.uni.entumano.data.mock.UniMockRepository
import pe.edu.uni.entumano.ui.UniAppUiState

private fun parseHhmmToSeconds(raw: String?): Int? {
    if (raw.isNullOrBlank()) return null
    val parts = raw.trim().split(":")
    if (parts.size < 2) return null
    val h = parts[0].toIntOrNull() ?: return null
    val m = parts[1].toIntOrNull() ?: return null
    val s = parts.getOrNull(2)?.take(2)?.toIntOrNull() ?: 0
    return h * 3600 + m * 60 + s
}

private fun formatCountdown(seconds: Int): String {
    val safe = seconds.coerceAtLeast(0)
    val h = safe / 3600
    val m = (safe % 3600) / 60
    val s = safe % 60
    return if (h > 0) "${h} h ${m.toString().padStart(2, '0')} min"
    else "${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}"
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ComedorHoyView(
    uiState: UniAppUiState,
    onSelectMeal: (ComedorMeal) -> Unit,
    onOpenMenu: () -> Unit,
    onOpenSacarTurno: () -> Unit,
    onOpenTicket: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val meal = uiState.selectedMeal
    val liveSvc = uiState.serviceForMeal(meal)
    val nutrition = UniMockRepository.mealNutrition.getValue(meal)
    val displayCode = uiState.studentCode.ifBlank { UniMockRepository.student.code }
    val livePolicy = liveSvc?.policy
    val baseServerSec = parseHhmmToSeconds(uiState.liveComedorHoy?.serverTimeLima)
    var elapsedSec by remember(uiState.liveComedorHoy?.serverTimeLima) { mutableIntStateOf(0) }
    LaunchedEffect(uiState.liveComedorHoy?.serverTimeLima) {
        if (baseServerSec != null) {
            while (true) {
                delay(1000)
                elapsedSec += 1
            }
        }
    }
    val currentLimaSec = baseServerSec?.let { (it + elapsedSec) % 86_400 }
    var showCodeModal by remember { mutableStateOf(false) }
    var scheduleExpanded by remember { mutableStateOf(false) }

    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 14.dp, bottom = 104.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            UniSegmentedSelector(
                items = ComedorMeal.entries,
                selectedItem = meal,
                onSelect = onSelectMeal,
                labelOf = { it.label },
            )
        }

        item {
            MealHeroStatusCard(
                uiState = uiState,
                meal = meal,
                currentLimaSec = currentLimaSec,
                onShowBreakfastCode = { showCodeModal = true },
                onEnterWaitingRoom = onOpenSacarTurno,
                onViewTicket = onOpenTicket,
            )
        }

        item {
            UniElevatedCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.RestaurantMenu,
                            contentDescription = null,
                            tint = c.guindaPrimary,
                            modifier = Modifier.size(20.dp),
                        )
                        Text(
                            text = "Menú de hoy · ${meal.label}",
                            style = MaterialTheme.typography.titleMedium,
                            color = c.textPrimary,
                        )
                    }
                    UniBadgePill(
                        text = "${liveSvc?.menu?.energia?.toInt() ?: nutrition.totalKcal} kcal",
                        containerColor = c.goldSoft,
                        contentColor = c.goldAccent,
                    )
                }

                Spacer(Modifier.height(12.dp))

                val liveItems = liveSvc?.menu?.items.orEmpty()
                if (liveItems.isNotEmpty()) {
                    liveItems.forEachIndexed { index, dish ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 6.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = dish.tipo,
                                style = MaterialTheme.typography.labelMedium,
                                color = c.textMuted,
                                modifier = Modifier.width(78.dp),
                            )
                            Text(
                                text = dish.nombre,
                                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = c.textPrimary,
                                modifier = Modifier.weight(1f),
                            )
                        }
                        if (index < liveItems.lastIndex) {
                            HorizontalDivider(color = c.borderSubtle.copy(alpha = 0.45f))
                        }
                    }
                } else {
                    nutrition.dishes.forEachIndexed { index, dish ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 6.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = dish.kind,
                                style = MaterialTheme.typography.labelMedium,
                                color = c.textMuted,
                                modifier = Modifier.width(78.dp),
                            )
                            Text(
                                text = dish.name,
                                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = c.textPrimary,
                                modifier = Modifier.weight(1f),
                            )
                        }
                        if (index < nutrition.dishes.lastIndex) {
                            HorizontalDivider(color = c.borderSubtle.copy(alpha = 0.45f))
                        }
                    }
                }

                Spacer(Modifier.height(10.dp))

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(c.guindaTint)
                        .clickable(onClick = onOpenMenu)
                        .padding(horizontal = 14.dp, vertical = 11.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "Ver menú completo e información nutricional",
                        style = MaterialTheme.typography.labelMedium,
                        color = c.guindaPrimary,
                    )
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.ArrowForward,
                        contentDescription = null,
                        tint = c.guindaPrimary,
                        modifier = Modifier.size(16.dp),
                    )
                }
            }
        }

        item {
            UniElevatedCard(
                onClick = { scheduleExpanded = !scheduleExpanded },
                contentPadding = PaddingValues(16.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Icon(Icons.Rounded.Schedule, contentDescription = null, tint = c.guindaPrimary)
                        Column {
                            Text(
                                text = "Horario de hoy",
                                style = MaterialTheme.typography.titleMedium,
                                color = c.textPrimary,
                            )
                            Text(
                                text = if (livePolicy != null) {
                                    "Atención ${livePolicy.horaInicioServicio} – ${livePolicy.horaFinServicio}"
                                } else {
                                    meal.scheduleHint
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = c.textMuted,
                            )
                        }
                    }
                    Icon(
                        imageVector = if (scheduleExpanded) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                        contentDescription = null,
                        tint = c.textSecondary,
                    )
                }

                AnimatedVisibility(visible = scheduleExpanded) {
                    Column(
                        modifier = Modifier.padding(top = 14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        HorizontalDivider(color = c.borderSubtle.copy(alpha = 0.6f))
                        val steps = if (livePolicy != null && livePolicy.requiereReserva) {
                            buildList {
                                val openSala = liveSvc?.openSalaTime.orEmpty().ifBlank { livePolicy.horaInicioReserva }
                                add(openSala to "Se habilita la sala de espera (${livePolicy.minutosAperturaSala} min antes)")
                                add("${livePolicy.horaInicioReserva} – ${livePolicy.horaFinReserva}" to "Reserva de turnos en vivo (ventana de ${livePolicy.maxActivosSala})")
                                add("${livePolicy.horaInicioCambio} – ${livePolicy.horaFinCambio}" to "Ventana para cambiar turno (máx. ${livePolicy.maxCambiosTurno})")
                                add("${livePolicy.horaInicioCancelacion} – ${livePolicy.horaFinCancelacion}" to "Ventana para cancelar y pasar a Turno Libre")
                                val turnosNote = if ((liveSvc?.turnosCount ?: 0) > 0) " (${liveSvc?.turnosCount} turnos)" else ""
                                add("${livePolicy.horaInicioServicio} – ${livePolicy.horaFinServicio}" to "Atención presencial en comedor$turnosNote")
                                livePolicy.horaInicioTurnoLibre?.let { tl ->
                                    add(tl to "Turno Libre si quedan raciones (${liveSvc?.racionesTurnoLibre ?: 0})")
                                }
                            }
                        } else if (livePolicy != null) {
                            listOf(
                                "${livePolicy.horaInicioServicio} – ${livePolicy.horaFinServicio}" to "Ingreso directo por orden de llegada (sin reserva)",
                            )
                        } else {
                            listOf(
                                "--:--" to "Sincronizando horarios con el servidor…",
                            )
                        }
                        steps.forEach { (time, desc) ->
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                UniBadgePill(
                                    text = time,
                                    containerColor = c.cardTonal,
                                    contentColor = c.guindaPrimary,
                                )
                                Text(
                                    text = desc,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = c.textSecondary,
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCodeModal) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { showCodeModal = false },
            sheetState = sheetState,
            containerColor = c.cardElevated,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp)
                    .padding(bottom = 28.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                UniBadgePill(
                    text = "DESAYUNO · ÁREA 1",
                    containerColor = c.successSoft,
                    contentColor = c.successText,
                    showPulseDot = true,
                )
                Spacer(Modifier.height(10.dp))
                Text(
                    text = "Mi código rápido",
                    style = MaterialTheme.typography.headlineMedium,
                    color = c.textPrimary,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "Muéstralo en la puerta del Área 1. Sube el brillo si usas lector óptico.",
                    style = MaterialTheme.typography.bodySmall,
                    color = c.textSecondary,
                )
                Spacer(Modifier.height(18.dp))
                UniVectorQrCode(
                    seed = "UNI-DESAYUNO-$displayCode-${uiState.liveComedorHoy?.fecha ?: "hoy"}",
                    modifier = Modifier.size(170.dp),
                )
                Spacer(Modifier.height(14.dp))
                UniBarcodeView(
                    code = displayCode,
                    modifier = Modifier
                        .fillMaxWidth(0.75f)
                        .height(44.dp),
                )
                Spacer(Modifier.height(8.dp))
                Text(
                    text = displayCode.toCharArray().joinToString(" "),
                    style = MaterialTheme.typography.titleMedium,
                    color = c.textPrimary,
                )
                Spacer(Modifier.height(18.dp))
                UniPrimaryButton(
                    text = "Entendido",
                    onClick = { showCodeModal = false },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

@Composable
private fun MealHeroStatusCard(
    uiState: UniAppUiState,
    meal: ComedorMeal,
    currentLimaSec: Int?,
    onShowBreakfastCode: () -> Unit,
    onEnterWaitingRoom: () -> Unit,
    onViewTicket: () -> Unit,
) {
    val c = UniTheme.colors
    val liveSvc = uiState.serviceForMeal(meal)
    val policy = liveSvc?.policy
    val reservation = uiState.reservation?.takeIf { !it.isCanceled && it.meal == meal }
    val areasSummary = liveSvc?.stockAreas?.joinToString(" · ") { "Área ${it.areaNombre}: ${it.available}" }
        ?: "Cargando cupos…"

    if (uiState.profileMode == StudentProfileMode.RESIDENTE) {
        UniElevatedCard(
            borderBrush = Brush.linearGradient(listOf(c.info, c.info.copy(alpha = 0.2f))),
        ) {
            UniBadgePill(
                text = "Comedor residencial",
                containerColor = c.infoSoft,
                contentColor = c.infoText,
            )
            Spacer(Modifier.height(10.dp))
            Text(
                text = "Comes en residencia",
                style = MaterialTheme.typography.headlineMedium,
                color = c.infoText,
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = "No necesitas reservar: tu ticket referencial se genera automáticamente para las 3 comidas.",
                style = MaterialTheme.typography.bodyMedium,
                color = c.textSecondary,
            )
            Spacer(Modifier.height(14.dp))
            UniPrimaryButton(
                text = "Ver mi ticket referencial",
                icon = Icons.Rounded.ConfirmationNumber,
                onClick = onViewTicket,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        return
    }

    when (meal) {
        ComedorMeal.DESAYUNO -> {
            UniElevatedCard(
                borderBrush = Brush.linearGradient(listOf(c.success, c.success.copy(alpha = 0.25f))),
            ) {
                UniBadgePill(
                    text = "Por orden de llegada · sin reserva",
                    containerColor = c.successSoft,
                    contentColor = c.successText,
                    showPulseDot = true,
                )
                Spacer(Modifier.height(12.dp))
                Row(
                    verticalAlignment = Alignment.Bottom,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = "${liveSvc?.totalAvailable ?: 0}",
                        style = TabularKpiStyle,
                        color = c.textPrimary,
                    )
                    Text(
                        text = "raciones disponibles",
                        style = MaterialTheme.typography.titleMedium,
                        color = c.textSecondary,
                        modifier = Modifier.padding(bottom = 6.dp),
                    )
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "$areasSummary · ${policy?.let { "${it.horaInicioServicio} – ${it.horaFinServicio}" } ?: "Sin horario"}",
                    style = MaterialTheme.typography.bodySmall,
                    color = c.textMuted,
                )
                Spacer(Modifier.height(16.dp))
                UniSecondaryButton(
                    text = "Mostrar mi código",
                    icon = Icons.Rounded.QrCode2,
                    onClick = onShowBreakfastCode,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }

        ComedorMeal.ALMUERZO, ComedorMeal.CENA -> {
            val salaState = liveSvc?.salaState ?: "CLOSED"
            val canEnter = liveSvc?.canEnterSala == true
            val openSalaTime = liveSvc?.openSalaTime?.ifBlank { null } ?: policy?.horaInicioReserva ?: "--:--"
            val startResSec = parseHhmmToSeconds(policy?.horaInicioReserva)
            val openSalaSec = parseHhmmToSeconds(openSalaTime)
            val endResSec = parseHhmmToSeconds(policy?.horaFinReserva)

            val badgeText = when (salaState) {
                "OPEN_RESERVA" -> "Reserva abierta"
                "OPEN_SALA" -> "Sala de espera habilitada"
                "BEFORE_SALA" -> "Sala abre a las $openSalaTime"
                else -> "Reserva cerrada"
            }
            val badgeContainer = when (salaState) {
                "OPEN_RESERVA" -> c.successSoft
                "OPEN_SALA" -> c.warningSoft
                else -> c.cardMuted
            }
            val badgeContent = when (salaState) {
                "OPEN_RESERVA" -> c.successText
                "OPEN_SALA" -> c.warningText
                else -> c.textSecondary
            }

            val heroLabel = when (salaState) {
                "OPEN_RESERVA" -> "Cierra reserva en"
                "OPEN_SALA" -> "La reserva abre en"
                "BEFORE_SALA" -> "Sala de espera abre en"
                else -> "Horario de reserva"
            }
            val heroValue = when (salaState) {
                "OPEN_RESERVA" -> if (currentLimaSec != null && endResSec != null) formatCountdown(endResSec - currentLimaSec) else "${policy?.horaFinReserva ?: "--:--"}"
                "OPEN_SALA" -> if (currentLimaSec != null && startResSec != null) formatCountdown(startResSec - currentLimaSec) else "${policy?.horaInicioReserva ?: "--:--"}"
                "BEFORE_SALA" -> if (currentLimaSec != null && openSalaSec != null) formatCountdown(openSalaSec - currentLimaSec) else openSalaTime
                else -> policy?.let { "${it.horaInicioReserva} – ${it.horaFinReserva}" } ?: "--:--"
            }

            UniElevatedCard(
                borderBrush = Brush.linearGradient(
                    listOf(
                        if (reservation != null || salaState == "OPEN_RESERVA") c.success else c.guindaPrimary,
                        c.goldAccent.copy(alpha = 0.35f),
                    )
                ),
            ) {
                if (reservation != null) {
                    UniBadgePill(
                        text = "Reserva confirmada",
                        containerColor = c.successSoft,
                        contentColor = c.successText,
                        showPulseDot = true,
                    )
                    Spacer(Modifier.height(12.dp))
                    Text(
                        text = "Área ${reservation.area} · ${reservation.timeRange}",
                        style = MaterialTheme.typography.headlineMedium,
                        color = c.textPrimary,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "Turno ${reservation.slotNumber} · Ingresa únicamente por la puerta de tu área.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = c.textSecondary,
                    )
                    Spacer(Modifier.height(16.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        UniPrimaryButton(
                            text = "Ver mi ticket",
                            icon = Icons.Rounded.ConfirmationNumber,
                            onClick = onViewTicket,
                            modifier = Modifier.weight(1f),
                        )
                        UniSecondaryButton(
                            text = "Ver detalle",
                            onClick = onViewTicket,
                            modifier = Modifier.weight(0.85f),
                        )
                    }
                } else {
                    UniBadgePill(
                        text = badgeText,
                        containerColor = badgeContainer,
                        contentColor = badgeContent,
                        showPulseDot = canEnter,
                    )
                    Spacer(Modifier.height(12.dp))
                    Text(
                        text = heroLabel,
                        style = MaterialTheme.typography.bodySmall,
                        color = c.textMuted,
                    )
                    Text(
                        text = heroValue,
                        style = TabularKpiStyle,
                        color = if (canEnter) c.guindaPrimary else c.textPrimary,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "$areasSummary · Servicio ${policy?.let { "${it.horaInicioServicio} – ${it.horaFinServicio}" } ?: "--:--"}",
                        style = MaterialTheme.typography.bodySmall,
                        color = c.textSecondary,
                    )
                    if (liveSvc?.turnosRange != null && policy != null &&
                        liveSvc.turnosRange != "${policy.horaInicioServicio} – ${policy.horaFinServicio}"
                    ) {
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "Turnos programados hoy: ${liveSvc.turnosRange}",
                            style = MaterialTheme.typography.bodySmall,
                            color = c.warningText,
                        )
                    }
                    Spacer(Modifier.height(16.dp))
                    UniPrimaryButton(
                        text = when {
                            canEnter && salaState == "OPEN_RESERVA" -> "Sacar turno ahora"
                            canEnter -> "Entrar a la sala de espera"
                            salaState == "BEFORE_SALA" -> "Disponible desde las $openSalaTime"
                            else -> "Fuera del horario de reserva"
                        },
                        enabled = canEnter,
                        icon = Icons.Rounded.AccessTime,
                        onClick = onEnterWaitingRoom,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
    }
}
