package pe.edu.uni.entumano.core.ui

import android.media.MediaPlayer
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import kotlinx.coroutines.delay
import pe.edu.uni.entumano.R
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import pe.edu.uni.entumano.core.designsystem.UniPalette
import pe.edu.uni.entumano.core.designsystem.UniTheme

@Composable
fun UniGlassIconButton(
    icon: ImageVector,
    contentDescription: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    badgeCount: Int = 0,
    onDark: Boolean = true,
) {
    val c = UniTheme.colors
    val bg = if (onDark) Color.White.copy(alpha = 0.14f) else c.cardTonal
    val border = if (onDark) Color.White.copy(alpha = 0.22f) else c.borderSubtle
    val tint = if (onDark) Color.White else c.textPrimary

    Box(modifier = modifier) {
        Box(
            modifier = Modifier
                .size(42.dp)
                .clip(CircleShape)
                .background(bg)
                .border(1.dp, border, CircleShape)
                .clickable(onClick = onClick),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = icon,
                contentDescription = contentDescription,
                tint = tint,
                modifier = Modifier.size(20.dp),
            )
        }
        if (badgeCount > 0) {
            Box(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .size(18.dp)
                    .clip(CircleShape)
                    .background(UniPalette.Crimson600)
                    .border(1.5.dp, if (onDark) UniPalette.Guinda900 else c.canvas, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = if (badgeCount > 9) "9+" else badgeCount.toString(),
                    style = MaterialTheme.typography.labelSmall,
                    color = Color.White,
                )
            }
        }
    }
}

@Composable
fun UniBadgePill(
    text: String,
    containerColor: Color,
    contentColor: Color,
    modifier: Modifier = Modifier,
    leadingIcon: ImageVector? = null,
    showPulseDot: Boolean = false,
) {
    val pulseTransition = rememberInfiniteTransition(label = "pillPulse")
    val dotAlpha by pulseTransition.animateFloat(
        initialValue = 1f,
        targetValue = 0.35f,
        animationSpec = infiniteRepeatable(
            animation = tween(900, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "pulseAlpha",
    )

    Surface(
        modifier = modifier,
        shape = CircleShape,
        color = containerColor,
        border = BorderStroke(0.75.dp, contentColor.copy(alpha = 0.18f)),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            if (showPulseDot) {
                Box(
                    modifier = Modifier
                        .size(7.dp)
                        .clip(CircleShape)
                        .background(contentColor.copy(alpha = dotAlpha)),
                )
            }
            if (leadingIcon != null) {
                Icon(
                    imageVector = leadingIcon,
                    contentDescription = null,
                    tint = contentColor,
                    modifier = Modifier.size(14.dp),
                )
            }
            Text(
                text = text,
                style = MaterialTheme.typography.labelMedium,
                color = contentColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
fun UniElevatedCard(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    containerColor: Color = UniTheme.colors.cardElevated,
    borderBrush: Brush? = null,
    cornerRadius: Dp = 20.dp,
    contentPadding: PaddingValues = PaddingValues(18.dp),
    content: @Composable ColumnScope.() -> Unit,
) {
    val c = UniTheme.colors
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed && onClick != null) 0.985f else 1f,
        animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
        label = "cardScale",
    )

    val shape = RoundedCornerShape(cornerRadius)
    val defaultBorder = borderBrush ?: Brush.verticalGradient(
        colors = listOf(
            if (c.isDark) Color.White.copy(alpha = 0.08f) else Color.White,
            c.borderSubtle.copy(alpha = 0.7f),
        )
    )

    Surface(
        modifier = modifier
            .scale(scale)
            .shadow(
                elevation = if (c.isDark) 2.dp else 8.dp,
                shape = shape,
                ambientColor = UniPalette.Guinda900.copy(alpha = 0.12f),
                spotColor = UniPalette.Guinda900.copy(alpha = 0.10f),
            )
            .then(
                if (onClick != null) {
                    Modifier.clickable(
                        interactionSource = interactionSource,
                        indication = null,
                        onClick = onClick,
                    )
                } else {
                    Modifier
                }
            ),
        shape = shape,
        color = containerColor,
        border = BorderStroke(1.dp, defaultBorder),
    ) {
        Column(
            modifier = Modifier.padding(contentPadding),
            content = content,
        )
    }
}

@Composable
fun UniTonalCard(
    modifier: Modifier = Modifier,
    containerColor: Color = UniTheme.colors.cardTonal,
    cornerRadius: Dp = 16.dp,
    contentPadding: PaddingValues = PaddingValues(14.dp),
    content: @Composable ColumnScope.() -> Unit,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(cornerRadius),
        color = containerColor,
        border = BorderStroke(1.dp, UniTheme.colors.borderSubtle.copy(alpha = 0.5f)),
    ) {
        Column(modifier = Modifier.padding(contentPadding), content = content)
    }
}

@Composable
fun UniSectionHeader(
    title: String,
    subtitle: String? = null,
    modifier: Modifier = Modifier,
    trailing: (@Composable () -> Unit)? = null,
) {
    val c = UniTheme.colors
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleLarge,
                color = c.textPrimary,
            )
            if (subtitle != null) {
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = c.textMuted,
                )
            }
        }
        if (trailing != null) {
            Spacer(Modifier.width(8.dp))
            trailing()
        }
    }
}

