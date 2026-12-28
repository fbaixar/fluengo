// Cenário de cada unidade e as contas do desenho que não dependem do aparelho.
package app.fluengo.ui

import kotlin.math.abs

enum class Landmark { GROVE, MARKET, HOUSE, TOWER, BLOOM, BOAT }

/** Matiz do chão, marco, água e palmeiras, como as cenas do site. */
data class Scene(val hue: Float, val landmark: Landmark, val water: Boolean = false, val palm: Boolean = false)

private val fallback = Scene(140f, Landmark.GROVE)

private val scenes = mapOf(
    "en-pre-a1-u01" to Scene(153f, Landmark.BLOOM),
    "en-pre-a1-u02" to Scene(188f, Landmark.HOUSE, water = true),
    "en-pre-a1-u03" to Scene(205f, Landmark.TOWER, water = true),
    "en-pre-a1-u04" to Scene(112f, Landmark.HOUSE),
    "en-a1-u01" to Scene(84f, Landmark.GROVE),
    "en-a1-u02" to Scene(166f, Landmark.HOUSE),
    "en-a1-u03" to Scene(27f, Landmark.MARKET),
    "en-a1-u04" to Scene(192f, Landmark.MARKET, water = true),
    "en-a1-u05" to Scene(197f, Landmark.BOAT, water = true),
    "en-a1-u06" to Scene(222f, Landmark.TOWER),
    "en-a1-u07" to Scene(40f, Landmark.BLOOM),
    "en-a1-u08" to Scene(22f, Landmark.MARKET),
    "en-a1-u09" to Scene(275f, Landmark.TOWER),
    "en-a1-u10" to Scene(196f, Landmark.BOAT, water = true),
    "en-a2-u01" to Scene(98f, Landmark.GROVE),
    "en-a2-u02" to Scene(145f, Landmark.HOUSE),
    "en-a2-u03" to Scene(265f, Landmark.TOWER),
    "en-a2-u04" to Scene(34f, Landmark.MARKET),
    "en-a2-u05" to Scene(310f, Landmark.BLOOM),
    "en-a2-u06" to Scene(122f, Landmark.HOUSE),
    "en-a2-u07" to Scene(345f, Landmark.MARKET),
    "en-a2-u08" to Scene(212f, Landmark.TOWER),
    "en-a2-u09" to Scene(182f, Landmark.BOAT, water = true),
    "en-a2-u10" to Scene(60f, Landmark.HOUSE),
    "en-a2-u11" to Scene(130f, Landmark.GROVE),
    "en-a2-u12" to Scene(290f, Landmark.MARKET),
    "en-a2-u13" to Scene(78f, Landmark.BLOOM),
    "en-a2-u14" to Scene(10f, Landmark.TOWER),
    "en-a2-u15" to Scene(230f, Landmark.BOAT, water = true),
    "es-co-pre-a1-u01" to Scene(140f, Landmark.GROVE, palm = true),
    "es-co-pre-a1-u02" to Scene(32f, Landmark.MARKET),
    "es-co-pre-a1-u03" to Scene(181f, Landmark.HOUSE, palm = true),
    "es-co-pre-a1-u04" to Scene(212f, Landmark.TOWER),
    "es-co-a1-u01" to Scene(112f, Landmark.BLOOM),
    "es-co-a1-u02" to Scene(188f, Landmark.HOUSE, water = true, palm = true),
    "es-co-a1-u03" to Scene(57f, Landmark.GROVE),
    "es-co-a1-u04" to Scene(24f, Landmark.MARKET),
    "es-co-a1-u05" to Scene(166f, Landmark.BLOOM),
    "es-co-a1-u06" to Scene(200f, Landmark.BOAT, water = true, palm = true),
    "es-co-a1-u07" to Scene(120f, Landmark.GROVE, water = true, palm = true),
    "es-co-a1-u08" to Scene(40f, Landmark.MARKET),
    "es-co-a1-u09" to Scene(320f, Landmark.HOUSE),
    "es-co-a1-u10" to Scene(280f, Landmark.BLOOM, water = true),
    "es-co-a2-u01" to Scene(165f, Landmark.HOUSE, water = true),
    "es-co-a2-u02" to Scene(230f, Landmark.TOWER),
    "es-co-a2-u03" to Scene(20f, Landmark.BLOOM),
    "es-co-a2-u04" to Scene(70f, Landmark.MARKET),
    "es-co-a2-u05" to Scene(105f, Landmark.GROVE),
    "es-co-a2-u06" to Scene(300f, Landmark.HOUSE),
    "es-co-a2-u07" to Scene(250f, Landmark.BOAT, water = true),
    "es-co-a2-u08" to Scene(10f, Landmark.TOWER),
    "es-co-a2-u09" to Scene(150f, Landmark.GROVE, water = true, palm = true),
    "es-co-a2-u10" to Scene(195f, Landmark.BOAT, water = true, palm = true),
    "es-co-a2-u11" to Scene(35f, Landmark.HOUSE),
    "es-co-a2-u12" to Scene(285f, Landmark.MARKET),
    "es-co-a2-u13" to Scene(330f, Landmark.BLOOM, water = true, palm = true),
    "es-co-a2-u14" to Scene(85f, Landmark.HOUSE),
    "es-co-a2-u15" to Scene(155f, Landmark.BOAT, water = true),
    "pt-BR-pre-a1-u01" to Scene(210f, Landmark.BOAT, water = true, palm = true),
    "pt-BR-pre-a1-u02" to Scene(30f, Landmark.HOUSE, palm = true),
    "pt-BR-pre-a1-u03" to Scene(120f, Landmark.TOWER),
    "pt-BR-pre-a1-u04" to Scene(155f, Landmark.GROVE, water = true, palm = true),
    "pt-BR-a1-u01" to Scene(285f, Landmark.MARKET),
    "pt-BR-a1-u02" to Scene(350f, Landmark.BLOOM),
    "pt-BR-a1-u03" to Scene(195f, Landmark.BOAT, water = true, palm = true),
    "pt-BR-a1-u04" to Scene(45f, Landmark.HOUSE, water = true, palm = true),
    "pt-BR-a1-u05" to Scene(315f, Landmark.MARKET, water = true),
    "pt-BR-a1-u06" to Scene(130f, Landmark.GROVE, water = true, palm = true),
    "pt-BR-a1-u07" to Scene(205f, Landmark.BOAT, water = true, palm = true),
    "pt-BR-a1-u08" to Scene(330f, Landmark.BLOOM),
    "pt-BR-a1-u09" to Scene(85f, Landmark.TOWER),
    "pt-BR-a1-u10" to Scene(185f, Landmark.BOAT, water = true, palm = true),
    "pt-BR-a2-u01" to Scene(145f, Landmark.GROVE, water = true, palm = true),
    "pt-BR-a2-u02" to Scene(35f, Landmark.HOUSE, water = true, palm = true),
    "pt-BR-a2-u03" to Scene(275f, Landmark.MARKET, water = true, palm = true),
    "pt-BR-a2-u04" to Scene(110f, Landmark.TOWER, water = true),
    "pt-BR-a2-u05" to Scene(5f, Landmark.BLOOM),
    "pt-BR-a2-u06" to Scene(90f, Landmark.HOUSE),
    "pt-BR-a2-u07" to Scene(230f, Landmark.TOWER, water = true, palm = true),
    "pt-BR-a2-u08" to Scene(170f, Landmark.BOAT, water = true, palm = true),
    "pt-BR-a2-u09" to Scene(310f, Landmark.GROVE, palm = true),
    "pt-BR-a2-u10" to Scene(55f, Landmark.MARKET, water = true),
    "pt-BR-a2-u11" to Scene(200f, Landmark.BOAT, water = true, palm = true),
    "pt-BR-a2-u12" to Scene(335f, Landmark.BLOOM),
    "pt-BR-a2-u13" to Scene(25f, Landmark.HOUSE, water = true, palm = true),
    "pt-BR-a2-u14" to Scene(138f, Landmark.TOWER),
    "pt-BR-a2-u15" to Scene(265f, Landmark.BLOOM, water = true),
)

