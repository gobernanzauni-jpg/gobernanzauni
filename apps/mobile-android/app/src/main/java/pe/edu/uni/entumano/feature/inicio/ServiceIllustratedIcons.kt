package pe.edu.uni.entumano.feature.inicio

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import pe.edu.uni.entumano.core.designsystem.UniPalette
import pe.edu.uni.entumano.core.designsystem.UniTheme

/**
 * Illustrated multi-color service icons matching the UNI proposal icon style.
 */
@Composable
fun ServiceIllustratedIcon(
    serviceId: String,
    modifier: Modifier = Modifier,
    cornerRadius: Dp = 13.dp,
    isFeatured: Boolean = false,
) {
    val c = UniTheme.colors
    val containerBrush = if (isFeatured) {
        Brush.linearGradient(listOf(UniPalette.Guinda800, UniPalette.Guinda700))
    } else {
        val soft = if (c.isDark) c.cardMuted else Color(0xFFF3ECE8)
        Brush.linearGradient(listOf(soft, soft))
    }
    val borderColor = if (isFeatured) {
        UniPalette.Dorado400.copy(alpha = 0.45f)
    } else {
        c.borderSubtle.copy(alpha = 0.7f)
    }

    Box(
        modifier = modifier
            .clip(RoundedCornerShape(cornerRadius))
            .background(containerBrush)
            .border(1.dp, borderColor, RoundedCornerShape(cornerRadius))
            .padding(if (isFeatured) 6.dp else 5.dp),
        contentAlignment = Alignment.Center,
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            when (serviceId) {
                "comedor" -> drawComedorIcon()
                "transporte" -> drawBusIcon()
                "matricula" -> drawMatriculaIcon()
                "notas" -> drawNotasIcon()
                "pagos" -> drawPagosIcon()
                "mis_deudas" -> drawMisDeudasIcon()
                "tramites" -> drawTramitesIcon()
                "carnet" -> drawCarnetIcon()
                "gaceta" -> drawGacetaIcon()
                "biblioteca" -> drawBibliotecaIcon()
                "salud" -> drawSaludIcon()
                "psicologia" -> drawPsicologiaIcon()
                "deportes" -> drawDeportesIcon()
                "aula_virtual" -> drawAulaVirtualIcon()
                "bolsa" -> drawBolsaIcon()
                "horario" -> drawHorarioIcon()
                else -> drawTramitesIcon()
            }
        }
    }
}

private fun DrawScope.drawComedorIcon() {
    val w = size.width
    val h = size.height
    val cx = w * 0.5f
    val cy = h * 0.52f
    val r = w * 0.27f

    drawCircle(
        brush = Brush.radialGradient(
            listOf(Color(0xFFFFFFFF), Color(0xFFD9D2D0)),
            center = Offset(cx - r * 0.2f, cy - r * 0.2f),
            radius = r * 1.3f,
        ),
        radius = r,
        center = Offset(cx, cy),
    )
    drawCircle(
        color = Color(0xFFBFB5B2),
        radius = r * 0.64f,
        center = Offset(cx, cy),
        style = Stroke(width = w * 0.03f),
    )

    val forkX = w * 0.14f
    drawLine(Color(0xFFF3EEEE), Offset(forkX, h * 0.22f), Offset(forkX, h * 0.80f), strokeWidth = w * 0.055f, cap = StrokeCap.Round)
    drawLine(Color(0xFFF3EEEE), Offset(forkX - w * 0.055f, h * 0.22f), Offset(forkX - w * 0.055f, h * 0.42f), strokeWidth = w * 0.035f, cap = StrokeCap.Round)
    drawLine(Color(0xFFF3EEEE), Offset(forkX + w * 0.055f, h * 0.22f), Offset(forkX + w * 0.055f, h * 0.42f), strokeWidth = w * 0.035f, cap = StrokeCap.Round)
    drawLine(Color(0xFFF3EEEE), Offset(forkX - w * 0.055f, h * 0.42f), Offset(forkX + w * 0.055f, h * 0.42f), strokeWidth = w * 0.04f, cap = StrokeCap.Round)

    val spoonX = w * 0.86f
    drawOval(Color(0xFFF3EEEE), topLeft = Offset(spoonX - w * 0.06f, h * 0.20f), size = Size(w * 0.12f, h * 0.24f))
    drawLine(Color(0xFFF3EEEE), Offset(spoonX, h * 0.42f), Offset(spoonX, h * 0.80f), strokeWidth = w * 0.055f, cap = StrokeCap.Round)
}

