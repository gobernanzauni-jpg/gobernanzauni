package pe.edu.uni.entumano.feature.inicio

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.foundation.layout.offset
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.sp
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import pe.edu.uni.entumano.R
import pe.edu.uni.entumano.core.designsystem.UniArchitecturalHero
import pe.edu.uni.entumano.core.designsystem.UniPalette
import pe.edu.uni.entumano.core.designsystem.UniTheme
import pe.edu.uni.entumano.core.designsystem.uniCanvasTexture
import pe.edu.uni.entumano.core.ui.HangingBulbPullSwitch
import pe.edu.uni.entumano.core.ui.UniBadgePill
import pe.edu.uni.entumano.core.ui.UniElevatedCard
import pe.edu.uni.entumano.core.ui.UniGlassIconButton
import pe.edu.uni.entumano.core.ui.UniSecondaryButton
import pe.edu.uni.entumano.core.ui.UniSectionHeader
import pe.edu.uni.entumano.core.ui.RectorAudioState
import pe.edu.uni.entumano.core.ui.UniTonalCard
import pe.edu.uni.entumano.core.ui.UniWaveformVisualizer
import pe.edu.uni.entumano.data.mock.ActivityTone
import pe.edu.uni.entumano.data.mock.PortalServiceTile
import pe.edu.uni.entumano.data.mock.StudentProfileMode
import pe.edu.uni.entumano.data.mock.UniMockRepository
import pe.edu.uni.entumano.ui.UniAppUiState

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PortalScreen(
    uiState: UniAppUiState,
    rectorAudio: RectorAudioState,
    onOpenRectorado: () -> Unit,
    onOpenComedor: () -> Unit,
    onOpenTransporte: () -> Unit,
    onOpenAvisos: () -> Unit,
    onChangeProfileMode: (StudentProfileMode) -> Unit,
    onToggleDarkMode: (Boolean) -> Unit,
    onLogout: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val mock = UniMockRepository.student
    val displayCode = uiState.studentCode.ifBlank { mock.code }
    val displayFirstName = uiState.studentFirstName.ifBlank { mock.firstName }
    val displayFullName = uiState.studentFullName.ifBlank { mock.fullName }
    val displayFaculty = uiState.studentFaculty.ifBlank { mock.faculty }
    val displayEmail = uiState.studentEmail.ifBlank { mock.email }
    val displayInitials = uiState.studentInitials.ifBlank { mock.initials }
    val displayTerm = uiState.periodCode.ifBlank { "2026-I" }
    val displaySubtitle = uiState.studentSpecialty.ifBlank { mock.cycle }
    var showProfileSheet by remember { mutableStateOf(false) }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .background(c.canvas)
            .uniCanvasTexture(c.isDark),
        contentPadding = PaddingValues(bottom = 104.dp),
    ) {
        item {
            Box(modifier = Modifier.fillMaxWidth()) {
                UniArchitecturalHero(
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .statusBarsPadding()
                            .padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 54.dp),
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
                                Surface(
                                    modifier = Modifier.size(38.dp),
                                    shape = RoundedCornerShape(11.dp),
                                    color = Color.White,
                                    border = BorderStroke(1.5.dp, UniPalette.Dorado400),
                                ) {
                                    Box(
                                        modifier = Modifier.padding(3.dp),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Image(
                                            painter = painterResource(R.drawable.logo_uni_oficial),
                                            contentDescription = "Escudo oficial UNI",
                                            contentScale = ContentScale.Fit,
                                            modifier = Modifier.fillMaxSize(),
                                        )
                                    }
                                }
                                Text(
                                    text = "UNI EN LA PALMA\nDE TU MANO",
                                    style = MaterialTheme.typography.labelMedium.copy(
                                        fontWeight = FontWeight.Bold,
                                        letterSpacing = 0.6.sp,
                                        lineHeight = 14.sp,
                                    ),
                                    color = UniPalette.Dorado200,
                                )
                            }

                            Row(
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                UniGlassIconButton(
                                    icon = Icons.Rounded.Notifications,
                                    contentDescription = "Avisos",
                                    badgeCount = 2,
                                    onClick = onOpenAvisos,
                                )
                                Box(
                                    modifier = Modifier
                                        .size(42.dp)
                                        .clip(CircleShape)
                                        .background(
                                            Brush.linearGradient(
                                                listOf(UniPalette.Dorado400, UniPalette.Dorado600),
                                            )
                                        )
                                        .border(1.5.dp, Color.White.copy(alpha = 0.65f), CircleShape)
                                        .clickable { showProfileSheet = true },
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Text(
                                        text = displayInitials,
                                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                                        color = UniPalette.Guinda950,
                                    )
                                }
                            }
                        }

                        Spacer(Modifier.height(18.dp))

                        Text(
                            text = "Buenos días, $displayFirstName",
                            style = MaterialTheme.typography.headlineLarge,
                            color = Color.White,
                        )
                        Spacer(Modifier.height(4.dp))

                        Text(
                            text = "$displayFaculty · $displayCode",
                            style = MaterialTheme.typography.bodyMedium,
                            color = Color.White.copy(alpha = 0.85f),
                        )

                        Spacer(Modifier.height(10.dp))

                        val badgeText = when (uiState.profileMode) {
                            StudentProfileMode.ESTUDIANTE -> "Matrícula $displayTerm vigente"
                            StudentProfileMode.RESIDENTE -> "Residente universitario · $displayTerm"
                            StudentProfileMode.SIN_MATRICULA -> "Matrícula sin vigencia"
                        }
                        UniBadgePill(
                            text = badgeText,
                            containerColor = Color.White.copy(alpha = 0.14f),
                            contentColor = if (uiState.profileMode == StudentProfileMode.SIN_MATRICULA) {
                                Color(0xFFFFB4C2)
                            } else {
                                UniPalette.Dorado200
                            },
                            showPulseDot = false,
                        )
                    }
                }

                // Hanging animated pull-cord bulb right between the UNI header and notification/avatar controls
                HangingBulbPullSwitch(
                    isDark = c.isDark,
                    onToggleDark = { onToggleDarkMode(!c.isDark) },
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(end = 124.dp),
                )

                // Compact Rectorado Voice Player bridging the hero & canvas boundary (open detail ONLY via chevron arrow)
                UniElevatedCard(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .padding(horizontal = 18.dp)
                        .offset(y = 47.dp),
                    borderBrush = Brush.linearGradient(
                        listOf(
                            UniPalette.Dorado400.copy(alpha = 0.70f),
                            c.guindaPrimary.copy(alpha = 0.28f),
                        )
                    ),
                    containerColor = c.cardElevated,
                    cornerRadius = 20.dp,
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(44.dp)
                                .clip(CircleShape)
                                .background(
                                    Brush.linearGradient(
                                        listOf(UniPalette.Guinda700, UniPalette.Guinda900),
                                    )
                                )
                                .border(
                                    width = if (rectorAudio.isPlaying) 2.dp else 1.5.dp,
                                    color = UniPalette.Dorado400.copy(alpha = if (rectorAudio.isPlaying) 1f else 0.7f),
                                    shape = CircleShape,
                                )
                                .clickable { rectorAudio.toggle() },
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = if (rectorAudio.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                                contentDescription = if (rectorAudio.isPlaying) "Pausar mensaje" else "Reproducir mensaje",
                                tint = Color.White,
                                modifier = Modifier.size(24.dp),
                            )
                        }

                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Mensaje del Rector Juan Rodriguez",
                                style = MaterialTheme.typography.titleSmall.copy(
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.5.sp,
                                ),
                                color = c.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                text = if (rectorAudio.isPlaying || rectorAudio.progress > 0f) {
                                    "Inicio del ciclo $displayTerm · ${rectorAudio.timeLabel}"
                                } else {
                                    "Inicio del ciclo $displayTerm · audio de ${rectorAudio.durationLabel}"
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = c.textMuted,
                                maxLines = 1,
                            )
                            Spacer(Modifier.height(5.dp))
                            UniWaveformVisualizer(
                                isPlaying = rectorAudio.isPlaying,
                                progress = rectorAudio.progress,
                                activeColor = c.guindaPrimary,
                                inactiveColor = c.borderSubtle,
                                onSeek = { fraction -> rectorAudio.seekToFraction(fraction) },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(22.dp),
                            )
                        }

                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(CircleShape)
                                .background(c.guindaTint)
                                .clickable(onClick = onOpenRectorado),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ChevronRight,
                                contentDescription = "Abrir canal del Rectorado",
                                tint = c.guindaPrimary,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                    }
                }
            }
        }

        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
            ) {
                Spacer(Modifier.height(62.dp))

                if (uiState.profileMode == StudentProfileMode.SIN_MATRICULA) {
                    UniTonalCard(
                        containerColor = c.dangerSoft,
                        cornerRadius = 18.dp,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 14.dp),
                    ) {
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            verticalAlignment = Alignment.Top,
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Lock,
                                contentDescription = null,
                                tint = c.dangerText,
                                modifier = Modifier.padding(top = 2.dp),
                            )
                            Column {
                                Text(
                                    text = "Tu matrícula no figura vigente este ciclo",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = c.dangerText,
                                )
                                Spacer(Modifier.height(2.dp))
                                Text(
                                    text = "Se inhabilitaron los accesos a Comedor y La Burra. Acércate a Bienestar Universitario si es un error.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = c.dangerText.copy(alpha = 0.88f),
                                )
                            }
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "MIS SERVICIOS",
                        style = MaterialTheme.typography.titleMedium.copy(
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = 0.5.sp,
                        ),
                        color = c.guindaPrimary,
                    )
                    Text(
                        text = "Todo en un solo lugar",
                        style = MaterialTheme.typography.bodySmall,
                        color = c.textMuted,
                    )
                }

                Spacer(Modifier.height(14.dp))

                val activeBlocked = uiState.profileMode == StudentProfileMode.SIN_MATRICULA
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    UniMockRepository.services.chunked(4).forEach { rowItems ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            rowItems.forEach { tile ->
                                val isPhase1 = tile.phase == 1
                                ServiceGridTile(
                                    tile = tile,
                                    isPhase1 = isPhase1,
                                    blocked = activeBlocked && isPhase1,
                                    onClick = {
                                        if (!activeBlocked) {
                                            when (tile.id) {
                                                "comedor" -> onOpenComedor()
                                                "transporte" -> onOpenTransporte()
                                            }
                                        }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                            }
                        }
                    }
                }

                Spacer(Modifier.height(24.dp))

                UniSectionHeader(
                    title = "Mi actividad",
                    subtitle = "Solo operaciones confirmadas y estados finales",
                )

                Spacer(Modifier.height(12.dp))

                UniElevatedCard(
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
                ) {
                    UniMockRepository.activities.forEachIndexed { idx, act ->
                        val (bg, fg) = when (act.tone) {
                            ActivityTone.SUCCESS -> c.successSoft to c.successText
                            ActivityTone.WARNING -> c.warningSoft to c.warningText
                            ActivityTone.NEUTRAL -> c.cardMuted to c.textSecondary
                        }
                        Column(modifier = Modifier.fillMaxWidth()) {
                            Text(
                                text = act.group,
                                style = MaterialTheme.typography.labelSmall,
                                color = c.textMuted,
                            )
                            Spacer(Modifier.height(4.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = act.title,
                                        style = MaterialTheme.typography.titleSmall,
                                        color = c.textPrimary,
                                    )
                                    Text(
                                        text = act.subtitle,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = c.textSecondary,
                                    )
                                }
                                Spacer(Modifier.width(8.dp))
                                UniBadgePill(
                                    text = act.statusText,
                                    containerColor = bg,
                                    contentColor = fg,
                                )
                            }
                        }
                        if (idx < UniMockRepository.activities.lastIndex) {
                            HorizontalDivider(
                                modifier = Modifier.padding(vertical = 12.dp),
                                color = c.borderSubtle.copy(alpha = 0.6f),
                            )
                        }
                    }
                }
            }
        }
    }

    if (showProfileSheet) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { showProfileSheet = false },
            sheetState = sheetState,
            containerColor = c.cardElevated,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 22.dp)
                    .padding(bottom = 28.dp),
            ) {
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

                Spacer(Modifier.height(16.dp))

                UniTonalCard(modifier = Modifier.fillMaxWidth()) {
                    ProfileInfoRow("Código", displayCode)
                    Spacer(Modifier.height(6.dp))
                    ProfileInfoRow("Facultad", "$displayFaculty · $displaySubtitle")
                    Spacer(Modifier.height(6.dp))
                    ProfileInfoRow(
                        "Matrícula $displayTerm",
                        if (uiState.profileMode == StudentProfileMode.SIN_MATRICULA) "Sin vigencia" else "Vigente",
                    )
                }

                Spacer(Modifier.height(16.dp))

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(Icons.Rounded.Tune, contentDescription = null, tint = c.guindaPrimary, modifier = Modifier.size(18.dp))
                    Text(
                        text = "Simular perfil de vista",
                        style = MaterialTheme.typography.titleSmall,
                        color = c.textPrimary,
                    )
                }
                Spacer(Modifier.height(8.dp))

                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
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

                Spacer(Modifier.height(14.dp))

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

                Spacer(Modifier.height(16.dp))

                UniSecondaryButton(
                    text = "Cerrar sesión",
                    icon = Icons.AutoMirrored.Rounded.Logout,
                    contentColor = c.danger,
                    onClick = {
                        showProfileSheet = false
                        onLogout()
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

@Composable
private fun ServiceGridTile(
    tile: PortalServiceTile,
    isPhase1: Boolean,
    blocked: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val active = isPhase1 && !blocked

    Box(
        modifier = modifier.alpha(if (blocked) 0.50f else 1f),
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .then(
                    if (active) {
                        Modifier.clickable(onClick = onClick)
                    } else {
                        Modifier
                    }
                ),
            shape = RoundedCornerShape(16.dp),
            color = if (active) c.cardElevated else c.cardElevated.copy(alpha = 0.85f),
            border = BorderStroke(
                width = if (active) 1.3.dp else 1.dp,
                color = if (active) c.guindaPrimary.copy(alpha = 0.55f) else c.borderSubtle.copy(alpha = 0.65f),
            ),
            shadowElevation = if (active) 5.dp else 1.dp,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 4.dp, vertical = 11.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(7.dp),
            ) {
                ServiceIllustratedIcon(
                    serviceId = tile.id,
                    isFeatured = isPhase1,
                    cornerRadius = 12.dp,
                    modifier = Modifier.size(44.dp),
                )
                Text(
                    text = tile.title,
                    style = MaterialTheme.typography.labelMedium.copy(
                        fontSize = 11.5.sp,
                        fontWeight = if (active) FontWeight.Bold else FontWeight.SemiBold,
                    ),
                    color = if (active) c.textPrimary else c.textSecondary,
                    textAlign = TextAlign.Center,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }

        if (isPhase1) {
            Surface(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .offset(x = 3.dp, y = (-7).dp),
                shape = CircleShape,
                color = if (blocked) c.danger else UniPalette.Emerald600,
                shadowElevation = 3.dp,
            ) {
                Text(
                    text = if (blocked) "BLOQ" else "FASE 1",
                    style = MaterialTheme.typography.labelSmall.copy(fontSize = 8.5.sp),
                    color = Color.White,
                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                )
            }
        }
    }
}

@Composable
private fun ProfileInfoRow(label: String, value: String) {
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
