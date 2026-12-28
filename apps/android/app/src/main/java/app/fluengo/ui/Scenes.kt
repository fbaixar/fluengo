// Cenário de cada unidade e as contas do desenho que não dependem do aparelho.
package app.fluengo.ui

import kotlin.math.abs

enum class Landmark { GROVE, MARKET, HOUSE, TOWER, BLOOM, BOAT }

/** Matiz do chão, marco, água e palmeiras, como as cenas do site. */
data class Scene(val hue: Float, val landmark: Landmark, val water: Boolean = false, val palm: Boolean = false)

private val fallback = Scene(140f, Landmark.GROVE)

private val scenes = mapOf(
    "en-pre-a1-u01" to Scene(146f, Landmark.BLOOM),
    "en-pre-a1-u02" to Scene(178f, Landmark.HOUSE, water = true),
    "en-pre-a1-u03" to Scene(205f, Landmark.TOWER, water = true),
    "en-pre-a1-u04" to Scene(104f, Landmark.HOUSE),
    "en-a1-u01" to Scene(84f, Landmark.GROVE),
    "en-a1-u02" to Scene(162f, Landmark.HOUSE),
    "en-a1-u03" to Scene(32f, Landmark.MARKET),
    "en-a1-u04" to Scene(192f, Landmark.MARKET, water = true),
    "en-a1-u05" to Scene(197f, Landmark.BOAT, water = true),
    "en-a1-u06" to Scene(228f, Landmark.TOWER),
    "es-co-pre-a1-u01" to Scene(132f, Landmark.GROVE, palm = true),
    "es-co-pre-a1-u02" to Scene(34f, Landmark.MARKET),
    "es-co-pre-a1-u03" to Scene(181f, Landmark.HOUSE, palm = true),
    "es-co-pre-a1-u04" to Scene(212f, Landmark.TOWER),
    "es-co-a1-u01" to Scene(112f, Landmark.BLOOM),
    "es-co-a1-u02" to Scene(188f, Landmark.HOUSE, water = true, palm = true),
    "es-co-a1-u03" to Scene(62f, Landmark.GROVE),
    "es-co-a1-u04" to Scene(24f, Landmark.MARKET),
    "es-co-a1-u05" to Scene(166f, Landmark.BLOOM),
    "es-co-a1-u06" to Scene(200f, Landmark.BOAT, water = true, palm = true),
)

/** Unidade nova usa o padrão até ganhar o seu. */
fun sceneFor(unitId: String?): Scene = scenes[unitId] ?: fallback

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
