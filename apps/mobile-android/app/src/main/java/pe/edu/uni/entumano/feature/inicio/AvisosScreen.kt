package pe.edu.uni.entumano.feature.inicio

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Bookmark
import androidx.compose.material.icons.rounded.BookmarkBorder
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import pe.edu.uni.entumano.core.designsystem.UniArchitecturalHero
import pe.edu.uni.entumano.core.designsystem.UniPalette
import pe.edu.uni.entumano.core.designsystem.UniTheme
import pe.edu.uni.entumano.core.designsystem.uniCanvasTexture
import pe.edu.uni.entumano.core.ui.UniBadgePill
import pe.edu.uni.entumano.core.ui.UniElevatedCard
import pe.edu.uni.entumano.data.mock.AvisoCategoria
import pe.edu.uni.entumano.data.mock.CampusAviso
import pe.edu.uni.entumano.data.mock.UniMockRepository

@Composable
fun AvisosScreen(
    selectedFilter: AvisoCategoria,
    savedIds: Set<String>,
    onSelectFilter: (AvisoCategoria) -> Unit,
    onToggleSave: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val filtered = UniMockRepository.avisos.filter {
        selectedFilter == AvisoCategoria.TODOS || it.category == selectedFilter
    }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .background(c.canvas)
            .uniCanvasTexture(c.isDark),
        contentPadding = PaddingValues(bottom = 104.dp),
    ) {
        item {
            UniArchitecturalHero(modifier = Modifier.fillMaxWidth()) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 20.dp, vertical = 20.dp),
                ) {
                    Text(
                        text = "VIDA UNIVERSITARIA",
                        style = MaterialTheme.typography.labelSmall,
                        color = UniPalette.Dorado200,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "Explorar",
                        style = MaterialTheme.typography.headlineLarge,
                        color = Color.White,
                    )
                    Text(
                        text = "Talleres, conferencias y avisos abiertos en la UNI",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color.White.copy(alpha = 0.82f),
                    )
                }
            }
        }

        item {
            LazyRow(
                contentPadding = PaddingValues(horizontal = 18.dp, vertical = 14.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(AvisoCategoria.entries) { category ->
                    val selected = category == selectedFilter
                    FilterChip(
                        selected = selected,
                        onClick = { onSelectFilter(category) },
                        label = {
                            Text(
                                text = category.label,
                                style = MaterialTheme.typography.labelLarge,
                            )
                        },
                        shape = RoundedCornerShape(12.dp),
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = c.guindaPrimary,
                            selectedLabelColor = Color.White,
                            containerColor = c.cardElevated,
                            labelColor = c.textSecondary,
                        ),
                    )
                }
            }
        }

        items(filtered, key = { it.id }) { aviso ->
            AvisoCard(
                aviso = aviso,
                isSaved = aviso.id in savedIds,
                onToggleSave = { onToggleSave(aviso.id) },
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp, vertical = 6.dp),
            )
        }
    }
}

@Composable
private fun AvisoCard(
    aviso: CampusAviso,
    isSaved: Boolean,
    onToggleSave: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val (catBg, catFg, catLabel) = when (aviso.category) {
        AvisoCategoria.TALLER -> Triple(c.infoSoft, c.infoText, "TALLER")
        AvisoCategoria.CONFERENCIA -> Triple(c.dangerSoft, c.dangerText, "CONFERENCIA")
        AvisoCategoria.CHARLA -> Triple(c.successSoft, c.successText, "CHARLA")
        AvisoCategoria.TODOS -> Triple(c.cardMuted, c.textSecondary, "AVISO")
    }

    UniElevatedCard(modifier = modifier) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            UniBadgePill(
                text = catLabel,
                containerColor = catBg,
                contentColor = catFg,
            )
            if (aviso.isNew) {
                UniBadgePill(
                    text = "Nuevo",
                    containerColor = c.goldSoft,
                    contentColor = c.goldAccent,
                    showPulseDot = true,
                )
            }
        }

        Spacer(Modifier.height(10.dp))

        Text(
            text = aviso.title,
            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
            color = c.textPrimary,
        )
        Spacer(Modifier.height(4.dp))
        Text(
            text = aviso.description,
            style = MaterialTheme.typography.bodyMedium,
            color = c.textSecondary,
        )

        Spacer(Modifier.height(12.dp))

        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            AvisoMetaLine(Icons.Rounded.CalendarMonth, "${aviso.date} · ${aviso.time}")
            AvisoMetaLine(Icons.Rounded.LocationOn, aviso.place)
            AvisoMetaLine(Icons.Rounded.Groups, aviso.organizer)
        }

        Spacer(Modifier.height(12.dp))
        HorizontalDivider(color = c.borderSubtle.copy(alpha = 0.6f))
        Spacer(Modifier.height(10.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = aviso.capacity,
                style = MaterialTheme.typography.labelMedium,
                color = c.textMuted,
            )
            OutlinedButton(
                onClick = onToggleSave,
                shape = RoundedCornerShape(12.dp),
                border = BorderStroke(
                    1.dp,
                    if (isSaved) c.guindaPrimary else c.borderSubtle,
                ),
                colors = ButtonDefaults.outlinedButtonColors(
                    containerColor = if (isSaved) c.guindaTint else Color.Transparent,
                    contentColor = if (isSaved) c.guindaPrimary else c.textPrimary,
                ),
            ) {
                Icon(
                    imageVector = if (isSaved) Icons.Rounded.Bookmark else Icons.Rounded.BookmarkBorder,
                    contentDescription = null,
                    modifier = Modifier.size(17.dp),
                )
                Spacer(Modifier.size(6.dp))
                Text(
                    text = if (isSaved) "Te interesa" else "Me interesa",
                    style = MaterialTheme.typography.labelMedium,
                )
            }
        }
    }
}

@Composable
private fun AvisoMetaLine(icon: ImageVector, text: String) {
    val c = UniTheme.colors
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = c.textMuted,
            modifier = Modifier.size(16.dp),
        )
        Text(
            text = text,
            style = MaterialTheme.typography.bodySmall,
            color = c.textSecondary,
        )
    }
}
