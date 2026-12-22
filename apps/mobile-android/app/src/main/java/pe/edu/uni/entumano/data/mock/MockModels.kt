package pe.edu.uni.entumano.data.mock

import androidx.compose.ui.graphics.Color
import pe.edu.uni.entumano.core.designsystem.UniPalette

enum class StudentProfileMode(val label: String) {
    ESTUDIANTE("Estudiante regular"),
    RESIDENTE("Residente"),
    SIN_MATRICULA("Sin matrícula vigente"),
}

enum class ComedorMeal(val label: String, val scheduleHint: String) {
    DESAYUNO("Desayuno", "06:30 · orden de llegada"),
    ALMUERZO("Almuerzo", "Reserva 07:00 · atención 12:00–14:30"),
    CENA("Cena", "Reserva 14:00 · atención 17:00–18:00"),
}

enum class AvisoCategoria(val label: String) {
    TODOS("Todos"),
    TALLER("Talleres"),
    CONFERENCIA("Conferencias"),
    CHARLA("Charlas"),
}

data class MockStudent(
    val initials: String,
    val fullName: String,
    val firstName: String,
    val email: String,
    val code: String,
    val faculty: String,
    val cycle: String,
    val term: String,
)

data class PortalServiceTile(
    val id: String,
    val title: String,
    val subtitle: String,
    val phase: Int,
    val hasAlertDot: Boolean = false,
)

data class ActivityRecord(
    val id: String,
    val group: String,
    val title: String,
    val subtitle: String,
    val statusText: String,
    val tone: ActivityTone,
)

enum class ActivityTone { SUCCESS, WARNING, NEUTRAL }

data class CampusAviso(
    val id: String,
    val category: AvisoCategoria,
    val title: String,
    val description: String,
    val date: String,
    val time: String,
    val place: String,
    val organizer: String,
    val capacity: String,
    val isNew: Boolean,
)

data class DishItem(
    val kind: String,
    val name: String,
    val portion: String,
    val kcal: Int,
    val allergens: String,
)

data class MealNutrition(
    val meal: ComedorMeal,
    val proteinG: Int,
    val carbsG: Int,
    val fatG: Int,
    val dishes: List<DishItem>,
) {
    val totalKcal: Int get() = dishes.sumOf { it.kcal }
}

data class WeeklyMenuDay(
    val id: String,
    val shortDay: String,
    val longDay: String,
    val note: String?,
    val desayunoKcal: Int?,
    val almuerzoKcal: Int?,
    val cenaKcal: Int?,
    val highlightDish: String?,
)

data class ComedorSlot(
    val number: Int,
    val timeRange: String,
    val availableA1: Int,
    val availableA2: Int,
)

data class AbsenceDetail(
    val dateTitle: String,
    val detail: String,
)

data class AbsenceRule(
    val badge: String,
    val isFault: Boolean?,
    val title: String,
    val description: String,
)

data class TransportStop(
    val name: String,
    val ingresoTime: String,
    val salidaTime: String,
    val xFraction: Float,
    val yFraction: Float,
)

data class TransportRoute(
    val id: String,
    val name: String,
    val shortName: String,
    val zone: String,
    val color: Color,
    val departurePoint: String,
    val unitCode: String,
    val plate: String,
    val etaMinutes: Int,
    val occupancy: Int,
    val capacity: Int,
    val stops: List<TransportStop>,
)

data class NightTripRecord(
    val date: String,
    val routeName: String,
    val stopName: String,
    val status: String,
)

object UniMockRepository {
    val student = MockStudent(
        initials = "LQ",
        fullName = "Luis Quispe H.",
        firstName = "Luis",
        email = "luis.quispe.h@uni.pe",
        code = "20221345F",
        faculty = "FIIS",
        cycle = "7.º ciclo",
        term = "2026-II",
    )