private fun DrawScope.drawBusIcon() {
    val w = size.width
    val h = size.height

    drawRoundRect(
        brush = Brush.verticalGradient(listOf(Color(0xFFFBBF24), Color(0xFFF59E0B))),
        topLeft = Offset(w * 0.08f, h * 0.24f),
        size = Size(w * 0.84f, h * 0.48f),
        cornerRadius = CornerRadius(w * 0.12f, w * 0.12f),
    )
    drawRoundRect(
        color = Color(0xFFFFE082),
        topLeft = Offset(w * 0.18f, h * 0.19f),
        size = Size(w * 0.64f, h * 0.08f),
        cornerRadius = CornerRadius(w * 0.04f, w * 0.04f),
    )
    val winColor = Color(0xFF7DD3FC)
    drawRoundRect(winColor, Offset(w * 0.14f, h * 0.31f), Size(w * 0.21f, h * 0.18f), CornerRadius(w * 0.04f))
    drawRoundRect(winColor, Offset(w * 0.39f, h * 0.31f), Size(w * 0.21f, h * 0.18f), CornerRadius(w * 0.04f))
    drawRoundRect(Color(0xFFBAE6FD), Offset(w * 0.64f, h * 0.31f), Size(w * 0.22f, h * 0.20f), CornerRadius(w * 0.05f))

    drawRect(Color(0xFFDC2626), topLeft = Offset(w * 0.08f, h * 0.56f), size = Size(w * 0.84f, h * 0.06f))
    drawCircle(Color(0xFFFEF08A), radius = w * 0.04f, center = Offset(w * 0.84f, h * 0.65f))

    drawCircle(Color(0xFF1F2937), radius = w * 0.105f, center = Offset(w * 0.27f, h * 0.74f))
    drawCircle(Color(0xFFE5E7EB), radius = w * 0.045f, center = Offset(w * 0.27f, h * 0.74f))
    drawCircle(Color(0xFF1F2937), radius = w * 0.105f, center = Offset(w * 0.73f, h * 0.74f))
    drawCircle(Color(0xFFE5E7EB), radius = w * 0.045f, center = Offset(w * 0.73f, h * 0.74f))
}

private fun DrawScope.drawMatriculaIcon() {
    val w = size.width
    val h = size.height
    drawRoundRect(Color.White, Offset(w * 0.16f, h * 0.12f), Size(w * 0.56f, h * 0.76f), CornerRadius(w * 0.08f))
    drawRoundRect(Color(0xFFD6CEC9), Offset(w * 0.16f, h * 0.12f), Size(w * 0.56f, h * 0.76f), CornerRadius(w * 0.08f), style = Stroke(w * 0.03f))
    drawLine(Color(0xFFCBD5E1), Offset(w * 0.26f, h * 0.30f), Offset(w * 0.60f, h * 0.30f), strokeWidth = h * 0.055f, cap = StrokeCap.Round)
    drawLine(Color(0xFFCBD5E1), Offset(w * 0.26f, h * 0.45f), Offset(w * 0.55f, h * 0.45f), strokeWidth = h * 0.055f, cap = StrokeCap.Round)
    drawLine(Color(0xFFCBD5E1), Offset(w * 0.26f, h * 0.60f), Offset(w * 0.48f, h * 0.60f), strokeWidth = h * 0.055f, cap = StrokeCap.Round)
    drawLine(Color(0xFFF97316), Offset(w * 0.52f, h * 0.66f), Offset(w * 0.84f, h * 0.28f), strokeWidth = w * 0.12f, cap = StrokeCap.Round)
    drawLine(Color(0xFFFDBA74), Offset(w * 0.50f, h * 0.68f), Offset(w * 0.56f, h * 0.62f), strokeWidth = w * 0.09f, cap = StrokeCap.Round)
    drawCircle(Color(0xFFFB7185), radius = w * 0.06f, center = Offset(w * 0.85f, h * 0.27f))
}