/** O curso en-es reaproveita as cenas de en; unidade nova usa o padrão até ganhar o seu. */
fun sceneFor(unitId: String?): Scene {
    val id = if (unitId?.startsWith("en-es-") == true) "en-" + unitId.removePrefix("en-es-") else unitId
    return scenes[id] ?: fallback
}

/** Animação de ambiente só com a tela em foco, parada e sem o pedido de menos movimento. */
fun animates(reduced: Boolean, focused: Boolean, scrolling: Boolean) = !reduced && focused && !scrolling

/** Deslocamento de uma camada que se repete a cada `tile` pixels; fica entre `-tile` e 0. */
fun tiled(scrolled: Float, factor: Float, tile: Float) =
    if (tile <= 0f) 0f else -((scrolled * factor).mod(tile))

/** Lugar ocupado por uma peça. */
data class Slot(val x: Float, val y: Float, val width: Float, val height: Float)

/** Posição na frase em que entra uma peça solta em (`x`, `y`), em ordem de leitura. */
fun dropIndex(x: Float, y: Float, slots: List<Slot>): Int {
    if (slots.isEmpty()) return 0
    val nearest = slots.indices.minBy { index ->
        val slot = slots[index]
        // A linha pesa mais que a coluna.
        abs(y - (slot.y + slot.height / 2)) * 1000 + abs(x - (slot.x + slot.width / 2))
    }
    val slot = slots[nearest]
    return if (x > slot.x + slot.width / 2) nearest + 1 else nearest
}
