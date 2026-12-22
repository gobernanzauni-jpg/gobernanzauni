package pe.edu.uni.entumano.ui

import androidx.compose.runtime.Immutable
import pe.edu.uni.entumano.data.mock.AvisoCategoria
import pe.edu.uni.entumano.data.mock.ComedorMeal
import pe.edu.uni.entumano.data.mock.StudentProfileMode
import pe.edu.uni.entumano.data.remote.LiveAsistenciaDto
import pe.edu.uni.entumano.data.remote.LiveComedorHoyDto
import pe.edu.uni.entumano.data.remote.LiveComedorServicioDto

enum class MainShellTab(val label: String) {
    INICIO("Inicio"),
    EXPLORAR("Explorar"),
    FAVORITOS("Favoritos"),
    PERFIL("Perfil"),
}

enum class ActiveServiceView { NONE, COMEDOR, TRANSPORTE }

enum class ComedorSubTab(val label: String) {
    HOY("Hoy"),
    MENU("Menú"),
    MI_TICKET("Mi ticket"),
    MI_ASISTENCIA("Asistencia"),
}

enum class TransporteSubTab(val label: String) {
    MI_BUS("Mi bus"),
    TICKET("Ticket"),
    MI_QR("Mi QR"),
    HORARIOS("Horarios"),
}

@Immutable
data class TicketReservation(
    val area: Int,
    val slotNumber: Int,
    val timeRange: String,
    val meal: ComedorMeal = ComedorMeal.ALMUERZO,
    val isCanceled: Boolean = false,
)

@Immutable
data class UniAppUiState(
    val isLoggedIn: Boolean = false,
    val authToken: String? = null,
    val periodCode: String = "2026-I",
    val studentCode: String = "",
    val studentFullName: String = "",
    val studentFirstName: String = "",
    val studentFaculty: String = "",
    val studentSpecialty: String = "",
    val studentEmail: String = "",
    val studentInitials: String = "U",
    val liveComedorHoy: LiveComedorHoyDto? = null,
    val liveAsistencia: LiveAsistenciaDto? = null,
    val isComedorLoading: Boolean = false,
    val activeMainTab: MainShellTab = MainShellTab.INICIO,
    val activeService: ActiveServiceView = ActiveServiceView.NONE,
    val activeComedorTab: ComedorSubTab = ComedorSubTab.HOY,
    val activeTransporteTab: TransporteSubTab = TransporteSubTab.MI_BUS,
    val profileMode: StudentProfileMode = StudentProfileMode.ESTUDIANTE,
    val rectoradoRead: Boolean = false,
    val favoriteServiceIds: Set<String> = setOf("comedor", "transporte"),
    val savedAvisos: Set<String> = setOf("a1"),
    val avisoFilter: AvisoCategoria = AvisoCategoria.TODOS,
    val selectedMeal: ComedorMeal = ComedorMeal.ALMUERZO,
    val reservation: TicketReservation? = TicketReservation(
        area = 1,
        slotNumber = 5,
        timeRange = "13:00 – 13:15",
        meal = ComedorMeal.ALMUERZO,
    ),
    val absencesCount: Int = 2,
    val selectedRouteId: String = "este",
    val selectedStopName: String = "Los Postes",
    val nightTicketBooked: Boolean = true,
    val scannerBrightBoost: Boolean = false,
    val forceDarkTheme: Boolean? = null,
) {
    fun serviceForMeal(meal: ComedorMeal): LiveComedorServicioDto? {
        val list = liveComedorHoy?.servicios ?: return null
        val key = when (meal) {
            ComedorMeal.DESAYUNO -> "desayuno"
            ComedorMeal.ALMUERZO -> "almuerzo"
            ComedorMeal.CENA -> "cena"
        }
        return list.firstOrNull { it.nombreServicio.lowercase().contains(key) }
    }
}