private fun DrawScope.drawNotasIcon() {
    val w = size.width
    val h = size.height
    drawRoundRect(Color.White, Offset(w * 0.10f, h * 0.14f), Size(w * 0.80f, h * 0.72f), CornerRadius(w * 0.10f))
    drawRoundRect(Color(0xFF38BDF8), Offset(w * 0.20f, h * 0.46f), Size(w * 0.12f, h * 0.30f), CornerRadius(w * 0.03f))
    drawRoundRect(Color(0xFFF472B6), Offset(w * 0.36f, h * 0.32f), Size(w * 0.12f, h * 0.44f), CornerRadius(w * 0.03f))
    drawRoundRect(Color(0xFF34D399), Offset(w * 0.52f, h * 0.24f), Size(w * 0.12f, h * 0.52f), CornerRadius(w * 0.03f))
    drawRoundRect(Color(0xFFFBBF24), Offset(w * 0.68f, h * 0.38f), Size(w * 0.12f, h * 0.38f), CornerRadius(w * 0.03f))
}

private fun DrawScope.drawPagosIcon() {
    val w = size.width
    val h = size.height
    drawRoundRect(
        brush = Brush.linearGradient(listOf(Color(0xFF1D4ED8), Color(0xFF38BDF8))),
        topLeft = Offset(w * 0.08f, h * 0.22f),
        size = Size(w * 0.84f, h * 0.56f),
        cornerRadius = CornerRadius(w * 0.11f),
    )
    drawRect(Color(0xFF0F172A).copy(alpha = 0.72f), Offset(w * 0.08f, h * 0.35f), Size(w * 0.84f, h * 0.11f))
    drawRoundRect(Color(0xFFFBBF24), Offset(w * 0.18f, h * 0.53f), Size(w * 0.18f, h * 0.13f), CornerRadius(w * 0.03f))
    drawLine(Color.White.copy(alpha = 0.7f), Offset(w * 0.46f, h * 0.61f), Offset(w * 0.80f, h * 0.61f), strokeWidth = h * 0.05f, cap = StrokeCap.Round)
}

private fun DrawScope.drawTramitesIcon() {
    val w = size.width
    val h = size.height
    drawRoundRect(Color(0xFFD97706), Offset(w * 0.10f, h * 0.20f), Size(w * 0.38f, h * 0.20f), CornerRadius(w * 0.07f))
    drawRoundRect(Color(0xFFF59E0B), Offset(w * 0.10f, h * 0.27f), Size(w * 0.80f, h * 0.54f), CornerRadius(w * 0.10f))
    drawRoundRect(
        brush = Brush.verticalGradient(listOf(Color(0xFFFDE047), Color(0xFFFBBF24))),
        topLeft = Offset(w * 0.10f, h * 0.36f),
        size = Size(w * 0.80f, h * 0.45f),
        cornerRadius = CornerRadius(w * 0.10f),
    )
}

private fun DrawScope.drawCarnetIcon() {
    val w = size.width
    val h = size.height
    drawRoundRect(Color(0xFFE0F2FE), Offset(w * 0.08f, h * 0.20f), Size(w * 0.84f, h * 0.60f), CornerRadius(w * 0.10f))
    drawRoundRect(Color(0xFF0284C7), Offset(w * 0.08f, h * 0.20f), Size(w * 0.84f, h * 0.16f), CornerRadius(w * 0.08f))
    drawRoundRect(Color(0xFFBAE6FD), Offset(w * 0.16f, h * 0.42f), Size(w * 0.24f, h * 0.28f), CornerRadius(w * 0.05f))
    drawCircle(Color(0xFF0369A1), radius = w * 0.06f, center = Offset(w * 0.28f, h * 0.52f))
    drawRoundRect(Color(0xFF0369A1), Offset(w * 0.20f, h * 0.60f), Size(w * 0.16f, h * 0.08f), CornerRadius(w * 0.04f))
    drawLine(Color(0xFF38BDF8), Offset(w * 0.48f, h * 0.48f), Offset(w * 0.82f, h * 0.48f), strokeWidth = h * 0.055f, cap = StrokeCap.Round)
    drawLine(Color(0xFF94A3B8), Offset(w * 0.48f, h * 0.60f), Offset(w * 0.76f, h * 0.60f), strokeWidth = h * 0.045f, cap = StrokeCap.Round)
}