    val services = listOf(
        PortalServiceTile("comedor", "Comedor", "Turnos y menú", phase = 1, hasAlertDot = true),
        PortalServiceTile("transporte", "La Burra", "Buses en vivo", phase = 1),
        PortalServiceTile("matricula", "Matrícula", "Fase 3", phase = 3),
        PortalServiceTile("notas", "Notas", "Fase 3", phase = 3),
        PortalServiceTile("pagos", "Pagos", "Fase 2", phase = 2),
        PortalServiceTile("mis_deudas", "Mis deudas", "Fase 2", phase = 2),
        PortalServiceTile("tramites", "Trámites", "Fase 2", phase = 2),
        PortalServiceTile("gaceta", "Gaceta", "Fase 2", phase = 2),
        PortalServiceTile("biblioteca", "Biblioteca", "Fase 3", phase = 3),
        PortalServiceTile("salud", "Salud", "Fase 3", phase = 3),
        PortalServiceTile("psicologia", "Psicología", "Fase 3", phase = 3),
        PortalServiceTile("deportes", "Deportes", "Fase 3", phase = 3),
        PortalServiceTile("carnet", "Carné", "Fase 2", phase = 2),
        PortalServiceTile("aula_virtual", "Aula virtual", "Fase 3", phase = 3),
        PortalServiceTile("bolsa", "Bolsa", "Fase 3", phase = 3),
        PortalServiceTile("horario", "Horario", "Fase 3", phase = 3),
    )

    val activities = listOf(
        ActivityRecord("1", "HOY", "Almuerzo · reserva R-00026196", "Área 1 · 13:00 – 13:15", "Confirmada", ActivityTone.SUCCESS),
        ActivityRecord("2", "PENDIENTE", "Seguro médico 2027-I", "Vence 15 ene 2027 · S/ 85.00", "Por pagar", ActivityTone.WARNING),
        ActivityRecord("3", "ESTA SEMANA", "Almuerzo · reserva R-00025190", "Jue 10 dic · Área 1", "Atendida", ActivityTone.NEUTRAL),
        ActivityRecord("4", "ESTA SEMANA", "Carné universitario 2026-II", "Mar 8 dic · S/ 15.00 · OP-00418827", "Pagado", ActivityTone.SUCCESS),
    )

    val rectoradoParagraphs = listOf(
        "Estimada comunidad estudiantil de la Universidad Nacional de Ingeniería:",
        "Hoy damos un paso decisivo hacia el futuro con UNI en la palma de tu mano, la plataforma diseñada para reunir en un solo lugar todo el ecosistema de servicios que acompaña tu vida universitaria.",
        "Desde el comedor y el transporte La Burra hasta tus trámites, matrícula, notas, pagos, biblioteca, salud y bienestar estudiantil, todo estará integrado de forma ágil, transparente y directa en tu teléfono.",
        "Nuestro compromiso es construir una universidad moderna, cercana y eficiente, pensada para facilitar tu día a día y potenciar tu desarrollo académico.",
    )

    val avisos = listOf(
        CampusAviso(
            id = "a1",
            category = AvisoCategoria.TALLER,
            title = "Taller de Python para análisis de datos",
            description = "Aprende a limpiar y graficar datos con pandas. Trae tu laptop con Python instalado.",
            date = "Mié 16 dic",
            time = "15:00 – 18:00",
            place = "Laboratorio de cómputo, pabellón J",
            organizer = "Facultad de Ing. Industrial y de Sistemas",
            capacity = "30 cupos",
            isNew = true,
        ),
        CampusAviso(
            id = "a2",
            category = AvisoCategoria.CONFERENCIA,
            title = "Energías renovables en el Perú: retos al 2030",
            description = "Conferencia abierta sobre generación solar y eólica, con ronda de preguntas al final.",
            date = "Jue 17 dic",
            time = "10:00 – 12:00",
            place = "Auditorio central UNI",
            organizer = "Facultad de Ing. Eléctrica y Electrónica",
            capacity = "Ingreso libre",
            isNew = true,
        ),
        CampusAviso(
            id = "a3",
            category = AvisoCategoria.CHARLA,
            title = "Cómo manejar el estrés en semana de exámenes",
            description = "Charla corta con técnicas prácticas de organización, foco y descanso.",
            date = "Vie 18 dic",
            time = "13:00 – 14:00",
            place = "Sala de usos múltiples, Bienestar Universitario",
            organizer = "Oficina de Bienestar Universitario",
            capacity = "Ingreso libre",
            isNew = false,
        ),
        CampusAviso(
            id = "a4",
            category = AvisoCategoria.TALLER,
            title = "Taller de CV y entrevistas para prácticas",
            description = "Revisa tu CV con especialistas y practica una entrevista técnica simulada.",
            date = "Lun 21 dic",
            time = "16:00 – 18:00",
            place = "Aula 205, pabellón central",
            organizer = "Oficina de Prácticas y Empleabilidad",
            capacity = "25 cupos",
            isNew = false,
        ),
        CampusAviso(
            id = "a5",
            category = AvisoCategoria.CONFERENCIA,
            title = "Inteligencia artificial aplicada a la ingeniería",
            description = "Casos de uso de IA en minería, construcción y manufactura nacional.",
            date = "Mar 22 dic",
            time = "11:00 – 13:00",
            place = "Auditorio de la Facultad de Ciencias",
            organizer = "Instituto de Investigación UNI",
            capacity = "Ingreso libre",
            isNew = false,
        ),
    )

