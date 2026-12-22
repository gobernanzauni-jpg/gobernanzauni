package pe.edu.uni.entumano.feature.inicio

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BookmarkRemove
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import pe.edu.uni.entumano.core.ui.UniElevatedCard
import pe.edu.uni.entumano.core.ui.UniSectionHeader
import pe.edu.uni.entumano.core.ui.UniTonalCard
import pe.edu.uni.entumano.data.mock.UniMockRepository

@Composable
fun FavoritosScreen(
    favoriteServiceIds: Set<String>,
    savedAvisoIds: Set<String>,
    blockedPhase1: Boolean,
    onOpenService: (String) -> Unit,
    onToggleFavoriteService: (String) -> Unit,
    onToggleSaveAviso: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val favoriteServices = UniMockRepository.services.filter { it.id in favoriteServiceIds }
    val savedAvisos = UniMockRepository.avisos.filter { it.id in savedAvisoIds }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .background(c.canvas)
            .uniCanvasTexture(c.isDark),
        contentPadding = PaddingValues(bottom = 112.dp),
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
                        text = "ACCESOS GUARDADOS",
                        style = MaterialTheme.typography.labelSmall,
                        color = UniPalette.Dorado200,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "Favoritos",
                        style = MaterialTheme.typography.headlineLarge,
                        color = Color.White,
                    )
                    Text(
                        text = "Tus servicios frecuentes y eventos universitarios guardados",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color.White.copy(alpha = 0.82f),
                    )
                }
            }
        }

        item {
            Column(modifier = Modifier.padding(horizontal = 16.dp, vertical = 16.dp)) {
                UniSectionHeader(
                    title = "Servicios fijados",
                    subtitle = "${favoriteServices.size} servicios en tu lista rápida",
                )
            }
        }

        if (favoriteServices.isEmpty()) {
            item {
                UniTonalCard(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp),
                ) {
                    Text(
                        text = "Aún no tienes servicios fijados en favoritos.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = c.textSecondary,
                    )
                }
            }
        } else {
            items(favoriteServices, key = { it.id }) { service ->
                val isPhase1 = service.phase == 1
                val blocked = isPhase1 && blockedPhase1
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 5.dp)
                        .then(
                            if (isPhase1 && !blocked) {
                                Modifier.clickable { onOpenService(service.id) }
                            } else {
                                Modifier
                            },
                        ),
                    shape = RoundedCornerShape(18.dp),
                    color = c.cardElevated,
                    border = BorderStroke(1.dp, c.borderSubtle.copy(alpha = 0.7f)),
                    shadowElevation = 2.dp,
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        ServiceIllustratedIcon(
                            serviceId = service.id,
                            isFeatured = isPhase1,
                            cornerRadius = 12.dp,
                            modifier = Modifier.size(44.dp),
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = service.title,
                                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = c.textPrimary,
                            )
                            Text(
                                text = if (blocked) "Requiere matrícula vigente" else service.subtitle,
                                style = MaterialTheme.typography.bodySmall,
                                color = if (blocked) c.danger else c.textSecondary,
                            )
                        }
                        IconButton(onClick = { onToggleFavoriteService(service.id) }) {
                            Icon(
                                imageVector = if (service.id in favoriteServiceIds) {
                                    Icons.Rounded.Favorite
                                } else {
                                    Icons.Rounded.FavoriteBorder
                                },
                                contentDescription = "Quitar de favoritos",
                                tint = c.guindaPrimary,
                            )
                        }
                    }
                }
            }
        }

        item {
            Column(modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 18.dp, bottom = 8.dp)) {
                UniSectionHeader(
                    title = "Eventos guardados",
                    subtitle = "${savedAvisos.size} avisos desde Explorar",
                )
            }
        }

        if (savedAvisos.isEmpty()) {
            item {
                UniTonalCard(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp),
                ) {
                    Text(
                        text = "Guarda talleres o charlas desde Explorar para verlos aquí.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = c.textSecondary,
                    )
                }
            }
        } else {
            items(savedAvisos, key = { it.id }) { aviso ->
                UniElevatedCard(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 6.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        UniBadgePill(
                            text = aviso.category.label,
                            containerColor = c.guindaTint,
                            contentColor = c.guindaPrimary,
                        )
                        IconButton(onClick = { onToggleSaveAviso(aviso.id) }) {
                            Icon(
                                imageVector = Icons.Rounded.BookmarkRemove,
                                contentDescription = "Quitar evento guardado",
                                tint = c.textMuted,
                            )
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = aviso.title,
                        style = MaterialTheme.typography.titleMedium,
                        color = c.textPrimary,
                    )
                    Spacer(Modifier.height(4.dp))
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(
                            Icons.Rounded.CalendarMonth,
                            contentDescription = null,
                            tint = c.textMuted,
                            modifier = Modifier.size(15.dp),
                        )
                        Text(
                            text = "${aviso.date} · ${aviso.time} · ${aviso.place}",
                            style = MaterialTheme.typography.bodySmall,
                            color = c.textSecondary,
                        )
                    }
                }
            }
        }
    }
}