private fun DrawScope.drawGacetaIcon() {
    val w = size.width
    val h = size.height
    drawRoundRect(Color.White, Offset(w * 0.12f, h * 0.16f), Size(w * 0.76f, h * 0.68f), CornerRadius(w * 0.09f))
    drawRoundRect(Color(0xFFCBD5E1), Offset(w * 0.12f, h * 0.16f), Size(w * 0.76f, h * 0.68f), CornerRadius(w * 0.09f), style = Stroke(w * 0.03f))
    drawRoundRect(Color(0xFF475569), Offset(w * 0.20f, h * 0.25f), Size(w * 0.60f, h * 0.14f), CornerRadius(w * 0.03f))
    drawRoundRect(Color(0xFF94A3B8), Offset(w * 0.20f, h * 0.45f), Size(w * 0.26f, h * 0.26f), CornerRadius(w * 0.03f))
    drawLine(Color(0xFF64748B), Offset(w * 0.52f, h * 0.49f), Offset(w * 0.78f, h * 0.49f), strokeWidth = h * 0.05f, cap = StrokeCap.Round)
    drawLine(Color(0xFF94A3B8), Offset(w * 0.52f, h * 0.60f), Offset(w * 0.78f, h * 0.60f), strokeWidth = h * 0.05f, cap = StrokeCap.Round)
    drawLine(Color(0xFFCBD5E1), Offset(w * 0.52f, h * 0.70f), Offset(w * 0.72f, h * 0.70f), strokeWidth = h * 0.05f, cap = StrokeCap.Round)
}

private fun DrawScope.drawBibliotecaIcon() {
    val w = size.width
    val h = size.height
    drawRoundRect(Color(0xFF22C55E), Offset(w * 0.14f, h * 0.16f), Size(w * 0.22f, h * 0.68f), CornerRadius(w * 0.05f))
    drawRoundRect(Color(0xFFEF4444), Offset(w * 0.39f, h * 0.22f), Size(w * 0.22f, h * 0.62f), CornerRadius(w * 0.05f))
    drawRoundRect(Color(0xFF3B82F6), Offset(w * 0.64f, h * 0.14f), Size(w * 0.22f, h * 0.70f), CornerRadius(w * 0.05f))
    drawLine(Color.White.copy(alpha = 0.85f), Offset(w * 0.18f, h * 0.30f), Offset(w * 0.32f, h * 0.30f), strokeWidth = h * 0.045f, cap = StrokeCap.Round)
    drawLine(Color.White.copy(alpha = 0.85f), Offset(w * 0.43f, h * 0.36f), Offset(w * 0.57f, h * 0.36f), strokeWidth = h * 0.045f, cap = StrokeCap.Round)
    drawLine(Color.White.copy(alpha = 0.85f), Offset(w * 0.68f, h * 0.28f), Offset(w * 0.82f, h * 0.28f), strokeWidth = h * 0.045f, cap = StrokeCap.Round)
}