    val mealNutrition: Map<ComedorMeal, MealNutrition> = mapOf(
        ComedorMeal.DESAYUNO to MealNutrition(
            meal = ComedorMeal.DESAYUNO,
            proteinG = 15,
            carbsG = 105,
            fatG = 10,
            dishes = listOf(
                DishItem("Bebida", "Quinua con manzana", "1 vaso · 250 ml", 180, ""),
                DishItem("Pan", "Pan con tortilla de verduras", "1 unidad", 290, "Gluten, huevo"),
                DishItem("Fruta", "Plátano", "1 unidad", 105, ""),
            ),
        ),
        ComedorMeal.ALMUERZO to MealNutrition(
            meal = ComedorMeal.ALMUERZO,
            proteinG = 45,
            carbsG = 160,
            fatG = 34,
            dishes = listOf(
                DishItem("Entrada", "Sopa de quinua", "1 plato · 300 ml", 210, "Apio"),
                DishItem("Segundo", "Ají de gallina con arroz", "1 plato", 620, "Lácteos, gluten, frutos secos"),
                DishItem("Refresco", "Chicha morada", "1 vaso · 250 ml", 120, ""),
                DishItem("Postre", "Mazamorra morada", "1 taza", 170, ""),
            ),
        ),
        ComedorMeal.CENA to MealNutrition(
            meal = ComedorMeal.CENA,
            proteinG = 35,
            carbsG = 100,
            fatG = 22,
            dishes = listOf(
                DishItem("Entrada", "Crema de zapallo", "1 plato · 250 ml", 160, "Lácteos"),
                DishItem("Segundo", "Estofado de pollo con arroz", "1 plato", 540, ""),
                DishItem("Bebida", "Infusión de manzanilla", "1 taza · con azúcar", 35, ""),
            ),
        ),
    )

    val weeklyMenu = listOf(
        WeeklyMenuDay("d1", "Lun 7", "Lunes 7 de diciembre", null, 515, 1120, 665, "Arroz con pollo"),
        WeeklyMenuDay("d2", "Mar 8", "Martes 8 de diciembre", "Feriado · comedor cerrado", null, null, null, null),
        WeeklyMenuDay("d3", "Mié 9", "Miércoles 9 de diciembre", null, 510, 1090, 635, "Lentejas con huevo"),
        WeeklyMenuDay("d4", "Jue 10", "Jueves 10 de diciembre", null, 575, 1070, 815, "Tallarines rojos"),
        WeeklyMenuDay("d5", "Vie 11", "Viernes 11 de diciembre · hoy", null, 575, 1120, 735, "Ají de gallina"),
        WeeklyMenuDay("d6", "Sáb 12", "Sábado 12 de diciembre", "Sábado: solo almuerzo en turno único", null, 1090, null, "Seco de res"),
    )

