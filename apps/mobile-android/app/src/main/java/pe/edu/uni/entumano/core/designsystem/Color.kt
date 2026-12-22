package pe.edu.uni.entumano.core.designsystem

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

/**
 * Refined UNI institutional palette pairing deep velvet guinda, warm metallic gold,
 * porcelain tonal surfaces, and high-contrast semantic tokens.
 */
object UniPalette {
    // Institutional Guinda spectrum
    val Guinda950 = Color(0xFF280503)
    val Guinda900 = Color(0xFF3A0805)
    val Guinda800 = Color(0xFF560E0A)
    val Guinda700 = Color(0xFF7A1610)
    val Guinda600 = Color(0xFF98231B)
    val Guinda500 = Color(0xFFB5362D)
    val Guinda150 = Color(0xFFF3DDD9)
    val Guinda100 = Color(0xFFF9ECE9)
    val Guinda50 = Color(0xFFFDF7F6)

    // Metallic UNI Gold / Bronze accent
    val Dorado700 = Color(0xFF8C640E)
    val Dorado600 = Color(0xFFB8871B)
    val Dorado400 = Color(0xFFD9AE43)
    val Dorado200 = Color(0xFFF1DDA2)
    val Dorado100 = Color(0xFFFBF3DC)

    // Warm Porcelain & Stone (Light tonal hierarchy)
    val PorcelainCanvas = Color(0xFFFAF7F4)
    val SurfaceLowest = Color(0xFFFFFFFF)
    val SurfaceLow = Color(0xFFF5F0EC)
    val SurfaceContainer = Color(0xFFEEE7E1)
    val SurfaceHigh = Color(0xFFE6DDD5)
    val InkPrimary = Color(0xFF1D1716)
    val InkSecondary = Color(0xFF5D524F)
    val InkMuted = Color(0xFF7D706C)
    val HairlineWarm = Color(0xFFE3D9D3)

    // Warm Obsidian (Dark tonal hierarchy)
    val ObsidianCanvas = Color(0xFF130E0D)
    val DarkSurfaceLowest = Color(0xFF1B1413)
    val DarkSurfaceLow = Color(0xFF221A18)
    val DarkSurfaceContainer = Color(0xFF2B211E)
    val DarkSurfaceHigh = Color(0xFF362A26)
    val DarkInkPrimary = Color(0xFFF6EFEA)
    val DarkInkSecondary = Color(0xFFCBBDB7)
    val DarkInkMuted = Color(0xFF9C8D87)
    val DarkHairline = Color(0xFF3D302C)

    // Semantic Status Colors
    val Emerald600 = Color(0xFF157A3E)
    val EmeraldText = Color(0xFF0A4E26)
    val EmeraldSoft = Color(0xFFE2F7EA)
    val EmeraldDarkSoft = Color(0xFF133522)

    val Amber600 = Color(0xFFC67B0C)
    val AmberText = Color(0xFF7C4400)
    val AmberSoft = Color(0xFFFFF3D4)
    val AmberDarkSoft = Color(0xFF3A280A)

    val Orange600 = Color(0xFFD25B14)
    val OrangeText = Color(0xFF843100)
    val OrangeSoft = Color(0xFFFFE9D6)
    val OrangeDarkSoft = Color(0xFF3E1E0B)

    val Crimson600 = Color(0xFFC9183E)
    val CrimsonText = Color(0xFF8D0A28)
    val CrimsonSoft = Color(0xFFFFE4EA)
    val CrimsonDarkSoft = Color(0xFF3F111C)

    val Cobalt600 = Color(0xFF2255C7)
    val CobaltText = Color(0xFF14388A)
    val CobaltSoft = Color(0xFFE5EEFF)
    val CobaltDarkSoft = Color(0xFF142447)

    val Teal600 = Color(0xFF0D7F94)
    val TealText = Color(0xFF075666)
    val TealSoft = Color(0xFFDDF5F9)
    val TealDarkSoft = Color(0xFF0C2E35)

    // Transport Route Colors
    val RouteNorte = Color(0xFF2456C9)
    val RoutePuentePiedra = Color(0xFF7A3DB8)
    val RouteEste = Color(0xFF0E8299)
    val RouteSur = Color(0xFFC25E00)
    val RouteHuaycan = Color(0xFF1D7D3E)
}