private fun DrawScope.drawSaludIcon() {
    val w = size.width
    val h = size.height
    val tubePath = Path().apply {
        moveTo(w * 0.24f, h * 0.22f)
        lineTo(w * 0.24f, h * 0.42f)
        cubicTo(w * 0.24f, h * 0.68f, w * 0.62f, h * 0.68f, w * 0.62f, h * 0.42f)
        lineTo(w * 0.62f, h * 0.22f)
    }
    drawPath(tubePath, Color(0xFF2563EB), style = Stroke(width = w * 0.08f, cap = StrokeCap.Round, join = StrokeJoin.Round))
    val leadPath = Path().apply {
        moveTo(w * 0.43f, h * 0.61f)
        cubicTo(w * 0.43f, h * 0.85f, w * 0.78f, h * 0.86f, w * 0.78f, h * 0.62f)
    }
    drawPath(leadPath, Color(0xFF3B82F6), style = Stroke(width = w * 0.075f, cap = StrokeCap.Round))
    drawCircle(Color(0xFF475569), radius = w * 0.055f, center = Offset(w * 0.24f, h * 0.20f))
    drawCircle(Color(0xFF475569), radius = w * 0.055f, center = Offset(w * 0.62f, h * 0.20f))
    drawCircle(Color(0xFF64748B), radius = w * 0.115f, center = Offset(w * 0.78f, h * 0.54f))
    drawCircle(Color(0xFFE2E8F0), radius = w * 0.065f, center = Offset(w * 0.78f, h * 0.54f))
}

private fun DrawScope.drawPsicologiaIcon() {
    val w = size.width
    val h = size.height
    drawOval(
        brush = Brush.radialGradient(
            listOf(Color(0xFFFFFFFF), Color(0xFFC7D2FE), Color(0xFF94A3B8)),
            center = Offset(w * 0.36f, h * 0.32f),
            radius = w * 0.65f,
        ),
        topLeft = Offset(w * 0.12f, h * 0.18f),
        size = Size(w * 0.76f, h * 0.54f),
    )
    val tail = Path().apply {
        moveTo(w * 0.26f, h * 0.64f)
        lineTo(w * 0.20f, h * 0.82f)
        lineTo(w * 0.44f, h * 0.69f)
        close()
    }
    drawPath(tail, Color(0xFFA5B4FC))
    drawCircle(Color(0xFF6366F1), radius = w * 0.045f, center = Offset(w * 0.35f, h * 0.45f))
    drawCircle(Color(0xFF6366F1), radius = w * 0.045f, center = Offset(w * 0.50f, h * 0.45f))
    drawCircle(Color(0xFF6366F1), radius = w * 0.045f, center = Offset(w * 0.65f, h * 0.45f))
}

private fun DrawScope.drawDeportesIcon() {
    val w = size.width
    val h = size.height
    val cx = w * 0.5f
    val cy = h * 0.5f
    val r = w * 0.38f

    drawCircle(
        brush = Brush.radialGradient(
            listOf(Color.White, Color(0xFFE2E8F0), Color(0xFFCBD5E1)),
            center = Offset(cx - r * 0.25f, cy - r * 0.25f),
            radius = r * 1.4f,
        ),
        radius = r,
        center = Offset(cx, cy),
    )
    drawCircle(Color(0xFF94A3B8), radius = r, center = Offset(cx, cy), style = Stroke(w * 0.025f))
    val patch = Color(0xFF1E293B)
    drawCircle(patch, radius = r * 0.30f, center = Offset(cx, cy))
    drawCircle(patch, radius = r * 0.20f, center = Offset(cx, cy - r * 0.78f))
    drawCircle(patch, radius = r * 0.20f, center = Offset(cx - r * 0.72f, cy - r * 0.20f))
    drawCircle(patch, radius = r * 0.20f, center = Offset(cx + r * 0.72f, cy - r * 0.20f))
    drawCircle(patch, radius = r * 0.20f, center = Offset(cx - r * 0.48f, cy + r * 0.62f))
    drawCircle(patch, radius = r * 0.20f, center = Offset(cx + r * 0.48f, cy + r * 0.62f))
}