    val lunchSlots = listOf(
        ComedorSlot(1, "12:00 – 12:15", 0, 0),
        ComedorSlot(2, "12:15 – 12:30", 0, 0),
        ComedorSlot(3, "12:30 – 12:45", 0, 4),
        ComedorSlot(4, "12:45 – 13:00", 0, 12),
        ComedorSlot(5, "13:00 – 13:15", 7, 29),
        ComedorSlot(6, "13:15 – 13:30", 24, 41),
        ComedorSlot(7, "13:30 – 13:45", 33, 52),
        ComedorSlot(8, "13:45 – 14:00", 38, 60),
        ComedorSlot(9, "14:00 – 14:15", 42, 64),
        ComedorSlot(10, "14:15 – 14:30", 45, 69),
    )

    val absences = listOf(
        AbsenceDetail("Almuerzo · vie 20 de noviembre", "Reservaste en Área 1 (13:00) y no registraste ingreso antes de las 14:30."),
        AbsenceDetail("Cena · jue 12 de noviembre", "Reservaste en Área 1 (17:15) y no registraste ingreso antes de las 18:00."),
        AbsenceDetail("Almuerzo · mar 3 de noviembre", "Reservaste en Área 2 (12:30) y no registraste ingreso antes de las 14:30."),
        AbsenceDetail("Almuerzo · lun 26 de octubre", "Reservaste en Área 1 (13:15) y no registraste ingreso antes de las 14:30."),
        AbsenceDetail("Cena · mié 14 de octubre", "Reservaste en Área 1 (17:00) y no registraste ingreso antes de las 18:00."),
    )

    val absenceRules = listOf(
        AbsenceRule("Es falta", true, "Reservas y no vas", "Si no asistes ni cancelas dentro de la ventana permitida, suma una inasistencia (registro informativo)."),
        AbsenceRule("Regla estricta", null, "Solo en el turno elegido", "Solo puedes ingresar en tu área y turno vigente. Si cambiaste de turno, tu QR anterior queda inválido."),
        AbsenceRule("No es falta", false, "Cancelas a tiempo", "Tu cupo pasa a la bolsa de Turno Libre y no suma falta, pero ya no podrás volver a reservar esa comida hoy."),
        AbsenceRule("No se cuenta", null, "Desayuno, Residente o Turno Libre", "El desayuno es por orden de llegada, los residentes recogen en Punto Residencia y el Turno Libre no suma falta."),
    )

