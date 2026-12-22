package pe.edu.uni.entumano.core.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseInOutSine
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import pe.edu.uni.entumano.core.designsystem.UniPalette

/**
 * Interactive hanging Edison pendant bulb with subtle continuous pendulum motion.
 * Pulling the bulb/cord downward (or tapping it) toggles between light and dark mode
 * with spring-damped cord recoil and haptic feedback.
 */
@Composable
fun HangingBulbPullSwitch(
    isDark: Boolean,
    onToggleDark: () -> Unit,
    modifier: Modifier = Modifier,
    extraDropAfterStatusBar: Dp = 14.dp,
) {
    val density = LocalDensity.current
    val statusBarTopPx = WindowInsets.statusBars.getTop(density).toFloat()
    val baseCordPx = statusBarTopPx + with(density) { extraDropAfterStatusBar.toPx() }
    val triggerThresholdPx = with(density) { 18.dp.toPx() }
    val maxPullPx = with(density) { 42.dp.toPx() }
    val tapSlopPx = with(density) { 8.dp.toPx() }

    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val currentOnToggle by rememberUpdatedState(onToggleDark)
    val currentIsDark by rememberUpdatedState(isDark)

    val pullOffset = remember { Animatable(0f) }
    val swayImpulse = remember { Animatable(-8.5f) }

    // Initial gentle entrance swing right after login
    LaunchedEffect(Unit) {
        swayImpulse.animateTo(
            targetValue = 0f,
            animationSpec = spring(
                dampingRatio = 0.34f,
                stiffness = Spring.StiffnessVeryLow,
            ),
        )
    }

    val infiniteTransition = rememberInfiniteTransition(label = "bulbPendulum")
    val idleSwing by infiniteTransition.animateFloat(
        initialValue = -3.0f,
        targetValue = 3.0f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 2300, easing = EaseInOutSine),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "pendulumAngle",
    )
    val glowPulse by infiniteTransition.animateFloat(
        initialValue = 0.88f,
        targetValue = 1.08f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1900, easing = EaseInOutSine),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "glowPulse",
    )

    val bulbCoreColor by animateColorAsState(
        targetValue = if (isDark) Color(0xFF423430) else Color(0xFFFFFBF0),
        animationSpec = tween(320),
        label = "bulbCoreColor",
    )
    val bulbRimColor by animateColorAsState(
        targetValue = if (isDark) Color(0xFF281F1D) else Color(0xFFFFD873),
        animationSpec = tween(320),
        label = "bulbRimColor",
    )
    val cordColor by animateColorAsState(
        targetValue = if (isDark) UniPalette.Dorado400.copy(alpha = 0.68f) else UniPalette.Dorado200.copy(alpha = 0.92f),
        animationSpec = tween(320),
        label = "cordColor",
    )

    // Reduce idle swing proportionally while actively stretched downward
    val pullRatio = (pullOffset.value / maxPullPx).coerceIn(0f, 1f)
    val activeAngle = (idleSwing * (1f - pullRatio * 0.85f)) + swayImpulse.value

    Box(
        modifier = modifier
            .width(58.dp)
            .height(132.dp)
            .semantics {
                role = Role.Switch
                contentDescription = if (currentIsDark) {
                    "Encender luz y activar modo claro"
                } else {
                    "Tirar del foco para activar modo oscuro"
                }
            }
            .pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    down.consume()

                    var totalDy = 0f
                    var maxAbsMove = 0f
                    var toggledDuringDrag = false
                    var prevY = down.position.y

                    while (true) {
                        val event = awaitPointerEvent()
                        val change = event.changes.firstOrNull { it.id == down.id } ?: break
                        if (!change.pressed) {
                            change.consume()
                            break
                        }

                        val dy = change.position.y - prevY
                        val dx = kotlin.math.abs(change.position.x - down.position.x)
                        prevY = change.position.y
                        totalDy = (totalDy + dy).coerceAtLeast(0f)
                        maxAbsMove = kotlin.math.max(maxAbsMove, kotlin.math.max(totalDy, dx))

                        if (maxAbsMove > tapSlopPx * 0.5f) {
                            change.consume()
                            val rubberPull = (totalDy * 0.72f).coerceIn(0f, maxPullPx)
                            scope.launch {
                                pullOffset.snapTo(rubberPull)
                            }
                            if (!toggledDuringDrag && rubberPull >= triggerThresholdPx) {
                                toggledDuringDrag = true
                                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                currentOnToggle()
                            }
                        }
                    }

                    if (maxAbsMove <= tapSlopPx && !toggledDuringDrag) {
                        // Quick tactile pull pulse when tapped
                        scope.launch {
                            pullOffset.animateTo(
                                targetValue = triggerThresholdPx * 1.15f,
                                animationSpec = tween(durationMillis = 135),
                            )
                            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                            currentOnToggle()
                            launch {
                                swayImpulse.snapTo(6.5f)
                                swayImpulse.animateTo(
                                    targetValue = 0f,
                                    animationSpec = spring(
                                        dampingRatio = 0.36f,
                                        stiffness = Spring.StiffnessLow,
                                    ),
                                )
                            }
                            pullOffset.animateTo(
                                targetValue = 0f,
                                animationSpec = spring(
                                    dampingRatio = 0.44f,
                                    stiffness = Spring.StiffnessMediumLow,
                                ),
                            )
                        }
                    } else {
                        // Spring recoil + pendulum impulse after drag release
                        scope.launch {
                            launch {
                                swayImpulse.snapTo(if (toggledDuringDrag) 7.5f else 4.5f)
                                swayImpulse.animateTo(
                                    targetValue = 0f,
                                    animationSpec = spring(
                                        dampingRatio = 0.36f,
                                        stiffness = Spring.StiffnessLow,
                                    ),
                                )
                            }
                            pullOffset.animateTo(
                                targetValue = 0f,
                                animationSpec = spring(
                                    dampingRatio = 0.42f,
                                    stiffness = Spring.StiffnessMediumLow,
                                ),
                            )
                        }
                    }
                }
            },
    ) {
        Canvas(
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer {
                    transformOrigin = TransformOrigin(0.5f, 0f)
                    rotationZ = activeAngle
                },
        ) {
            val cx = size.width / 2f
            val cordBottomY = baseCordPx + pullOffset.value

            // Ceiling wire cord
            drawLine(
                color = cordColor,
                start = Offset(cx, -8.dp.toPx()),
                end = Offset(cx, cordBottomY),
                strokeWidth = 1.6.dp.toPx(),
                cap = StrokeCap.Round,
            )

            // Brushed brass socket collar & cap
            val capW = 7.dp.toPx()
            val capH = 3.2.dp.toPx()
            drawRoundRect(
                color = UniPalette.Dorado600,
                topLeft = Offset(cx - capW / 2f, cordBottomY - 1.dp.toPx()),
                size = Size(capW, capH),
                cornerRadius = CornerRadius(1.5.dp.toPx(), 1.5.dp.toPx()),
            )

            val socketW = 10.5.dp.toPx()
            val socketH = 6.2.dp.toPx()
            val socketTop = cordBottomY + capH - 1.5.dp.toPx()
            drawRoundRect(
                brush = Brush.horizontalGradient(
                    colors = listOf(UniPalette.Dorado700, UniPalette.Dorado200, UniPalette.Dorado600),
                    startX = cx - socketW / 2f,
                    endX = cx + socketW / 2f,
                ),
                topLeft = Offset(cx - socketW / 2f, socketTop),
                size = Size(socketW, socketH),
                cornerRadius = CornerRadius(2.dp.toPx(), 2.dp.toPx()),
            )

            // Edison bulb silhouette
            val bulbTop = socketTop + socketH - 0.8.dp.toPx()
            val bulbRadius = 10.dp.toPx()
            val bulbCenterY = bulbTop + 12.2.dp.toPx()
            val neckHalfW = 4.2.dp.toPx()

            // Ambient radial light halo when lit (Light Mode)
            if (!isDark) {
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            Color(0xFFFFE599).copy(alpha = 0.42f * glowPulse),
                            Color(0xFFFFC94D).copy(alpha = 0.14f * glowPulse),
                            Color.Transparent,
                        ),
                        center = Offset(cx, bulbCenterY),
                        radius = 30.dp.toPx() * glowPulse,
                    ),
                    radius = 30.dp.toPx() * glowPulse,
                    center = Offset(cx, bulbCenterY),
                )
            }

            val bulbPath = Path().apply {
                moveTo(cx - neckHalfW, bulbTop)
                cubicTo(
                    cx - neckHalfW, bulbTop + 4.5.dp.toPx(),
                    cx - bulbRadius, bulbCenterY - 6.dp.toPx(),
                    cx - bulbRadius, bulbCenterY,
                )
                cubicTo(
                    cx - bulbRadius, bulbCenterY + bulbRadius * 0.92f,
                    cx - bulbRadius * 0.45f, bulbCenterY + bulbRadius,
                    cx, bulbCenterY + bulbRadius,
                )
                cubicTo(
                    cx + bulbRadius * 0.45f, bulbCenterY + bulbRadius,
                    cx + bulbRadius, bulbCenterY + bulbRadius * 0.92f,
                    cx + bulbRadius, bulbCenterY,
                )
                cubicTo(
                    cx + bulbRadius, bulbCenterY - 6.dp.toPx(),
                    cx + neckHalfW, bulbTop + 4.5.dp.toPx(),
                    cx + neckHalfW, bulbTop,
                )
                close()
            }

            drawPath(
                path = bulbPath,
                brush = Brush.radialGradient(
                    colors = listOf(bulbCoreColor, bulbRimColor),
                    center = Offset(cx - 1.5.dp.toPx(), bulbCenterY - 1.5.dp.toPx()),
                    radius = bulbRadius * 1.25f,
                ),
            )

            drawPath(
                path = bulbPath,
                color = if (isDark) Color.White.copy(alpha = 0.34f) else Color(0xFFFFF4CC).copy(alpha = 0.85f),
                style = Stroke(width = 0.9.dp.toPx()),
            )

            // Interior horseshoe filament
            val filamentPath = Path().apply {
                moveTo(cx - 2.3.dp.toPx(), bulbTop + 2.dp.toPx())
                lineTo(cx - 3.dp.toPx(), bulbCenterY + 1.2.dp.toPx())
                cubicTo(
                    cx - 2.2.dp.toPx(), bulbCenterY - 3.8.dp.toPx(),
                    cx + 2.2.dp.toPx(), bulbCenterY - 3.8.dp.toPx(),
                    cx + 3.dp.toPx(), bulbCenterY + 1.2.dp.toPx(),
                )
                lineTo(cx + 2.3.dp.toPx(), bulbTop + 2.dp.toPx())
            }
            drawPath(
                path = filamentPath,
                color = if (isDark) UniPalette.Dorado400.copy(alpha = 0.55f) else Color(0xFFE69D18),
                style = Stroke(
                    width = 1.15.dp.toPx(),
                    cap = StrokeCap.Round,
                    join = StrokeJoin.Round,
                ),
            )

            // Specular highlight arc on upper-left glass
            drawArc(
                color = Color.White.copy(alpha = if (isDark) 0.28f else 0.78f),
                startAngle = 195f,
                sweepAngle = 55f,
                useCenter = false,
                topLeft = Offset(cx - bulbRadius * 0.74f, bulbCenterY - bulbRadius * 0.74f),
                size = Size(bulbRadius * 1.48f, bulbRadius * 1.48f),
                style = Stroke(width = 1.2.dp.toPx(), cap = StrokeCap.Round),
            )

            // Delicate lower pull-cord & brass finial bead
            val bulbBottomY = bulbCenterY + bulbRadius
            val finialY = bulbBottomY + 7.5.dp.toPx()
            drawLine(
                color = cordColor,
                start = Offset(cx, bulbBottomY),
                end = Offset(cx, finialY),
                strokeWidth = 1.2.dp.toPx(),
                cap = StrokeCap.Round,
            )
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(UniPalette.Dorado100, UniPalette.Dorado600),
                    center = Offset(cx - 0.8.dp.toPx(), finialY - 0.8.dp.toPx()),
                    radius = 3.2.dp.toPx(),
                ),
                radius = 2.8.dp.toPx(),
                center = Offset(cx, finialY),
            )
        }
    }
}
