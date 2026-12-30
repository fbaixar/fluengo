package app.fluengo

import app.fluengo.domain.needsAccount
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GuestLimitTest {
    private val lessons = listOf("l1", "l2", "l3", "l4")

    @Test
    fun semContaSoAsDuasPrimeirasLicoesDoCurso() {
        assertFalse(needsAccount(false, lessons, "l1"))
        assertFalse(needsAccount(false, lessons, "l2"))
        assertTrue(needsAccount(false, lessons, "l3"))
        assertTrue(needsAccount(false, lessons, "l4"))
    }

    @Test
    fun comContaNadaEBarradoEALicaoDeForaFicaComAApi() {
        assertFalse(needsAccount(true, lessons, "l4"))
        assertFalse(needsAccount(false, lessons, "outra"))
    }
}