    val transportRoutes = listOf(
        TransportRoute(
            id = "este",
            name = "Ruta Este",
            shortName = "Este",
            zone = "San Juan de Lurigancho",
            color = UniPalette.RouteEste,
            departurePoint = "Coliseo UNI",
            unitCode = "U03",
            plate = "EAL-100",
            etaMinutes = 4,
            occupancy = 52,
            capacity = 85,
            stops = listOf(
                TransportStop("Mariscal Cáceres", "05:20", "20:54", 0.88f, 0.14f),
                TransportStop("Bayóvar", "05:26", "20:49", 0.84f, 0.22f),
                TransportStop("Santa Rosa", "05:31", "20:44", 0.79f, 0.30f),
                TransportStop("San Carlos", "05:36", "20:40", 0.74f, 0.37f),
                TransportStop("Los Postes", "05:40", "20:38", 0.68f, 0.44f),
                TransportStop("Los Jardines", "05:44", "20:34", 0.61f, 0.50f),
                TransportStop("Pirámide del Sol", "05:49", "20:28", 0.53f, 0.57f),
                TransportStop("Caja de Agua", "05:54", "20:23", 0.44f, 0.64f),
                TransportStop("Acho", "06:00", "20:19", 0.36f, 0.69f),
                TransportStop("Coliseo UNI", "06:12", "20:15", 0.22f, 0.60f),
            ),
        ),
        TransportRoute(
            id = "norte",
            name = "Ruta Norte",
            shortName = "Norte",
            zone = "Carabayllo – Comas",
            color = UniPalette.RouteNorte,
            departurePoint = "Coliseo UNI",
            unitCode = "U01",
            plate = "EGV-517",
            etaMinutes = 7,
            occupancy = 64,
            capacity = 85,
            stops = listOf(
                TransportStop("Torre Blanca", "05:20", "20:53", 0.26f, 0.12f),
                TransportStop("Manuel Prado", "05:29", "20:45", 0.25f, 0.19f),
                TransportStop("Chimpu Ocllo", "05:38", "20:37", 0.24f, 0.27f),
                TransportStop("San Felipe", "05:41", "20:31", 0.23f, 0.34f),
                TransportStop("Los Incas", "05:45", "20:27", 0.23f, 0.41f),
                TransportStop("22 de Agosto", "05:56", "20:18", 0.22f, 0.48f),
                TransportStop("Óvalo Universidad", "06:01", "20:14", 0.22f, 0.54f),
                TransportStop("Coliseo UNI", "06:16", "20:00", 0.22f, 0.60f),
            ),
        ),
        TransportRoute(
            id = "puente-piedra",
            name = "Puente Piedra",
            shortName = "Puente Piedra",
            zone = "Santa Rosa – Los Olivos",
            color = UniPalette.RoutePuentePiedra,
            departurePoint = "Topografía",
            unitCode = "U02",
            plate = "EGS-824",
            etaMinutes = 11,
            occupancy = 41,
            capacity = 85,
            stops = listOf(
                TransportStop("Santa Rosa Norte", "05:10", "20:56", 0.12f, 0.14f),
                TransportStop("Óvalo Puente Piedra", "05:21", "20:47", 0.14f, 0.25f),
                TransportStop("Shangri-La", "05:30", "20:39", 0.15f, 0.35f),
                TransportStop("Pro", "05:38", "20:31", 0.17f, 0.44f),
                TransportStop("MegaPlaza", "05:48", "20:21", 0.19f, 0.52f),
                TransportStop("Topografía UNI", "06:08", "20:00", 0.22f, 0.60f),
            ),
        ),
        TransportRoute(
            id = "sur",
            name = "Ruta Sur",
            shortName = "Sur",
            zone = "Villa El Salvador – SJM",
            color = UniPalette.RouteSur,
            departurePoint = "Coliseo UNI",
            unitCode = "U04",
            plate = "EAL-188",
            etaMinutes = 9,
            occupancy = 58,
            capacity = 85,
            stops = listOf(
                TransportStop("José Gálvez", "05:10", "21:02", 0.55f, 0.88f),
                TransportStop("Óvalo La Mujer", "05:24", "20:49", 0.50f, 0.82f),
                TransportStop("Puente Alipio", "05:35", "20:39", 0.45f, 0.77f),
                TransportStop("Atocongo", "05:42", "20:33", 0.40f, 0.73f),
                TransportStop("Puente Primavera", "05:51", "20:25", 0.34f, 0.69f),
                TransportStop("Javier Prado", "05:58", "20:19", 0.29f, 0.65f),
                TransportStop("Coliseo UNI", "06:15", "20:00", 0.22f, 0.60f),
            ),
        ),
        TransportRoute(
            id = "huaycan",
            name = "Huaycán",
            shortName = "Huaycán",
            zone = "Ñaña – Ate",
            color = UniPalette.RouteHuaycan,
            departurePoint = "Campus UNI",
            unitCode = "U05",
            plate = "EAK-756",
            etaMinutes = 14,
            occupancy = 39,
            capacity = 85,
            stops = listOf(
                TransportStop("Ñaña", "05:10", "21:08", 0.90f, 0.62f),
                TransportStop("Huaycán", "05:17", "21:01", 0.82f, 0.64f),
                TransportStop("Santa Clara", "05:37", "20:46", 0.70f, 0.65f),
                TransportStop("Zoológico", "05:42", "20:42", 0.60f, 0.65f),
                TransportStop("Mapfre", "05:45", "20:38", 0.48f, 0.64f),
                TransportStop("Campus UNI", "06:18", "20:00", 0.22f, 0.60f),
            ),
        ),
    )

    val nightTrips = listOf(
        NightTripRecord("Jue 10 dic", "Ruta Este", "Los Postes", "Abordado · 20:18"),
        NightTripRecord("Mar 8 dic", "Ruta Este", "Los Postes", "Abordado · 20:16"),
        NightTripRecord("Vie 4 dic", "Ruta Norte", "Óvalo Universidad", "Abordado · 20:04"),
    )
}
