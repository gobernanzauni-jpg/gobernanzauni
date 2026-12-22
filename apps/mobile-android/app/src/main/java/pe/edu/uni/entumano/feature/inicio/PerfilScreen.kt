package pe.edu.uni.entumano.feature.inicio

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import pe.edu.uni.entumano.core.designsystem.UniArchitecturalHero
import pe.edu.uni.entumano.core.designsystem.UniPalette
import pe.edu.uni.entumano.core.designsystem.UniTheme
import pe.edu.uni.entumano.core.designsystem.uniCanvasTexture
import pe.edu.uni.entumano.core.ui.UniElevatedCard
import pe.edu.uni.entumano.core.ui.UniSecondaryButton
import pe.edu.uni.entumano.core.ui.UniTonalCard
import pe.edu.uni.entumano.data.mock.StudentProfileMode
import pe.edu.uni.entumano.data.mock.UniMockRepository
import pe.edu.uni.entumano.ui.UniAppUiState

@Composable
fun PerfilScreen(
    uiState: UniAppUiState,
    onChangeProfileMode: (StudentProfileMode) -> Unit,
    onToggleDarkMode: (Boolean) -> Unit,
    onLogout: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val mock = UniMockRepository.student
    val displayCode = uiState.studentCode.ifBlank { mock.code }
    val displayFullName = uiState.studentFullName.ifBlank { mock.fullName }
    val displayInitials = uiState.studentInitials.ifBlank { mock.initials }
    val displayEmail = uiState.studentEmail.ifBlank { mock.email }
    val displayFaculty = uiState.studentFaculty.ifBlank { mock.faculty }
    val displaySubtitle = uiState.studentSpecialty.ifBlank { mock.cycle }
    val displayTerm = uiState.periodCode.ifBlank { "2026-I" }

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
                        text = "CUENTA INSTITUCIONAL",
                        style = MaterialTheme.typography.labelSmall,
                        color = UniPalette.Dorado200,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "Perfil",
                        style = MaterialTheme.typography.headlineLarge,
                        color = Color.White,
                    )
                    Text(
                        text = "$displayFullName · Código $displayCode",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color.White.copy(alpha = 0.84f),
                    )
                }
            }
        }

        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                UniElevatedCard(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(54.dp)
                                .clip(CircleShape)
                                .background(UniPalette.Guinda700),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = displayInitials,
                                style = MaterialTheme.typography.titleLarge,
                                color = Color.White,
                            )
                        }
                        Column {
                            Text(
                                text = displayFullName,
                                style = MaterialTheme.typography.titleLarge,
                                color = c.textPrimary,
                            )
                            Text(
                                text = displayEmail,
                                style = MaterialTheme.typography.bodyMedium,
                                color = c.textSecondary,
                            )
                        }
                    }

                    Spacer(Modifier.height(14.dp))

                    UniTonalCard(modifier = Modifier.fillMaxWidth()) {
                        ProfileKeyValueRow("Código UNI", displayCode)
                        Spacer(Modifier.height(6.dp))
                        ProfileKeyValueRow("Facultad", "$displayFaculty · $displaySubtitle")
                        Spacer(Modifier.height(6.dp))
                        ProfileKeyValueRow(
                            "Matrícula $displayTerm",
                            if (uiState.profileMode == StudentProfileMode.SIN_MATRICULA) "Sin vigencia" else "Vigente",
                        )
                    }
                }

                UniElevatedCard(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(
                            Icons.Rounded.Tune,
                            contentDescription = null,
                            tint = c.guindaPrimary,
                            modifier = Modifier.size(18.dp),
                        )
                        Text(
                            text = "Simular perfil de vista",
                            style = MaterialTheme.typography.titleSmall,
                            color = c.textPrimary,
                        )
                    }
                    Spacer(Modifier.height(10.dp))

                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        StudentProfileMode.entries.forEach { mode ->
                            val selected = mode == uiState.profileMode
                            Surface(
                                onClick = { onChangeProfileMode(mode) },
                                shape = RoundedCornerShape(12.dp),
                                color = if (selected) c.guindaTint else c.cardTonal,
                                border = BorderStroke(
                                    1.dp,
                                    if (selected) c.guindaPrimary else c.borderSubtle.copy(alpha = 0.5f),
                                ),
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 14.dp, vertical = 10.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        text = mode.label,
                                        style = MaterialTheme.typography.bodyMedium.copy(
                                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                                        ),
                                        color = if (selected) c.guindaPrimary else c.textPrimary,
                                    )
                                    if (selected) {
                                        Icon(
                                            Icons.Rounded.CheckCircle,
                                            contentDescription = null,
                                            tint = c.guindaPrimary,
                                            modifier = Modifier.size(18.dp),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                UniElevatedCard(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Icon(Icons.Rounded.DarkMode, contentDescription = null, tint = c.textSecondary)
                            Text(
                                text = "Tema oscuro",
                                style = MaterialTheme.typography.bodyMedium,
                                color = c.textPrimary,
                            )
                        }
                        Switch(
                            checked = c.isDark,
                            onCheckedChange = { onToggleDarkMode(it) },
                        )
                    }

                    Spacer(Modifier.height(14.dp))

                    UniSecondaryButton(
                        text = "Cerrar sesión",
                        icon = Icons.AutoMirrored.Rounded.Logout,
                        contentColor = c.danger,
                        onClick = onLogout,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
    }
}

@Composable
private fun ProfileKeyValueRow(label: String, value: String) {
    val c = UniTheme.colors
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(text = label, style = MaterialTheme.typography.bodySmall, color = c.textMuted)
        Text(
            text = value,
            style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
            color = c.textPrimary,
        )
    }
}
