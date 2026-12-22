package pe.edu.uni.entumano.core.designsystem

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import androidx.compose.foundation.shape.RoundedCornerShape

private val LightColorScheme = lightColorScheme(
    primary = UniPalette.Guinda700,
    onPrimary = Color.White,
    primaryContainer = UniPalette.Guinda100,
    onPrimaryContainer = UniPalette.Guinda900,
    secondary = UniPalette.Dorado600,
    onSecondary = Color.White,
    secondaryContainer = UniPalette.Dorado100,
    onSecondaryContainer = UniPalette.Dorado700,
    tertiary = UniPalette.Teal600,
    onTertiary = Color.White,
    tertiaryContainer = UniPalette.TealSoft,
    onTertiaryContainer = UniPalette.TealText,
    background = UniPalette.PorcelainCanvas,
    onBackground = UniPalette.InkPrimary,
    surface = UniPalette.SurfaceLowest,
    onSurface = UniPalette.InkPrimary,
    surfaceVariant = UniPalette.SurfaceLow,
    onSurfaceVariant = UniPalette.InkSecondary,
    surfaceContainerLowest = UniPalette.SurfaceLowest,
    surfaceContainerLow = UniPalette.SurfaceLow,
    surfaceContainer = UniPalette.SurfaceContainer,
    surfaceContainerHigh = UniPalette.SurfaceHigh,
    outline = UniPalette.HairlineWarm,
    outlineVariant = UniPalette.HairlineWarm,
    error = UniPalette.Crimson600,
    onError = Color.White,
    errorContainer = UniPalette.CrimsonSoft,
    onErrorContainer = UniPalette.CrimsonText,
)

private val DarkColorScheme = darkColorScheme(
    primary = UniPalette.Guinda500,
    onPrimary = Color.White,
    primaryContainer = Color(0xFF471613),
    onPrimaryContainer = UniPalette.Guinda100,
    secondary = UniPalette.Dorado400,
    onSecondary = UniPalette.Guinda950,
    secondaryContainer = Color(0xFF3A2B0C),
    onSecondaryContainer = UniPalette.Dorado100,
    tertiary = Color(0xFF47CBE0),
    onTertiary = UniPalette.ObsidianCanvas,
    background = UniPalette.ObsidianCanvas,
    onBackground = UniPalette.DarkInkPrimary,
    surface = UniPalette.DarkSurfaceLowest,
    onSurface = UniPalette.DarkInkPrimary,
    surfaceVariant = UniPalette.DarkSurfaceContainer,
    onSurfaceVariant = UniPalette.DarkInkSecondary,
    surfaceContainerLowest = UniPalette.DarkSurfaceLowest,
    surfaceContainerLow = UniPalette.DarkSurfaceLow,
    surfaceContainer = UniPalette.DarkSurfaceContainer,
    surfaceContainerHigh = UniPalette.DarkSurfaceHigh,
    outline = UniPalette.DarkHairline,
    outlineVariant = UniPalette.DarkHairline,
    error = Color(0xFFFF5E7E),
    onError = UniPalette.ObsidianCanvas,
)

val UniShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(22.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

object UniTheme {
    val colors: UniSemanticColors
        @Composable
        @ReadOnlyComposable
        get() = LocalUniColors.current
}

@Composable
fun UniEnTuManoTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    val semanticColors = if (darkTheme) DarkUniColors else LightUniColors
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme

    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as? Activity)?.window ?: return@SideEffect
            WindowCompat.setDecorFitsSystemWindows(window, false)
            WindowCompat.getInsetsController(window, view).isAppearanceLightStatusBars = false
        }
    }

    CompositionLocalProvider(LocalUniColors provides semanticColors) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = UniTypography,
            shapes = UniShapes,
            content = content,
        )
    }
}
