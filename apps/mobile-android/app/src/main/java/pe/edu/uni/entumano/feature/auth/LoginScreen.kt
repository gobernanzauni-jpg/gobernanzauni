package pe.edu.uni.entumano.feature.auth

import androidx.compose.animation.AnimatedContent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Badge
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberCoroutineScope
import pe.edu.uni.entumano.R
import pe.edu.uni.entumano.core.designsystem.UniArchitecturalHero
import pe.edu.uni.entumano.core.designsystem.UniPalette
import pe.edu.uni.entumano.core.designsystem.UniTheme
import pe.edu.uni.entumano.core.ui.UniPrimaryButton
import pe.edu.uni.entumano.data.mock.UniMockRepository
import pe.edu.uni.entumano.data.remote.AuthSession
import pe.edu.uni.entumano.data.remote.UniApiClient

private enum class LoginStage { FORM, VALIDATING, VERIFIED }

@Composable
fun LoginScreen(
    onAuthenticated: (AuthSession) -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = UniTheme.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val appVersion = remember(context) {
        runCatching {
            @Suppress("DEPRECATION")
            context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: "0.3.1"
        }.getOrDefault("0.3.1")
    }

    var uniCode by remember { mutableStateOf("20261280A") }
    var password by remember { mutableStateOf("12345678") }
    var showPassword by remember { mutableStateOf(false) }
    var stage by remember { mutableStateOf(LoginStage.FORM) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var verifiedSession by remember { mutableStateOf<AuthSession?>(null) }

    LaunchedEffect(stage, verifiedSession) {
        if (stage == LoginStage.VERIFIED && verifiedSession != null) {
            delay(450)
            onAuthenticated(verifiedSession!!)
        }
    }

    fun submitLogin() {
        errorMsg = null
        if (uniCode.isBlank() || password.isBlank()) {
            errorMsg = "Ingresa tu código UNI y contraseña."
            return
        }
        stage = LoginStage.VALIDATING
        scope.launch {
            val result = UniApiClient.login(uniCode, password)
            if (result.ok && result.data != null) {
                verifiedSession = result.data
                stage = LoginStage.VERIFIED
            } else {
                errorMsg = result.errorMessage ?: "Credenciales inválidas."
                stage = LoginStage.FORM
            }
        }
    }

    BoxWithConstraints(
        modifier = modifier
            .fillMaxSize()
            .background(c.cardElevated),
    ) {
        val minContentHeight = maxHeight

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = minContentHeight)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.SpaceBetween,
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                LoginArchitecturalHero()

                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .offset(y = (-22).dp),
                    shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
                    color = c.cardElevated,
                    shadowElevation = 0.dp,
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 24.dp, vertical = 26.dp),
                    ) {
                        AnimatedContent(targetState = stage, label = "loginStage") { currentStage ->
                            when (currentStage) {
                                LoginStage.FORM -> {
                                    Column {
                                        Text(
                                            text = "Acceso estudiantil",
                                            style = MaterialTheme.typography.headlineMedium,
                                            color = c.textPrimary,
                                        )
                                        Spacer(Modifier.height(4.dp))
                                        Text(
                                            text = "Ingresa con tu código UNI y contraseña para acceder a la plataforma.",
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = c.textSecondary,
                                        )

                                        Spacer(Modifier.height(22.dp))

                                        OutlinedTextField(
                                            value = uniCode,
                                            onValueChange = { input ->
                                                uniCode = input.uppercase().take(12)
                                            },
                                            label = { Text("Código UNI") },
                                            placeholder = { Text("Ej. 20221345F") },
                                            leadingIcon = {
                                                Icon(Icons.Rounded.Badge, contentDescription = null)
                                            },
                                            singleLine = true,
                                            keyboardOptions = KeyboardOptions(
                                                keyboardType = KeyboardType.Ascii,
                                                capitalization = KeyboardCapitalization.Characters,
                                            ),
                                            shape = RoundedCornerShape(14.dp),
                                            modifier = Modifier.fillMaxWidth(),
                                            colors = OutlinedTextFieldDefaults.colors(
                                                focusedBorderColor = c.guindaPrimary,
                                                focusedLabelColor = c.guindaPrimary,
                                                unfocusedBorderColor = c.borderSubtle,
                                            ),
                                        )

                                        Spacer(Modifier.height(14.dp))

                                        OutlinedTextField(
                                            value = password,
                                            onValueChange = { password = it },
                                            label = { Text("Contraseña") },
                                            leadingIcon = {
                                                Icon(Icons.Rounded.Lock, contentDescription = null)
                                            },
                                            trailingIcon = {
                                                IconButton(onClick = { showPassword = !showPassword }) {
                                                    Icon(
                                                        imageVector = if (showPassword) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                                                        contentDescription = "Ver contraseña",
                                                    )
                                                }
                                            },
                                            singleLine = true,
                                            visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                                            shape = RoundedCornerShape(14.dp),
                                            modifier = Modifier.fillMaxWidth(),
                                            colors = OutlinedTextFieldDefaults.colors(
                                                focusedBorderColor = c.guindaPrimary,
                                                focusedLabelColor = c.guindaPrimary,
                                                unfocusedBorderColor = c.borderSubtle,
                                            ),
                                        )

                                        if (errorMsg != null) {
                                            Spacer(Modifier.height(12.dp))
                                            Text(
                                                text = errorMsg!!,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = c.danger,
                                            )
                                        }

                                        Spacer(Modifier.height(20.dp))

                                        UniPrimaryButton(
                                            text = "Iniciar sesión",
                                            onClick = { submitLogin() },
                                            modifier = Modifier.fillMaxWidth(),
                                            icon = Icons.Rounded.VerifiedUser,
                                        )
                                    }
                                }

                                LoginStage.VALIDATING, LoginStage.VERIFIED -> {
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(vertical = 40.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                    ) {
                                        if (currentStage == LoginStage.VALIDATING) {
                                            CircularProgressIndicator(
                                                color = c.guindaPrimary,
                                                trackColor = c.guindaTint,
                                                strokeWidth = 4.dp,
                                                modifier = Modifier.size(52.dp),
                                            )
                                            Spacer(Modifier.height(20.dp))
                                            Text(
                                                text = "Validando tu acceso",
                                                style = MaterialTheme.typography.titleLarge,
                                                color = c.textPrimary,
                                            )
                                            Spacer(Modifier.height(6.dp))
                                            Text(
                                                text = "Verificando código UNI ${uniCode.ifBlank { UniMockRepository.student.code }}...",
                                                style = MaterialTheme.typography.bodyMedium,
                                                color = c.textSecondary,
                                            )
                                        } else {
                                            Icon(
                                                imageVector = Icons.Rounded.CheckCircle,
                                                contentDescription = null,
                                                tint = c.success,
                                                modifier = Modifier.size(58.dp),
                                            )
                                            Spacer(Modifier.height(16.dp))
                                            Text(
                                                text = "Acceso verificado",
                                                style = MaterialTheme.typography.titleLarge,
                                                color = c.successText,
                                            )
                                            Spacer(Modifier.height(4.dp))
                                            Text(
                                                text = "Bienvenido, ${verifiedSession?.student?.nombre ?: UniMockRepository.student.firstName} · ${verifiedSession?.student?.facultadAbreviatura ?: UniMockRepository.student.faculty}",
                                                style = MaterialTheme.typography.bodyMedium,
                                                color = c.textSecondary,
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            Text(
                text = "Versión ${appVersion.substringBefore("-")} · Universidad Nacional de Ingeniería",
                style = MaterialTheme.typography.labelSmall,
                color = c.textMuted,
                textAlign = TextAlign.Center,
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(horizontal = 24.dp, vertical = 14.dp),
            )
        }
    }
}

@Composable
private fun LoginArchitecturalHero() {
    UniArchitecturalHero(
        modifier = Modifier
            .fillMaxWidth()
            .height(344.dp),
        showGrid = false,
    ) {
        // Cropped Pabellon Central facade positioned prominently in the hero frame
        Image(
            painter = painterResource(R.drawable.pabellon_central_uni),
            contentDescription = "Pabellón Central UNI",
            contentScale = ContentScale.Crop,
            alignment = Alignment.Center,
            alpha = 0.88f,
            modifier = Modifier
                .fillMaxSize()
                .padding(top = 54.dp, bottom = 12.dp),
        )

        // Editorial guinda scrims: clear building silhouette in upper-center/right, high contrast behind typography
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    brush = Brush.verticalGradient(
                        0.0f to UniPalette.Guinda950.copy(alpha = 0.88f),
                        0.28f to UniPalette.Guinda900.copy(alpha = 0.28f),
                        0.58f to UniPalette.Guinda950.copy(alpha = 0.68f),
                        1.0f to UniPalette.Guinda950.copy(alpha = 0.96f),
                    ),
                ),
        )
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    brush = Brush.horizontalGradient(
                        0.0f to UniPalette.Guinda950.copy(alpha = 0.52f),
                        0.55f to Color.Transparent,
                        1.0f to UniPalette.Guinda950.copy(alpha = 0.24f),
                    ),
                ),
        )

        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .padding(start = 22.dp, end = 22.dp, top = 16.dp, bottom = 38.dp),
            verticalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f),
                ) {
                    Surface(
                        modifier = Modifier.size(46.dp),
                        shape = RoundedCornerShape(14.dp),
                        color = Color.White,
                        border = BorderStroke(1.5.dp, UniPalette.Dorado400),
                        shadowElevation = 6.dp,
                    ) {
                        Box(
                            modifier = Modifier.padding(4.dp),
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
                        text = "UNIVERSIDAD NACIONAL\nDE INGENIERÍA",
                        style = MaterialTheme.typography.labelMedium.copy(
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 0.8.sp,
                            lineHeight = 14.sp,
                        ),
                        color = UniPalette.Dorado100,
                    )
                }

                // Non-invasive commemorative 150 Anos UNI mark in a crisp frosted pill
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = Color.White.copy(alpha = 0.93f),
                    border = BorderStroke(1.dp, UniPalette.Dorado400.copy(alpha = 0.65f)),
                    shadowElevation = 4.dp,
                ) {
                    Image(
                        painter = painterResource(R.drawable.logo_uni_150),
                        contentDescription = "150 Años UNI",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier
                            .padding(horizontal = 9.dp, vertical = 5.dp)
                            .height(24.dp),
                    )
                }
            }

            Column(modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = "UNI en la palma de tu mano",
                    style = MaterialTheme.typography.headlineLarge.copy(
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 27.sp,
                        lineHeight = 32.sp,
                    ),
                    color = Color.White,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "Todos tus servicios estudiantiles integrados en un solo lugar.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = Color.White.copy(alpha = 0.90f),
                )
            }
        }
    }
}
