package app.fluengo

import app.fluengo.device.formatReminderTime
import app.fluengo.device.nextReminder
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

class ReminderTimeTest {
    private val saoPaulo = ZoneId.of("America/Sao_Paulo")
    private val lisbon = ZoneId.of("Europe/Lisbon")

    private fun at(year: Int, month: Int, day: Int, hour: Int, minute: Int, second: Int = 0, zone: ZoneId = saoPaulo) =
        ZonedDateTime.of(year, month, day, hour, minute, second, 0, zone)

    @Test
    fun hojeQuandoOHorarioAindaNaoChegou() {
        val next = nextReminder(at(2026, 3, 10, 18, 30), 19, 0)
        assertEquals(at(2026, 3, 10, 19, 0), next)
    }

    @Test
    fun amanhaQuandoJaPassouOuEIgual() {
        assertEquals(at(2026, 3, 11, 19, 0), nextReminder(at(2026, 3, 10, 19, 1), 19, 0))
        assertEquals(at(2026, 3, 11, 19, 0), nextReminder(at(2026, 3, 10, 19, 0), 19, 0))
    }

    @Test
    fun mudaDeFusoUsaOHorarioLocalDoNovoFuso() {
        val instant = Instant.parse("2026-03-10T22:30:00Z")
        // 22:30 UTC é 19:30 em São Paulo e 22:30 em Lisboa.
        val inSaoPaulo = instant.atZone(saoPaulo)
        val inLisbon = instant.atZone(lisbon)
        val nextSaoPaulo = nextReminder(inSaoPaulo, 19, 0)
        val nextLisbon = nextReminder(inLisbon, 19, 0)
        assertEquals(at(2026, 3, 11, 19, 0), nextSaoPaulo)
        assertEquals(at(2026, 3, 11, 19, 0, zone = lisbon), nextLisbon)
        assertNotEquals(nextSaoPaulo.toInstant(), nextLisbon.toInstant())
    }

    @Test
    fun formataComDoisDigitos() {
        assertEquals("07:05", formatReminderTime(7, 5))
        assertEquals("19:00", formatReminderTime(19, 0))
    }
}
