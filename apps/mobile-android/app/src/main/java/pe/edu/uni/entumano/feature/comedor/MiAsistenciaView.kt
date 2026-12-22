package pe.edu.uni.entumano.feature.comedor

import androidx.compose.animation.AnimatedVisibility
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import pe.edu.uni.entumano.core.designsystem.TabularKpiStyle
import pe.edu.uni.entumano.core.designsystem.UniArchitecturalHero
import pe.edu.uni.entumano.core.designsystem.UniPalette
import pe.edu.uni.entumano.core.designsystem.UniTheme
import pe.edu.uni.entumano.core.ui.UniBadgePill
import pe.edu.uni.entumano.core.ui.UniElevatedCard
import pe.edu.uni.entumano.core.ui.UniScoreGauge
import pe.edu.uni.entumano.core.ui.UniTonalCard
import pe.edu.uni.entumano.data.mock.UniMockRepository
import pe.edu.uni.entumano.data.remote.LiveAsistenciaDto

@Composable
fun MiAsistenciaView(
    absencesCount: Int,
    onChangeAbsencesPreview: (Int) -> Unit,
    liveAsistencia: LiveAsistenciaDto? = null,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    var rulesExpanded by remember { mutableStateOf(false) }

    val attended = liveAsistencia?.asistencias ?: 38
    val canceled = liveAsistencia?.cancelados ?: 5
    val effectiveAbsences = liveAsistencia?.faltas ?: absencesCount
    val totalReserved = liveAsistencia?.totalReservas ?: (attended + effectiveAbsences)
    val attendancePct = liveAsistencia?.attendancePct
        ?: ((attended.toFloat() / totalReserved.coerceAtLeast(1)) * 100).toInt()

    val (levelTitle, levelSub, levelColor, levelSoft, levelText) = when {
        absencesCount == 0 -> LevelMeta(
            "Nivel sin inasistencias",
            "No registras faltas injustificadas en el periodo ${liveAsistencia?.periodCode ?: "2026-I"}.",
            c.success,
            c.successSoft,
            c.successText,
        )
        absencesCount <= 2 -> LevelMeta(
            "Nivel advertencia",
            "Si no podrás asistir, cancela antes de las 11:00 (almuerzo) o 16:00 (cena).",
            c.warning,
            c.warningSoft,
            c.warningText,
        )
        absencesCount <= 4 -> LevelMeta(
            "Nivel alerta",
            "Cada reserva no usada impide que otro compañero reciba su ración. Con 5 pasas a nivel crítico.",
            c.orange,
            c.orangeSoft,
            c.orangeText,
        )
        else -> LevelMeta(
            "Nivel alerta crítica",
            "Comunícate con Bienestar Universitario si alguna inasistencia tuvo justificación.",
            c.danger,
            c.dangerSoft,
            c.dangerText,
        )
    }

    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 14.dp, bottom = 104.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            UniArchitecturalHero(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(24.dp)),
            ) {
                Column(modifier = Modifier.padding(20.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            UniBadgePill(
                                text = levelTitle,
                                containerColor = Color.White.copy(alpha = 0.16f),
                                contentColor = UniPalette.Dorado200,
                                leadingIcon = if (absencesCount == 0) Icons.Rounded.CheckCircle else Icons.Rounded.WarningAmber,
                            )
                            Spacer(Modifier.height(12.dp))
                            Text(
                                text = "$absencesCount",
                                style = TabularKpiStyle,
                                color = Color.White,
                            )
                            Text(
                                text = if (absencesCount == 1) "inasistencia injustificada" else "inasistencias injustificadas",
                                style = MaterialTheme.typography.titleMedium,
                                color = Color.White.copy(alpha = 0.88f),
                            )
                        }

                        UniScoreGauge(
                            percent = attendancePct,
                            accentColor = levelColor,
                            trackColor = Color.White.copy(alpha = 0.18f),
                            modifier = Modifier.size(106.dp),
                        )
                    }

                    Spacer(Modifier.height(16.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        StatHeroChip("$totalReserved", "reservas", Modifier.weight(1f))
                        StatHeroChip("$attended", "asistencias", Modifier.weight(1f))
                        StatHeroChip("$canceled", "cancelado", Modifier.weight(1f))
                        StatHeroChip("$absencesCount", "faltas", Modifier.weight(1f), highlightColor = levelColor)
                    }

                    Spacer(Modifier.height(12.dp))
                    Text(
                        text = "Periodo ${liveAsistencia?.periodCode ?: "2026-I"} · Registro informativo (no punitivo).",
                        style = MaterialTheme.typography.bodySmall,
                        color = Color.White.copy(alpha = 0.78f),
                    )
                }
            }
        }

        // Formal Notice Card
        item {
            UniTonalCard(
                containerColor = levelSoft,
                cornerRadius = 18.dp,
            ) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.Top,
                ) {
                    Icon(
                        imageVector = if (absencesCount == 0) Icons.Rounded.CheckCircle else Icons.Rounded.WarningAmber,
                        contentDescription = null,
                        tint = levelText,
                    )
                    Column {
                        Text(
                            text = levelTitle,
                            style = MaterialTheme.typography.titleSmall,
                            color = levelText,
                        )
                        Spacer(Modifier.height(3.dp))
                        Text(
                            text = levelSub,
                            style = MaterialTheme.typography.bodySmall,
                            color = levelText.copy(alpha = 0.9f),
                        )
                    }
                }
            }
        }

        // Interactive Scale Preview
        item {
            UniElevatedCard {
                Text(
                    text = "Escala de inasistencias (vista interactiva)",
                    style = MaterialTheme.typography.titleMedium,
                    color = c.textPrimary,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "Toca un nivel para previsualizar cómo cambia el estado.",
                    style = MaterialTheme.typography.bodySmall,
                    color = c.textMuted,
                )
                Spacer(Modifier.height(12.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    val levels = listOf(
                        Triple(0, "0", c.success),
                        Triple(2, "1–2", c.warning),
                        Triple(3, "3–4", c.orange),
                        Triple(5, "5+", c.danger),
                    )
                    levels.forEach { (count, label, color) ->
                        val active = when (count) {
                            0 -> absencesCount == 0
                            2 -> absencesCount in 1..2
                            3 -> absencesCount in 3..4
                            else -> absencesCount >= 5
                        }
                        Surface(
                            modifier = Modifier
                                .weight(1f)
                                .clickable { onChangeAbsencesPreview(count) },
                            shape = RoundedCornerShape(12.dp),
                            color = if (active) color.copy(alpha = 0.16f) else c.cardTonal,
                            border = BorderStroke(if (active) 2.dp else 1.dp, if (active) color else c.borderSubtle),
                        ) {
                            Column(
                                modifier = Modifier.padding(vertical = 10.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(10.dp)
                                        .clip(CircleShape)
                                        .background(color),
                                )
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    text = label,
                                    style = MaterialTheme.typography.labelLarge,
                                    color = if (active) color else c.textPrimary,
                                )
                            }
                        }
                    }
                }
            }
        }

        if (absencesCount > 0) {
            item {
                UniElevatedCard {
                    Text(
                        text = "Detalle de inasistencias",
                        style = MaterialTheme.typography.titleMedium,
                        color = c.textPrimary,
                    )
                    Spacer(Modifier.height(10.dp))

                    val itemsToShow = UniMockRepository.absences.take(absencesCount.coerceAtMost(5))
                    itemsToShow.forEachIndexed { idx, item ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 6.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            verticalAlignment = Alignment.Top,
                        ) {
                            Box(
                                modifier = Modifier
                                    .padding(top = 4.dp)
                                    .size(9.dp)
                                    .clip(CircleShape)
                                    .background(levelColor),
                            )
                            Column {
                                Text(
                                    text = item.dateTitle,
                                    style = MaterialTheme.typography.titleSmall,
                                    color = c.textPrimary,
                                )
                                Text(
                                    text = item.detail,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = c.textSecondary,
                                )
                            }
                        }
                        if (idx < itemsToShow.lastIndex) {
                            HorizontalDivider(
                                modifier = Modifier.padding(vertical = 6.dp),
                                color = c.borderSubtle.copy(alpha = 0.5f),
                            )
                        }
                    }
                }
            }
        }

        item {
            UniElevatedCard(onClick = { rulesExpanded = !rulesExpanded }) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "¿Qué cuenta como falta?",
                        style = MaterialTheme.typography.titleMedium,
                        color = c.textPrimary,
                    )
                    Icon(
                        imageVector = if (rulesExpanded) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                        contentDescription = null,
                        tint = c.textSecondary,
                    )
                }

                AnimatedVisibility(visible = rulesExpanded) {
                    Column(
                        modifier = Modifier.padding(top = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        HorizontalDivider(color = c.borderSubtle.copy(alpha = 0.55f))
                        UniMockRepository.absenceRules.forEach { rule ->
                            val (bg, fg) = when (rule.isFault) {
                                true -> c.dangerSoft to c.dangerText
                                false -> c.successSoft to c.successText
                                null -> c.cardMuted to c.textSecondary
                            }
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    UniBadgePill(text = rule.badge, containerColor = bg, contentColor = fg)
                                    Text(
                                        text = rule.title,
                                        style = MaterialTheme.typography.titleSmall,
                                        color = c.textPrimary,
                                    )
                                }
                                Text(
                                    text = rule.description,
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
}

@Composable
private fun StatHeroChip(
    value: String,
    label: String,
    modifier: Modifier = Modifier,
    highlightColor: Color? = null,
) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(14.dp))
            .background(Color.White.copy(alpha = 0.12f))
            .border(
                1.dp,
                highlightColor?.copy(alpha = 0.7f) ?: Color.White.copy(alpha = 0.18f),
                RoundedCornerShape(14.dp),
            )
            .padding(vertical = 10.dp, horizontal = 6.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                text = value,
                style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.ExtraBold),
                color = highlightColor ?: Color.White,
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = Color.White.copy(alpha = 0.78f),
            )
        }
    }
}

private data class LevelMeta(
    val title: String,
    val subtitle: String,
    val color: Color,
    val softBg: Color,
    val softText: Color,
)
