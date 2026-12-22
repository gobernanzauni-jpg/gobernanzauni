package pe.edu.uni.entumano.core.designsystem

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/**
 * Rich architectural header surface combining a multi-stop velvet-guinda mesh gradient,
 * soft warm gold & garnet ambient light orbs, and a subtle engineering blueprint grid.
 */
@Composable
fun UniArchitecturalHero(
    modifier: Modifier = Modifier,
    deepTint: Color = UniPalette.Guinda950,
    midTint: Color = UniPalette.Guinda700,
    glowTint: Color = UniPalette.Guinda500,
    goldGlow: Color = UniPalette.Dorado400,
    showGrid: Boolean = true,
    content: @Composable BoxScope.() -> Unit,
) {
    Box(
        modifier = modifier
            .background(
                brush = Brush.linearGradient(
                    colors = listOf(deepTint, midTint, UniPalette.Guinda800),
                    start = Offset.Zero,
                    end = Offset(1100f, 900f),
                )
            )
            .drawBehind {
                // Warm crimson & gold radial atmosphere
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(glowTint.copy(alpha = 0.34f), Color.Transparent),
                        center = Offset(size.width * 0.88f, size.height * 0.14f),
                        radius = size.maxDimension * 0.62f,
                    ),
                    radius = size.maxDimension * 0.62f,
                    center = Offset(size.width * 0.88f, size.height * 0.14f),
                )
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(goldGlow.copy(alpha = 0.15f), Color.Transparent),
                        center = Offset(size.width * 0.10f, size.height * 0.88f),
                        radius = size.maxDimension * 0.48f,
                    ),
                    radius = size.maxDimension * 0.48f,
                    center = Offset(size.width * 0.10f, size.height * 0.88f),
                )

                if (showGrid) {
                    val step = 28.dp.toPx()
                    val lineColor = Color.White.copy(alpha = 0.045f)
                    val dotColor = Color.White.copy(alpha = 0.08f)

                    var x = step
                    while (x < size.width) {
                        drawLine(
                            color = lineColor,
                            start = Offset(x, 0f),
                            end = Offset(x, size.height),
                            strokeWidth = 1f,
                        )
                        x += step
                    }
                    var y = step
                    while (y < size.height) {
                        drawLine(
                            color = lineColor,
                            start = Offset(0f, y),
                            end = Offset(size.width, y),
                            strokeWidth = 1f,
                        )
                        y += step
                    }
                    // Subtle drafting intersection dots
                    var gx = step * 2f
                    while (gx < size.width) {
                        var gy = step * 2f
                        while (gy < size.height) {
                            drawCircle(color = dotColor, radius = 1.6f, center = Offset(gx, gy))
                            gy += step * 2f
                        }
                        gx += step * 2f
                    }
                }
            },
        content = content,
    )
}

/**
 * Subtle warm micro-dot paper texture for porcelain/obsidian content backgrounds.
 */
fun Modifier.uniCanvasTexture(isDark: Boolean): Modifier = this.drawBehind {
    val dotColor = if (isDark) {
        Color.White.copy(alpha = 0.022f)
    } else {
        UniPalette.Guinda900.copy(alpha = 0.024f)
    }
    val step = 24.dp.toPx()
    var y = step * 0.5f
    var row = 0
    while (y < size.height) {
        var x = if (row % 2 == 0) step * 0.5f else step
        while (x < size.width) {
            drawCircle(color = dotColor, radius = 1.3f, center = Offset(x, y))
            x += step
        }
        y += step
        row++
    }
}
