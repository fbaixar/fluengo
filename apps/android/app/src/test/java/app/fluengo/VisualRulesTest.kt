package app.fluengo

import app.fluengo.ui.Slot
import app.fluengo.ui.animates
import app.fluengo.ui.dropIndex
import app.fluengo.ui.sceneFor
import app.fluengo.ui.tiled
import app.fluengo.ui.countedXp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** As contas do desenho que não dependem do aparelho. */
class VisualRulesTest {
    @Test
    fun xpDesaceleraSemAnteciparOuPerderOTotal() {
        assertEquals(0, countedXp(120, 0f))
        assertEquals(90, countedXp(120, 0.5f))
        assertEquals(119, countedXp(120, 0.999f))
        assertEquals(37, countedXp(37, 1f))
        assertEquals(0, countedXp(0, 0.5f))
    }

    @Test
    fun animacaoSoComTelaEmFocoSemRolagemESemReduzirMovimento() {
        assertTrue(animates(reduced = false, focused = true, scrolling = false))
        assertFalse(animates(reduced = true, focused = true, scrolling = false))
        assertFalse(animates(reduced = false, focused = false, scrolling = false))
        assertFalse(animates(reduced = false, focused = true, scrolling = true))
    }

    @Test
    fun camadaRepetidaVoltaAoInicioSemSalto() {
        assertEquals(0f, tiled(0f, 1.25f, 400f), 0.001f)
        assertEquals(-125f, tiled(100f, 1.25f, 400f), 0.001f)
        assertEquals(-100f, tiled(400f, 1.25f, 400f), 0.001f)
        // Rolando para trás continua entre -tile e 0.
        assertEquals(-275f, tiled(-100f, 1.25f, 400f), 0.001f)
        assertEquals(0f, tiled(100f, 1.25f, 0f), 0.001f)
    }

    @Test
    fun pecaSoltaEntraNoLugarMaisPerto() {
        // Duas peças na primeira linha e uma na segunda.
        val slots = listOf(Slot(0f, 0f, 100f, 40f), Slot(110f, 0f, 100f, 40f), Slot(0f, 50f, 100f, 40f))
        assertEquals(0, dropIndex(10f, 20f, slots))
        assertEquals(1, dropIndex(90f, 20f, slots))
        assertEquals(2, dropIndex(300f, 20f, slots))
        assertEquals(3, dropIndex(90f, 70f, slots))
        assertEquals(0, dropIndex(5f, 5f, emptyList()))
    }

    @Test
    fun cadaUnidadeTemCenarioProprioENovaUsaOPadrao() {
        assertNotEquals(sceneFor("en-pre-a1-u01"), sceneFor("en-pre-a1-u02"))
        assertEquals(sceneFor(null), sceneFor("en-b2-u99"))
        assertTrue(sceneFor("es-co-pre-a1-u01").palm)
    }
}