private fun DrawScope.drawMisDeudasIcon() {
    val w = size.width
    val h = size.height
    drawRoundRect(Color.White, Offset(w * 0.16f, h * 0.12f), Size(w * 0.68f, h * 0.76f), CornerRadius(w * 0.08f))
    drawRoundRect(Color(0xFFCBD5E1), Offset(w * 0.16f, h * 0.12f), Size(w * 0.68f, h * 0.76f), CornerRadius(w * 0.08f), style = Stroke(w * 0.03f))
    drawLine(Color(0xFF94A3B8), Offset(w * 0.28f, h * 0.30f), Offset(w * 0.72f, h * 0.30f), strokeWidth = h * 0.055f, cap = StrokeCap.Round)
    drawLine(Color(0xFFCBD5E1), Offset(w * 0.28f, h * 0.45f), Offset(w * 0.68f, h * 0.45f), strokeWidth = h * 0.05f, cap = StrokeCap.Round)
    drawLine(Color(0xFFCBD5E1), Offset(w * 0.28f, h * 0.58f), Offset(w * 0.54f, h * 0.58f), strokeWidth = h * 0.05f, cap = StrokeCap.Round)
    drawCircle(Color(0xFFDC2626), radius = w * 0.12f, center = Offset(w * 0.66f, h * 0.68f))
    drawCircle(Color.White, radius = w * 0.045f, center = Offset(w * 0.66f, h * 0.68f))
}

private fun DrawScope.drawAulaVirtualIcon() {
    val w = size.width
    val h = size.height
    val capTop = Path().apply {
        moveTo(w * 0.50f, h * 0.18f)
        lineTo(w * 0.90f, h * 0.40f)
        lineTo(w * 0.50f, h * 0.60f)
        lineTo(w * 0.10f, h * 0.40f)
        close()
    }
    drawPath(capTop, Color(0xFF334155))
    drawRoundRect(Color(0xFF475569), Offset(w * 0.28f, h * 0.48f), Size(w * 0.44f, h * 0.22f), CornerRadius(w * 0.06f))
    drawLine(Color(0xFFF59E0B), Offset(w * 0.80f, h * 0.44f), Offset(w * 0.80f, h * 0.72f), strokeWidth = w * 0.055f, cap = StrokeCap.Round)
    drawCircle(Color(0xFFFBBF24), radius = w * 0.06f, center = Offset(w * 0.80f, h * 0.74f))
}

private fun DrawScope.drawBolsaIcon() {
    val w = size.width
    val h = size.height
    drawRoundRect(
        Color(0xFF78350F),
        Offset(w * 0.34f, h * 0.16f),
        Size(w * 0.32f, h * 0.18f),
        CornerRadius(w * 0.06f),
        style = Stroke(w * 0.07f),
    )
    drawRoundRect(
        brush = Brush.verticalGradient(listOf(Color(0xFF92400E), Color(0xFF78350F))),
        topLeft = Offset(w * 0.10f, h * 0.29f),
        size = Size(w * 0.80f, h * 0.54f),
        cornerRadius = CornerRadius(w * 0.11f),
    )
    drawRect(Color(0xFFB45309), Offset(w * 0.10f, h * 0.48f), Size(w * 0.80f, h * 0.07f))
    drawRoundRect(Color(0xFFFBBF24), Offset(w * 0.43f, h * 0.46f), Size(w * 0.14f, h * 0.12f), CornerRadius(w * 0.03f))
}

private fun DrawScope.drawHorarioIcon() {
    val w = size.width
    val h = size.height
    drawRoundRect(Color.White, Offset(w * 0.12f, h * 0.18f), Size(w * 0.76f, h * 0.68f), CornerRadius(w * 0.10f))
    drawRoundRect(Color(0xFFCBD5E1), Offset(w * 0.12f, h * 0.18f), Size(w * 0.76f, h * 0.68f), CornerRadius(w * 0.10f), style = Stroke(w * 0.03f))
    drawRoundRect(Color(0xFF6366F1), Offset(w * 0.12f, h * 0.18f), Size(w * 0.76f, h * 0.19f), CornerRadius(w * 0.08f))
    val cell = w * 0.11f
    for (row in 0..1) {
        for (col in 0..2) {
            val cx = w * (0.24f + col * 0.20f)
            val cy = h * (0.47f + row * 0.16f)
            drawRoundRect(
                color = if (row == 0 && col == 1) Color(0xFF6366F1) else Color(0xFFCBD5E1),
                topLeft = Offset(cx, cy),
                size = Size(cell, cell),
                cornerRadius = CornerRadius(w * 0.02f),
            )
        }
    }
}
