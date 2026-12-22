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
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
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
import pe.edu.uni.entumano.core.designsystem.UniPalette
import pe.edu.uni.entumano.core.designsystem.UniTheme
import pe.edu.uni.entumano.core.ui.UniBadgePill
import pe.edu.uni.entumano.core.ui.UniElevatedCard
import pe.edu.uni.entumano.core.ui.UniSegmentedSelector
import pe.edu.uni.entumano.core.ui.UniTonalCard
import pe.edu.uni.entumano.data.mock.ComedorMeal
import pe.edu.uni.entumano.data.mock.UniMockRepository

private enum class MenuRangeMode(val label: String) {
    DIA("Día"),
    SEMANA("Semana"),
}

@Composable
fun MenuView(
    selectedMeal: ComedorMeal,
    onSelectMeal: (ComedorMeal) -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    var rangeMode by remember { mutableStateOf(MenuRangeMode.DIA) }
    val nutrition = UniMockRepository.mealNutrition.getValue(selectedMeal)

    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 14.dp, bottom = 104.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            UniSegmentedSelector(
                items = MenuRangeMode.entries,
                selectedItem = rangeMode,
                onSelect = { rangeMode = it },
                labelOf = { it.label },
            )
        }

        if (rangeMode == MenuRangeMode.DIA) {
            item {
                Text(
                    text = "Viernes 11 de diciembre · hoy",
                    style = MaterialTheme.typography.titleMedium,
                    color = c.textSecondary,
                )
            }

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    val hints = mapOf(
                        ComedorMeal.DESAYUNO to "06:30",
                        ComedorMeal.ALMUERZO to "Ahora",
                        ComedorMeal.CENA to "17:00",
                    )
                    ComedorMeal.entries.forEach { meal ->
                        val selected = meal == selectedMeal
                        Surface(
                            modifier = Modifier
                                .weight(1f)
                                .clickable { onSelectMeal(meal) },
                            shape = RoundedCornerShape(16.dp),
                            color = if (selected) UniPalette.Guinda700 else c.cardElevated,
                            border = BorderStroke(
                                1.dp,
                                if (selected) UniPalette.Guinda700 else c.borderSubtle,
                            ),
                            shadowElevation = if (selected) 6.dp else 1.dp,
                        ) {
                            Column(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 12.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                            ) {
                                Text(
                                    text = meal.label,
                                    style = MaterialTheme.typography.labelLarge,
                                    color = if (selected) Color.White else c.textPrimary,
                                )
                                Text(
                                    text = hints.getValue(meal),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (selected) UniPalette.Dorado200 else c.textMuted,
                                )
                            }
                        }
                    }
                }
            }

            item {
                UniElevatedCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column {
                            Text(
                                text = selectedMeal.label,
                                style = MaterialTheme.typography.headlineMedium,
                                color = c.textPrimary,
                            )
                            Text(
                                text = "Valores nutricionales referenciales",
                                style = MaterialTheme.typography.bodySmall,
                                color = c.textMuted,
                            )
                        }
                        UniBadgePill(
                            text = "${nutrition.totalKcal} kcal",
                            containerColor = c.goldSoft,
                            contentColor = c.goldAccent,
                        )
                    }

                    Spacer(Modifier.height(14.dp))

                    nutrition.dishes.forEachIndexed { idx, dish ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = dish.kind.uppercase(),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = c.guindaPrimary,
                                )
                                Spacer(Modifier.height(2.dp))
                                Text(
                                    text = dish.name,
                                    style = MaterialTheme.typography.titleMedium,
                                    color = c.textPrimary,
                                )
                                Text(
                                    text = if (dish.allergens.isNotBlank()) {
                                        "${dish.portion} · Alérgenos: ${dish.allergens}"
                                    } else {
                                        dish.portion
                                    },
                                    style = MaterialTheme.typography.bodySmall,
                                    color = if (dish.allergens.isNotBlank()) c.warningText else c.textMuted,
                                )
                            }
                            Text(
                                text = "${dish.kcal} kcal",
                                style = MaterialTheme.typography.labelLarge,
                                color = c.textSecondary,
                            )
                        }
                        if (idx < nutrition.dishes.lastIndex) {
                            HorizontalDivider(color = c.borderSubtle.copy(alpha = 0.55f))
                        }
                    }

                    Spacer(Modifier.height(16.dp))

                    // Visual Macro Stacked Bar
                    val totalMacros = (nutrition.proteinG + nutrition.carbsG + nutrition.fatG).coerceAtLeast(1)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(10.dp)
                            .clip(CircleShape),
                        horizontalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .weight(nutrition.proteinG.toFloat() / totalMacros)
                                .fillMaxHeight()
                                .background(c.guindaPrimary),
                        )
                        Box(
                            modifier = Modifier
                                .weight(nutrition.carbsG.toFloat() / totalMacros)
                                .fillMaxHeight()
                                .background(UniPalette.Dorado600),
                        )
                        Box(
                            modifier = Modifier
                                .weight(nutrition.fatG.toFloat() / totalMacros)
                                .fillMaxHeight()
                                .background(UniPalette.Teal600),
                        )
                    }

                    Spacer(Modifier.height(12.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        MacroBox("Proteínas", "${nutrition.proteinG} g", c.guindaPrimary, Modifier.weight(1f))
                        MacroBox("Carbohidratos", "${nutrition.carbsG} g", UniPalette.Dorado600, Modifier.weight(1f))
                        MacroBox("Grasas", "${nutrition.fatG} g", UniPalette.Teal600, Modifier.weight(1f))
                    }
                }
            }
        } else {
            item {
                Text(
                    text = "Semana del 7 al 12 de diciembre",
                    style = MaterialTheme.typography.titleMedium,
                    color = c.textSecondary,
                )
            }
            items(UniMockRepository.weeklyMenu, key = { it.id }) { day ->
                UniElevatedCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = day.longDay,
                            style = MaterialTheme.typography.titleMedium,
                            color = c.textPrimary,
                        )
                        if (day.highlightDish != null) {
                            UniBadgePill(
                                text = day.highlightDish,
                                containerColor = c.guindaTint,
                                contentColor = c.guindaPrimary,
                            )
                        }
                    }

                    Spacer(Modifier.height(10.dp))

                    if (day.note != null) {
                        UniTonalCard(
                            containerColor = c.warningSoft,
                            cornerRadius = 12.dp,
                            contentPadding = PaddingValues(10.dp),
                        ) {
                            Text(
                                text = day.note,
                                style = MaterialTheme.typography.bodySmall,
                                color = c.warningText,
                            )
                        }
                    }

                    if (day.almuerzoKcal != null) {
                        Spacer(Modifier.height(8.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            DayKcalChip("Desayuno", day.desayunoKcal, Modifier.weight(1f))
                            DayKcalChip("Almuerzo", day.almuerzoKcal, Modifier.weight(1f))
                            DayKcalChip("Cena", day.cenaKcal, Modifier.weight(1f))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MacroBox(
    label: String,
    value: String,
    dotColor: Color,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    UniTonalCard(
        modifier = modifier,
        cornerRadius = 14.dp,
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(8.dp)
                    .clip(CircleShape)
                    .background(dotColor),
            )
            Text(text = label, style = MaterialTheme.typography.labelSmall, color = c.textMuted)
        }
        Spacer(Modifier.height(4.dp))
        Text(
            text = value,
            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
            color = c.textPrimary,
        )
    }
}

@Composable
private fun DayKcalChip(label: String, kcal: Int?, modifier: Modifier = Modifier) {
    val c = UniTheme.colors
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(c.cardTonal)
            .border(1.dp, c.borderSubtle.copy(alpha = 0.5f), RoundedCornerShape(10.dp))
            .padding(horizontal = 8.dp, vertical = 8.dp),
    ) {
        Column {
            Text(text = label, style = MaterialTheme.typography.labelSmall, color = c.textMuted)
            Text(
                text = kcal?.let { "$it kcal" } ?: "—",
                style = MaterialTheme.typography.labelMedium,
                color = if (kcal != null) c.textPrimary else c.textMuted,
            )
        }
    }
}
