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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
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
                                text = meal.scheduleHint,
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
                        val steps = listOf(
                            "06:50" to "Se habilita la sala de espera para Almuerzo",
                            "07:00" to "Abre la asignación de turnos en vivo",
                            "11:00" to "Hora límite para cancelar o cambiar turno",
                            "12:00 – 14:30" to "Atención en Área 1 y Área 2 (10 turnos)",
                            "14:10" to "Turno Libre si quedan raciones disponibles",
                        )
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
    onShowBreakfastCode: () -> Unit,
    onEnterWaitingRoom: () -> Unit,
    onViewTicket: () -> Unit,
) {
    val c = UniTheme.colors
    val reservation = uiState.reservation?.takeIf { !it.isCanceled && it.meal == meal }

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
                        text = "349",
                        style = TabularKpiStyle,
                        color = c.textPrimary,
                    )
                    Text(
                        text = "raciones quedan",
                        style = MaterialTheme.typography.titleMedium,
                        color = c.textSecondary,
                        modifier = Modifier.padding(bottom = 6.dp),
                    )
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "Área 1: 349 disponibles · Solo 1 ración por estudiante",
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

        ComedorMeal.ALMUERZO -> {
            UniElevatedCard(
                borderBrush = Brush.linearGradient(
                    listOf(
                        if (reservation != null) c.success else c.guindaPrimary,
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
                            text = "Sala / turnos",
                            onClick = onEnterWaitingRoom,
                            modifier = Modifier.weight(0.85f),
                        )
                    }
                } else {
                    UniBadgePill(
                        text = "Sala de espera habilitada",
                        containerColor = c.warningSoft,
                        contentColor = c.warningText,
                        showPulseDot = true,
                    )
                    Spacer(Modifier.height(12.dp))
                    Text(
                        text = "La reserva abre en",
                        style = MaterialTheme.typography.bodySmall,
                        color = c.textMuted,
                    )
                    Text(
                        text = "00:54",
                        style = TabularKpiStyle,
                        color = c.guindaPrimary,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "Área 1: 1,215 · Área 2: 1,215 cupos programados",
                        style = MaterialTheme.typography.bodySmall,
                        color = c.textSecondary,
                    )
                    Spacer(Modifier.height(16.dp))
                    UniPrimaryButton(
                        text = "Entrar a la sala de espera",
                        icon = Icons.Rounded.AccessTime,
                        onClick = onEnterWaitingRoom,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }

        ComedorMeal.CENA -> {
            UniElevatedCard {
                UniBadgePill(
                    text = "Reserva desde las 14:00",
                    containerColor = c.cardMuted,
                    contentColor = c.textSecondary,
                )
                Spacer(Modifier.height(12.dp))
                Text(
                    text = "Abre en",
                    style = MaterialTheme.typography.bodySmall,
                    color = c.textMuted,
                )
                Text(
                    text = "7 h 00 min",
                    style = TabularKpiStyle,
                    color = c.textPrimary,
                )
                Spacer(Modifier.height(10.dp))
                UniTonalCard(containerColor = c.cardTonal) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(30.dp)
                                .clip(CircleShape)
                                .background(c.cardMuted),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(Icons.Rounded.Schedule, contentDescription = null, tint = c.textSecondary, modifier = Modifier.size(16.dp))
                        }
                        Text(
                            text = "La sala de espera se habilita a las 13:50. La cola inicia a las 14:00.",
                            style = MaterialTheme.typography.bodySmall,
                            color = c.textSecondary,
                        )
                    }
                }
            }
        }
    }
}