@Composable
fun UniPrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    icon: ImageVector? = null,
) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.height(52.dp),
        shape = RoundedCornerShape(14.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = UniPalette.Guinda700,
            contentColor = Color.White,
            disabledContainerColor = UniTheme.colors.cardMuted,
            disabledContentColor = UniTheme.colors.textMuted,
        ),
        elevation = ButtonDefaults.buttonElevation(defaultElevation = 3.dp, pressedElevation = 0.dp),
    ) {
        if (icon != null) {
            Icon(icon, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
        }
        Text(
            text = text,
            style = MaterialTheme.typography.labelLarge,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
fun UniSecondaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    icon: ImageVector? = null,
    contentColor: Color = UniTheme.colors.guindaPrimary,
) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.height(48.dp),
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.2.dp, contentColor.copy(alpha = 0.35f)),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = contentColor),
    ) {
        if (icon != null) {
            Icon(icon, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
        }
        Text(
            text = text,
            style = MaterialTheme.typography.labelLarge,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
fun <T> UniSegmentedSelector(
    items: List<T>,
    selectedItem: T,
    onSelect: (T) -> Unit,
    labelOf: (T) -> String,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        color = c.cardMuted,
        border = BorderStroke(1.dp, c.borderSubtle.copy(alpha = 0.6f)),
    ) {
        Row(
            modifier = Modifier.padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            items.forEach { item ->
                val selected = item == selectedItem
                val bg by animateColorAsState(
                    targetValue = if (selected) c.cardElevated else Color.Transparent,
                    label = "segBg",
                )
                val fg by animateColorAsState(
                    targetValue = if (selected) c.guindaPrimary else c.textSecondary,
                    label = "segFg",
                )
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(12.dp))
                        .then(
                            if (selected) {
                                Modifier.shadow(2.dp, RoundedCornerShape(12.dp))
                            } else {
                                Modifier
                            }
                        )
                        .background(bg)
                        .clickable { onSelect(item) }
                        .padding(vertical = 10.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = labelOf(item),
                        style = MaterialTheme.typography.labelLarge.copy(
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        ),
                        color = fg,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}

/**
 * Custom perforated ticket shape with smooth semicircular side cutouts at notchFraction.
 */
class PerforatedTicketShape(
    private val cornerRadius: Dp = 22.dp,
    private val notchRadius: Dp = 14.dp,
    private val notchFraction: Float = 0.56f,
) : Shape {
    override fun createOutline(
        size: Size,
        layoutDirection: LayoutDirection,
        density: Density,
    ): Outline {
        val cr = with(density) { cornerRadius.toPx() }
        val nr = with(density) { notchRadius.toPx() }
        val notchY = size.height * notchFraction

        val path = Path().apply {
            moveTo(cr, 0f)
            lineTo(size.width - cr, 0f)
            arcTo(
                rect = Rect(size.width - 2 * cr, 0f, size.width, 2 * cr),
                startAngleDegrees = -90f,
                sweepAngleDegrees = 90f,
                forceMoveTo = false,
            )
            lineTo(size.width, notchY - nr)
            arcTo(
                rect = Rect(size.width - nr, notchY - nr, size.width + nr, notchY + nr),
                startAngleDegrees = -90f,
                sweepAngleDegrees = -180f,
                forceMoveTo = false,
            )
            lineTo(size.width, size.height - cr)
            arcTo(
                rect = Rect(size.width - 2 * cr, size.height - 2 * cr, size.width, size.height),
                startAngleDegrees = 0f,
                sweepAngleDegrees = 90f,
                forceMoveTo = false,
            )
            lineTo(cr, size.height)
            arcTo(
                rect = Rect(0f, size.height - 2 * cr, 2 * cr, size.height),
                startAngleDegrees = 90f,
                sweepAngleDegrees = 90f,
                forceMoveTo = false,
            )
            lineTo(0f, notchY + nr)
            arcTo(
                rect = Rect(-nr, notchY - nr, nr, notchY + nr),
                startAngleDegrees = 90f,
                sweepAngleDegrees = -180f,
                forceMoveTo = false,
            )
            lineTo(0f, cr)
            arcTo(
                rect = Rect(0f, 0f, 2 * cr, 2 * cr),
                startAngleDegrees = 180f,
                sweepAngleDegrees = 90f,
                forceMoveTo = false,
            )
            close()
        }
        return Outline.Generic(path)
    }
}

@Composable
fun UniTicketTearDivider(
    modifier: Modifier = Modifier,
    color: Color = UniTheme.colors.borderSubtle,
) {
    Canvas(
        modifier = modifier
            .fillMaxWidth()
            .height(2.dp),
    ) {
        drawLine(
            color = color,
            start = Offset(16.dp.toPx(), size.height / 2f),
            end = Offset(size.width - 16.dp.toPx(), size.height / 2f),
            strokeWidth = 1.5.dp.toPx(),
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(12f, 10f), 0f),
        )
    }
}

/**
 * Deterministic crisp vector 2D QR visual generated from seed text.
 */
@Composable
fun UniVectorQrCode(
    seed: String,
    modifier: Modifier = Modifier,
    foreground: Color = Color(0xFF1A1413),
    background: Color = Color.White,
) {
    val matrix = remember(seed) {
        val gridSize = 21
        val grid = Array(gridSize) { BooleanArray(gridSize) }

        fun drawFinder(ox: Int, oy: Int) {
            for (y in 0 until 7) {
                for (x in 0 until 7) {
                    val border = x == 0 || x == 6 || y == 0 || y == 6
                    val center = x in 2..4 && y in 2..4
                    grid[oy + y][ox + x] = border || center
                }
            }
        }
        drawFinder(0, 0)
        drawFinder(gridSize - 7, 0)
        drawFinder(0, gridSize - 7)

        var hash = seed.hashCode().toLong() and 0xFFFFFFFFL
        for (y in 0 until gridSize) {
            for (x in 0 until gridSize) {
                val inFinder =
                    (x < 8 && y < 8) ||
                        (x >= gridSize - 8 && y < 8) ||
                        (x < 8 && y >= gridSize - 8)
                if (!inFinder) {
                    if (x == 6 || y == 6) {
                        grid[y][x] = (x + y) % 2 == 0
                    } else {
                        hash = (hash * 1664525L + 1013904223L) and 0xFFFFFFFFL
                        grid[y][x] = ((hash ushr 16) and 1L) == 1L
                    }
                }
            }
        }
        grid
    }

    Box(
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .background(background)
            .padding(14.dp),
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val count = matrix.size
            val cell = size.minDimension / count
            for (y in 0 until count) {
                for (x in 0 until count) {
                    if (matrix[y][x]) {
                        drawRoundRect(
                            color = foreground,
                            topLeft = Offset(x * cell, y * cell),
                            size = Size(cell * 0.92f, cell * 0.92f),
                            cornerRadius = CornerRadius(cell * 0.18f, cell * 0.18f),
                        )
                    }
                }
            }
        }
    }
}

/**
 * Crisp Code-128 style 1D barcode for physical cafeteria door scanners.
 */
@Composable
fun UniBarcodeView(
    code: String,
    modifier: Modifier = Modifier,
    barColor: Color = Color(0xFF1A1413),
) {
    val bars = remember(code) {
        val weights = mutableListOf<Int>()
        weights.addAll(listOf(2, 1, 2, 1, 1, 2))
        code.forEachIndexed { idx, ch ->
            val v = ch.code + idx * 7
            weights.add(1 + (v % 3))
            weights.add(1 + ((v / 3) % 2))
            weights.add(1 + ((v / 5) % 3))
            weights.add(1 + ((v / 7) % 2))
        }
        weights.addAll(listOf(2, 1, 1, 2, 1, 2))
        weights
    }

    Canvas(modifier = modifier) {
        val totalUnits = bars.sum().toFloat()
        val unitWidth = size.width / totalUnits
        var x = 0f
        bars.forEachIndexed { index, units ->
            val w = units * unitWidth
            if (index % 2 == 0) {
                drawRect(
                    color = barColor,
                    topLeft = Offset(x, 0f),
                    size = Size(w, size.height),
                )
            }
            x += w
        }
    }
}

@Stable
class RectorAudioState(
    val durationMs: Int,
    private val onStart: () -> Unit,
    private val onPause: () -> Unit,
    private val onSeekMs: (Int) -> Unit,
) {
    var isPlaying by mutableStateOf(false)
    var progress by mutableFloatStateOf(0f)

    val durationSeconds: Int
        get() = (durationMs / 1000).coerceAtLeast(1)

    val currentSecond: Int
        get() = (progress * durationSeconds).toInt().coerceIn(0, durationSeconds)

    val durationLabel: String
        get() = formatAudioTime(durationSeconds)

    val timeLabel: String
        get() = "${formatAudioTime(currentSecond)} / ${formatAudioTime(durationSeconds)}"

    fun toggle() {
        if (isPlaying) {
            pause()
        } else {
            if (progress >= 0.995f) {
                progress = 0f
                onSeekMs(0)
            }
            isPlaying = true
            onStart()
        }
    }

    fun pause() {
        isPlaying = false
        onPause()
    }

    fun seekToFraction(fraction: Float) {
        val clamped = fraction.coerceIn(0f, 1f)
        progress = clamped
        onSeekMs((clamped * durationMs).toInt().coerceIn(0, durationMs))
    }
}

private fun formatAudioTime(totalSeconds: Int): String {
    val mins = totalSeconds / 60
    val secs = totalSeconds % 60
    return "$mins:${secs.toString().padStart(2, '0')}"
}

/**
 * Shared Rector audio controller backed by real MediaPlayer playback from R.raw.rector_mensaje.
 * Hoist in MainActivity so playback continues seamlessly across PortalScreen and RectoradoScreen.
 */
@Composable
fun rememberRectorAudioPlayer(): RectorAudioState {
    val context = LocalContext.current

    val player = remember(context) {
        MediaPlayer.create(context.applicationContext, R.raw.rector_mensaje)
    }
    val durationMs = remember(player) {
        (player?.duration ?: 38_000).coerceAtLeast(1_000)
    }

    val state = remember(player, durationMs) {
        RectorAudioState(
            durationMs = durationMs,
            onStart = {
                runCatching {
                    player?.let { if (!it.isPlaying) it.start() }
                }
            },
            onPause = {
                runCatching {
                    player?.let { if (it.isPlaying) it.pause() }
                }
            },
            onSeekMs = { targetMs ->
                runCatching {
                    player?.seekTo(targetMs)
                }
            },
        )
    }

    DisposableEffect(player, state) {
        player?.setOnCompletionListener {
            state.isPlaying = false
            state.progress = 0f
            runCatching { it.seekTo(0) }
        }
        onDispose {
            runCatching {
                player?.let {
                    if (it.isPlaying) it.stop()
                    it.release()
                }
            }
        }
    }

    LaunchedEffect(state.isPlaying, player) {
        while (state.isPlaying && player != null) {
            val pos = runCatching { player.currentPosition }.getOrDefault(0)
            state.progress = (pos.toFloat() / durationMs.toFloat()).coerceIn(0f, 1f)
            delay(60L)
        }
    }

    return state
}

/**
 * Interactive acoustic waveform & flowing harmonic wave supporting tap/drag scrubbing.
 */
@Composable
fun UniWaveformVisualizer(
    isPlaying: Boolean,
    progress: Float,
    modifier: Modifier = Modifier,
    activeColor: Color = UniPalette.Dorado400,
    inactiveColor: Color = Color.White.copy(alpha = 0.30f),
    onSeek: ((Float) -> Unit)? = null,
) {
    val envelope = remember {
        listOf(
            0.18f, 0.28f, 0.44f, 0.34f, 0.62f, 0.82f, 0.54f, 0.72f, 0.94f, 0.68f,
            0.40f, 0.58f, 0.86f, 0.48f, 0.30f, 0.64f, 0.90f, 0.74f, 0.46f, 0.32f,
            0.55f, 0.78f, 0.96f, 0.66f, 0.42f, 0.50f, 0.84f, 0.60f, 0.36f, 0.70f,
            0.88f, 0.52f, 0.28f, 0.62f, 0.80f, 0.46f, 0.74f, 0.92f, 0.58f, 0.38f,
            0.66f, 0.82f, 0.48f, 0.32f, 0.56f, 0.76f, 0.44f, 0.64f, 0.40f, 0.26f,
        )
    }
    val currentOnSeek by rememberUpdatedState(onSeek)

    val transition = rememberInfiniteTransition(label = "waveAnim")
    val phase by transition.animateFloat(
        initialValue = 0f,
        targetValue = (2.0 * PI).toFloat(),
        animationSpec = infiniteRepeatable(
            animation = tween(1500, easing = LinearEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "wavePhase",
    )

    val scrubModifier = if (onSeek != null) {
        Modifier.pointerInput(Unit) {
            awaitEachGesture {
                val down = awaitFirstDown(requireUnconsumed = false)
                down.consume()
                val widthPx = size.width.toFloat().coerceAtLeast(1f)
                currentOnSeek?.invoke((down.position.x / widthPx).coerceIn(0f, 1f))

                while (true) {
                    val event = awaitPointerEvent()
                    val change = event.changes.firstOrNull { it.id == down.id } ?: break
                    if (!change.pressed) {
                        change.consume()
                        break
                    }
                    change.consume()
                    currentOnSeek?.invoke((change.position.x / widthPx).coerceIn(0f, 1f))
                }
            }
        }
    } else {
        Modifier
    }

    Canvas(modifier = modifier.then(scrubModifier)) {
        val count = envelope.size
        val slotW = size.width / count.toFloat()
        val strokeW = (slotW * 0.48f).coerceIn(1.3.dp.toPx(), 2.8.dp.toPx())
        val midY = size.height / 2f
        val maxHalfH = size.height * 0.44f

        val topWave = Path()
        val bottomWave = Path()

        envelope.forEachIndexed { idx, baseAmp ->
            val x = idx * slotW + slotW / 2f
            val ratio = idx.toFloat() / (count - 1).toFloat()
            val dynamicMod = if (isPlaying) {
                val harmonic = 0.58f +
                    0.26f * sin(idx * 0.55f - phase) +
                    0.16f * cos(idx * 0.95f + phase * 1.4f)
                (baseAmp * (0.55f + 0.75f * harmonic)).coerceIn(0.14f, 1.0f)
            } else {
                baseAmp
            }

            val halfH = (dynamicMod * maxHalfH).coerceAtLeast(1.5.dp.toPx())
            val played = ratio <= progress
            val color = if (played) activeColor else inactiveColor

            drawLine(
                color = color,
                start = Offset(x, midY - halfH),
                end = Offset(x, midY + halfH),
                strokeWidth = strokeW,
                cap = StrokeCap.Round,
            )

            if (idx == 0) {
                topWave.moveTo(x, midY - halfH * 0.65f)
                bottomWave.moveTo(x, midY + halfH * 0.65f)
            } else {
                topWave.lineTo(x, midY - halfH * 0.65f)
                bottomWave.lineTo(x, midY + halfH * 0.65f)
            }
        }

        // Subtle continuous harmonic sound-wave ribbon while playing
        if (isPlaying) {
            drawPath(
                path = topWave,
                color = activeColor.copy(alpha = 0.24f),
                style = Stroke(width = 1.dp.toPx(), cap = StrokeCap.Round),
            )
            drawPath(
                path = bottomWave,
                color = activeColor.copy(alpha = 0.18f),
                style = Stroke(width = 1.dp.toPx(), cap = StrokeCap.Round),
            )
        }

        // Playhead thumb when interactive or partially played
        if (onSeek != null && (isPlaying || progress > 0.005f)) {
            val headX = (progress.coerceIn(0f, 1f) * size.width)
            drawCircle(
                color = activeColor,
                radius = 4.dp.toPx(),
                center = Offset(headX, midY),
            )
        }
    }
}

/**
 * Circular attendance score gauge with animated sweep arc.
 */
@Composable
fun UniScoreGauge(
    percent: Int,
    accentColor: Color,
    trackColor: Color,
    modifier: Modifier = Modifier,
) {
    val sweep by animateFloatAsState(
        targetValue = (percent.coerceIn(0, 100) / 100f) * 260f,
        animationSpec = tween(durationMillis = 800, easing = FastOutSlowInEasing),
        label = "gaugeSweep",
    )

    Box(modifier = modifier, contentAlignment = Alignment.Center) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val stroke = 11.dp.toPx()
            drawArc(
                color = trackColor,
                startAngle = 140f,
                sweepAngle = 260f,
                useCenter = false,
                style = Stroke(width = stroke, cap = StrokeCap.Round),
            )
            drawArc(
                color = accentColor,
                startAngle = 140f,
                sweepAngle = sweep,
                useCenter = false,
                style = Stroke(width = stroke, cap = StrokeCap.Round),
            )
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                text = "$percent%",
                style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.ExtraBold),
                color = Color.White,
            )
            Text(
                text = "asistencia",
                style = MaterialTheme.typography.labelSmall,
                color = Color.White.copy(alpha = 0.78f),
            )
        }
    }
}