@Immutable
data class UniSemanticColors(
    val isDark: Boolean,
    val guindaDeep: Color,
    val guindaPrimary: Color,
    val guindaGlow: Color,
    val guindaTint: Color,
    val goldAccent: Color,
    val goldSoft: Color,
    val canvas: Color,
    val cardElevated: Color,
    val cardTonal: Color,
    val cardMuted: Color,
    val borderSubtle: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val textMuted: Color,
    val success: Color,
    val successText: Color,
    val successSoft: Color,
    val warning: Color,
    val warningText: Color,
    val warningSoft: Color,
    val orange: Color,
    val orangeText: Color,
    val orangeSoft: Color,
    val danger: Color,
    val dangerText: Color,
    val dangerSoft: Color,
    val info: Color,
    val infoText: Color,
    val infoSoft: Color,
    val teal: Color,
    val tealText: Color,
    val tealSoft: Color,
)

val LightUniColors = UniSemanticColors(
    isDark = false,
    guindaDeep = UniPalette.Guinda900,
    guindaPrimary = UniPalette.Guinda700,
    guindaGlow = UniPalette.Guinda600,
    guindaTint = UniPalette.Guinda100,
    goldAccent = UniPalette.Dorado600,
    goldSoft = UniPalette.Dorado100,
    canvas = UniPalette.PorcelainCanvas,
    cardElevated = UniPalette.SurfaceLowest,
    cardTonal = UniPalette.SurfaceLow,
    cardMuted = UniPalette.SurfaceContainer,
    borderSubtle = UniPalette.HairlineWarm,
    textPrimary = UniPalette.InkPrimary,
    textSecondary = UniPalette.InkSecondary,
    textMuted = UniPalette.InkMuted,
    success = UniPalette.Emerald600,
    successText = UniPalette.EmeraldText,
    successSoft = UniPalette.EmeraldSoft,
    warning = UniPalette.Amber600,
    warningText = UniPalette.AmberText,
    warningSoft = UniPalette.AmberSoft,
    orange = UniPalette.Orange600,
    orangeText = UniPalette.OrangeText,
    orangeSoft = UniPalette.OrangeSoft,
    danger = UniPalette.Crimson600,
    dangerText = UniPalette.CrimsonText,
    dangerSoft = UniPalette.CrimsonSoft,
    info = UniPalette.Cobalt600,
    infoText = UniPalette.CobaltText,
    infoSoft = UniPalette.CobaltSoft,
    teal = UniPalette.Teal600,
    tealText = UniPalette.TealText,
    tealSoft = UniPalette.TealSoft,
)

val DarkUniColors = UniSemanticColors(
    isDark = true,
    guindaDeep = UniPalette.Guinda950,
    guindaPrimary = UniPalette.Guinda600,
    guindaGlow = UniPalette.Guinda500,
    guindaTint = Color(0xFF3B1512),
    goldAccent = UniPalette.Dorado400,
    goldSoft = Color(0xFF34280D),
    canvas = UniPalette.ObsidianCanvas,
    cardElevated = UniPalette.DarkSurfaceLow,
    cardTonal = UniPalette.DarkSurfaceContainer,
    cardMuted = UniPalette.DarkSurfaceHigh,
    borderSubtle = UniPalette.DarkHairline,
    textPrimary = UniPalette.DarkInkPrimary,
    textSecondary = UniPalette.DarkInkSecondary,
    textMuted = UniPalette.DarkInkMuted,
    success = Color(0xFF4CD986),
    successText = Color(0xFFB5F5CE),
    successSoft = UniPalette.EmeraldDarkSoft,
    warning = Color(0xFFF5B749),
    warningText = Color(0xFFFFE1A6),
    warningSoft = UniPalette.AmberDarkSoft,
    orange = Color(0xFFFF8F4D),
    orangeText = Color(0xFFFFD3B8),
    orangeSoft = UniPalette.OrangeDarkSoft,
    danger = Color(0xFFFF5E7E),
    dangerText = Color(0xFFFFC7D2),
    dangerSoft = UniPalette.CrimsonDarkSoft,
    info = Color(0xFF79A6FF),
    infoText = Color(0xFFCDE0FF),
    infoSoft = UniPalette.CobaltDarkSoft,
    teal = Color(0xFF47CBE0),
    tealText = Color(0xFFB9F1FA),
    tealSoft = UniPalette.TealDarkSoft,
)

val LocalUniColors = staticCompositionLocalOf { LightUniColors }
