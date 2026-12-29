package app.fluengo

import app.fluengo.data.Api
import app.fluengo.data.ApiException
import app.fluengo.data.Fluengo
import app.fluengo.data.GameWord
import app.fluengo.data.HttpRequest
import app.fluengo.data.HttpResponse
import app.fluengo.data.MAX_WORDS
import app.fluengo.data.MemoryKeyValue
import app.fluengo.data.ROUND_SIZE
import app.fluengo.data.ReadyRounds
import app.fluengo.data.ReviewAnswerRequest
import app.fluengo.data.ReviewItem
import app.fluengo.data.ReviewOutbox
import app.fluengo.data.TooFewWords
import app.fluengo.data.Transport
import app.fluengo.data.buildRounds
import app.fluengo.data.gameWords
import app.fluengo.data.gradeReview
import app.fluengo.data.hintParts
import app.fluengo.data.limitQueue
import app.fluengo.data.reviewAnswer
import app.fluengo.data.reviewQueue
import app.fluengo.data.reviewRefused
import app.fluengo.data.seededRandom
import app.fluengo.data.shuffle
import app.fluengo.data.translationAlternatives
import app.fluengo.data.translationKey
import app.fluengo.data.wireGrade
import app.fluengo.domain.Grade
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private class PracticeTransport(private val reply: (HttpRequest) -> HttpResponse) : Transport {
    val requests = mutableListOf<HttpRequest>()

    override suspend fun send(request: HttpRequest): HttpResponse {
        requests += request
        return reply(request)
    }
}

private fun gameWord(id: String, target: String, pt: String) = GameWord(id, target, pt)

private fun reviewItem(id: String, target: String, pt: String) =
    ReviewItem(id, "v-$id", target, pt, "2026-12-29")

private fun tenWords() = listOf(
    gameWord("w1", "hello", "olá"),
    gameWord("w2", "bye", "tchau"),
    gameWord("w3", "thanks", "obrigado"),
    gameWord("w4", "water", "água"),
    gameWord("w5", "coffee", "café"),
    gameWord("w6", "bread", "pão"),
    gameWord("w7", "house", "casa"),
    gameWord("w8", "book", "livro"),
    gameWord("w9", "cat", "gato"),
    gameWord("w10", "dog", "cachorro"),
)

class PracticeTest {
    @Test
    fun revisaoUsaAsRotasECabecalhoDoDono() = runBlocking {
        val transport = PracticeTransport { request ->
            when (request.method) {
                "GET" -> HttpResponse(
                    200,
                    """{"items":[{"itemId":"i1","vocabularyId":"v1","target":"hello","pt":"olá","dueOn":"2026-12-29"}]}""",
                )
                else -> HttpResponse(200, """{"eventId":"e1","result":"correct","xpAwarded":2}""")
            }
        }
        val api = Api("https://api.test", transport, { "pt-BR" }, { "tok-1" }, { "dev" })

        val items = api.reviewQueue("en")
        assertEquals(1, items.size)
        assertEquals("hello", items.single().target)
        val get = transport.requests.single()
        assertEquals("GET", get.method)
        assertEquals("https://api.test/review?course=en", get.url)
        assertEquals("Bearer tok-1", get.headers["Authorization"])
        assertEquals("pt-BR", get.headers["Accept-Language"])

        val response = api.reviewAnswer(
            "u1",
            ReviewAnswerRequest("e1", "i1", "hello", "2026-12-29T12:00:00Z"),
        )
        assertEquals("e1", response.eventId)
        assertEquals("correct", response.result)
        assertEquals(2, response.xpAwarded)
        val post = transport.requests.last()
        assertEquals("POST", post.method)
        assertEquals("https://api.test/review/answers", post.url)
        assertEquals("Bearer tok-1", post.headers["Authorization"])
        assertEquals("u1", post.headers["x-fluengo-expected-user"])
        assertEquals(
            """{"eventId":"e1","itemId":"i1","text":"hello","occurredAt":"2026-12-29T12:00:00Z"}""",
            post.body,
        )
    }

    @Test
    fun jogoLeAsPalavrasDasLicoesConcluidasSemRepetir() = runBlocking {
        val first = """{"lesson":{"id":"l1","unitId":"u1","order":1,"title":"Um","goal":"G","minutes":3,"review":"draft","vocabulary":[{"id":"w1","target":"hello","pt":"olá","example":"Hello!","examplePt":"Olá!"},{"id":"w2","target":"bye","pt":"tchau","example":"Bye!","examplePt":"Tchau!"}],"steps":[]},"version":"v"}"""
        val second = """{"lesson":{"id":"l2","unitId":"u1","order":2,"title":"Dois","goal":"G","minutes":3,"review":"draft","vocabulary":[{"id":"w2","target":"bye","pt":"tchau","example":"Bye!","examplePt":"Tchau!"},{"id":"w3","target":"water","pt":"água","example":"Water!","examplePt":"Água!"}],"steps":[]},"version":"v"}"""
        val transport = PracticeTransport { request ->
            when (request.url) {
                "https://api.test/lessons/l1" -> HttpResponse(200, first)
                "https://api.test/lessons/l2" -> HttpResponse(200, second)
                else -> HttpResponse(404, """{"error":{"code":"NOT_FOUND","message":"x"}}""")
            }
        }
        val api = Api("https://api.test", transport, { "pt-BR" }, { null }, { null })
        val words = api.gameWords(listOf("l1", "l2"))
        assertEquals(listOf("w1", "w2", "w3"), words.map { it.id })
        assertEquals("hello", words.first().target)
        assertEquals("olá", words.first().pt)
        assertEquals(
            listOf("https://api.test/lessons/l1", "https://api.test/lessons/l2"),
            transport.requests.map { it.url },
        )
    }

    @Test
    fun revisaoLimitaFilaECorrigeComoOSite() {
        val items = (1..25).map { reviewItem("i$it", "word$it", "palavra$it") }
        assertEquals(20, limitQueue(items).size)
        assertEquals("i1", limitQueue(items).first().itemId)
        assertEquals(Grade.CORRECT, gradeReview("hello", "hello"))
        assertEquals(Grade.CORRECT, gradeReview(" Hello! ", "hello"))
        assertEquals(Grade.ACCENT, gradeReview("cafe", "café"))
        assertEquals(Grade.INCORRECT, gradeReview("tea", "café"))
        // O site não aplica a expansão de contrações do inglês na revisão.
        assertEquals(Grade.INCORRECT, gradeReview("I'm", "I am"))
        assertEquals(Grade.ACCENT, wireGrade("accent"))
        assertEquals(Grade.INCORRECT, wireGrade("incorrect"))
        assertNull(wireGrade("skipped"))
    }

    @Test
    fun pistaMostraPrimeiraLetraPalavrasELetras() {
        val one = hintParts("Olá")
        assertEquals("o", one.first)
        assertEquals(1, one.words)
        assertEquals(3, one.letters)
        val two = hintParts("Hello world")
        assertEquals("h", two.first)
        assertEquals(2, two.words)
        assertEquals(10, two.letters)
    }

    @Test
    fun geradorSorteioEBaralhoComoOSite() {
        val random = seededRandom(42)
        assertEquals(0.6011037519201636, random(), 0.0)
        assertEquals(0.44829055899754167, random(), 0.0)
        assertEquals(0.8524657934904099, random(), 0.0)
        assertEquals(0.6697340414393693, random(), 0.0)

        val values = (1..10).toList()
        val before = values.toList()
        assertEquals(values, shuffle(values, seededRandom(7)).sorted())
        assertEquals(before, values)
        assertEquals(
            listOf("w4", "w7", "w2", "w1", "w3", "w10", "w8", "w9", "w5", "w6"),
            shuffle(tenWords(), seededRandom(11)).map { it.id },
        )
    }

    @Test
    fun jogoDeterministicoEIgnoraIdRepetido() {
        val words = tenWords()
        val original = words.toList()
        val first = buildRounds(words, 42)
        assertEquals(first, buildRounds(words, 42))
        assertNotEquals(first, buildRounds(words, 43))
        assertEquals(original, words)
        assertTrue(first is ReadyRounds)

        val repeated = listOf(words.first()) + words
        val ready = buildRounds(repeated, 1) as ReadyRounds
        assertEquals(10, ready.rounds.flatMap { round -> round.pairs.map { it.id } }.toSet().size)
    }

    @Test
    fun montaRodadasDeCincoParesComColunasEmbaralhadas() {
        val result = buildRounds(tenWords(), 11)
        assertTrue(result is ReadyRounds)
        val rounds = (result as ReadyRounds).rounds
        assertEquals(2, rounds.size)
        for (round in rounds) {
            assertEquals(ROUND_SIZE, round.pairs.size)
            assertEquals(round.pairs.map { it.id }.sorted(), round.left.sorted())
            assertEquals(round.pairs.map { it.id }.sorted(), round.right.sorted())
            assertEquals(ROUND_SIZE, round.pairs.map { translationKey(it.pt) }.toSet().size)
        }
    }

    @Test
    fun separaPalavrasComATraducaoIgualETargetIgual() {
        val words = listOf(
            gameWord("hello", "hello", "olá"),
            gameWord("hi", "hi", "olá"),
            gameWord("bye", "bye", "tchau"),
            gameWord("see-ya", "see ya", "tchau"),
            gameWord("thanks", "thanks", "obrigado"),
            gameWord("water", "water", "água"),
            gameWord("coffee", "coffee", "café"),
            gameWord("bread", "bread", "pão"),
            gameWord("house", "house", "casa"),
            gameWord("book", "book", "livro"),
        )
        val rounds = (buildRounds(words, 5) as ReadyRounds).rounds
        assertEquals(2, rounds.size)
        for (round in rounds) {
            val translations = round.pairs.map { translationKey(it.pt) }
            assertEquals(translations.size, translations.toSet().size)
        }
        val helloRound = rounds.indexOfFirst { round -> round.pairs.any { it.id == "hello" } }
        val hiRound = rounds.indexOfFirst { round -> round.pairs.any { it.id == "hi" } }
        assertNotEquals(helloRound, hiRound)
        assertEquals(10, rounds.flatMap { round -> round.pairs.map { it.id } }.toSet().size)

        val readWords = listOf(
            gameWord("read-verb", "read", "ler"),
            gameWord("read-past", "read", "lido"),
            gameWord("hello", "hello", "olá"),
            gameWord("hi", "hi", "olá"),
            gameWord("bye", "bye", "tchau"),
            gameWord("thanks", "thanks", "obrigado"),
            gameWord("water", "water", "água"),
            gameWord("coffee", "coffee", "café"),
            gameWord("bread", "bread", "pão"),
            gameWord("house", "house", "casa"),
        )
        for (seed in 0 until 20) {
            val ready = buildRounds(readWords, seed) as ReadyRounds
            assertEquals(2, ready.rounds.size)
            for (round in ready.rounds) {
                val targets = round.pairs.map { translationKey(it.target) }
                assertEquals(targets.size, targets.toSet().size)
            }
            val firstRead = ready.rounds.indexOfFirst { round -> round.pairs.any { it.id == "read-verb" } }
            val secondRead = ready.rounds.indexOfFirst { round -> round.pairs.any { it.id == "read-past" } }
            assertNotEquals(firstRead, secondRead)
        }
    }

    @Test
    fun explicaQuandoHaPoucasPalavras() {
        assertEquals(TooFewWords(4, ROUND_SIZE), buildRounds(tenWords().take(4), 1))
        val repeated = listOf(
            gameWord("hello", "hello", "olá"),
            gameWord("hi", "hi", "olá"),
            gameWord("bye", "bye", "tchau"),
            gameWord("thanks", "thanks", "obrigado"),
            gameWord("water", "water", "água"),
        )
        assertEquals(TooFewWords(4, ROUND_SIZE), buildRounds(repeated, 1))
        val sameTarget = listOf(
            gameWord("read-verb", "read", "ler"),
            gameWord("read-past", "read", "lido"),
            gameWord("bye", "bye", "tchau"),
            gameWord("thanks", "thanks", "obrigado"),
            gameWord("water", "water", "água"),
        )
        assertEquals(TooFewWords(4, ROUND_SIZE), buildRounds(sameTarget, 1))
    }

    @Test
    fun naoJuntaSinonimosNaMesmaRodada() {
        val english = listOf(
            gameWord("hi", "hi", "oi"),
            gameWord("hello", "hello", "olá"),
            gameWord("bye", "bye", "tchau"),
            gameWord("see-you", "see you", "até mais"),
            gameWord("thanks", "thanks", "obrigado"),
            gameWord("thank-you", "thank you", "grato"),
            gameWord("big", "big", "grande"),
            gameWord("large", "large", "enorme"),
            gameWord("sorry", "sorry", "desculpa"),
            gameWord("excuse-me", "excuse me", "licença"),
        )
        val pairs = listOf("hi" to "hello", "bye" to "see-you", "thanks" to "thank-you", "big" to "large", "sorry" to "excuse-me")
        for (seed in 0 until 30) {
            val rounds = (buildRounds(english, seed) as ReadyRounds).rounds
            assertEquals(2, rounds.size)
            for (round in rounds) {
                val ids = round.pairs.map { it.id }.toSet()
                for ((left, right) in pairs) {
                    assertTrue("semente $seed: $left com $right", !(left in ids && right in ids))
                }
            }
        }

        val spanish = listOf(
            gameWord("libra", "libra", "libra de peso"),
            gameWord("medio", "medio kilo", "meio quilo"),
            gameWord("hola", "Hola", "Oi"),
            gameWord("que-mas", "¿Qué más?", "E aí?"),
            gameWord("hasta", "Hasta luego", "Até logo"),
            gameWord("nos-vemos", "nos vemos", "a gente se vê"),
            gameWord("sol", "sol", "sol"),
            gameWord("luna", "luna", "lua"),
            gameWord("mar", "mar", "mar"),
            gameWord("casa", "casa", "casa"),
        )
        val spanishPairs = listOf("libra" to "medio", "hola" to "que-mas", "hasta" to "nos-vemos")
        for (seed in 0 until 20) {
            val result = buildRounds(spanish, seed, "es-CO")
            assertTrue(result is ReadyRounds)
            if (result is ReadyRounds) {
                for (round in result.rounds) {
                    val ids = round.pairs.map { it.id }.toSet()
                    for ((left, right) in spanishPairs) {
                        assertTrue("semente $seed: $left com $right", !(left in ids && right in ids))
                    }
                }
            }
        }
    }

    @Test
    fun evitaLigacaoCruzadaQueOVocabularioAceita() {
        val words = listOf(
            gameWord("cat", "cat", "gato"),
            gameWord("dog", "dog", "cachorro, gato"),
            gameWord("sun", "sun", "sol"),
            gameWord("moon", "moon", "lua"),
            gameWord("star", "star", "estrela"),
            gameWord("sea", "sea", "mar"),
        )
        val round = (buildRounds(words, 3) as ReadyRounds).rounds.single()
        val ids = round.pairs.map { it.id }
        assertEquals(ROUND_SIZE, ids.size)
        assertTrue("cat e dog na mesma rodada", ("cat" in ids) != ("dog" in ids))
    }

    @Test
    fun normalizaTraducoesEAceitaAlternativas() {
        assertEquals("olá mundo", translationKey("  Olá,  MUNDO! "))
        assertEquals("im", translationKey("I'm"))
        assertEquals(
            listOf("obrigado", "obrigada", "obrigado obrigada"),
            translationAlternatives("obrigado, obrigada"),
        )
        assertEquals(listOf("oi", "olá", "oi ou olá"), translationAlternatives("oi ou olá"))
    }

    @Test
    fun jogoLimitaOSorteioAMaximoDePalavras() {
        val words = (0 until 450).map { gameWord("w$it", "target-$it", "pt-$it") }
        val first = (buildRounds(words, 1) as ReadyRounds).rounds.flatMap { round -> round.pairs.map { it.id } }
        assertEquals(MAX_WORDS, first.size)
        assertEquals(MAX_WORDS, first.toSet().size)
        val second = (buildRounds(words, 1) as ReadyRounds).rounds.flatMap { round -> round.pairs.map { it.id } }
        assertEquals(first, second)
    }

    @Test
    fun respostasPendentesDaRevisaoSobrevivemPorContaESomemQuandoEnviam() {
        val store = MemoryKeyValue()
        val first = ReviewAnswerRequest("e2", "i2", "water", "2026-12-29T12:01:00Z")
        val second = ReviewAnswerRequest("e1", "i1", "hello", "2026-12-29T12:00:00Z")
        ReviewOutbox(store, "u1").put(first)
        ReviewOutbox(store, "u1").put(second)
        ReviewOutbox(store, "u2").put(ReviewAnswerRequest("e3", "i3", "bye", "2026-12-29T12:02:00Z"))

        val saved = ReviewOutbox(store, "u1").all()
        assertEquals(listOf("e1", "e2"), saved.map { it.eventId })
        assertEquals(second, saved.first())
        assertEquals(listOf("e3"), ReviewOutbox(store, "u2").all().map { it.eventId })
        assertTrue(store.keys("queue.").isEmpty())

        ReviewOutbox(store, "u1").remove("e1")
        assertEquals(listOf(first), ReviewOutbox(store, "u1").all())
    }

    @Test
    fun entregaOGuardadoNaOrdemEParaQuandoARedeCai() = runBlocking {
        val outbox = ReviewOutbox(MemoryKeyValue(), "u1")
        val sent = listOf("e1", "e2", "e3", "e4").mapIndexed { i, id ->
            ReviewAnswerRequest(id, "i$i", "hello", "2026-12-29T12:0$i:00Z").also(outbox::put)
        }
        val tried = mutableListOf<ReviewAnswerRequest>()
        val refused = outbox.deliver { request ->
            tried += request
            if (request.eventId == "e2") throw ApiException(ApiException.Kind.SERVER, "NOT_FOUND")
            if (request.eventId == "e3") throw ApiException(ApiException.Kind.OFFLINE)
        }
        assertEquals(sent.take(3), tried)
        assertEquals(sent.drop(2), outbox.all())
        assertEquals(1, refused)
    }

    @Test
    fun recusaDefinitivaDaRevisaoNaoGuardaMaisAResposta() {
        for (code in listOf("VALIDATION_FAILED", "EVENT_CONFLICT", "NOT_FOUND", "FORBIDDEN", "LESSON_CHANGED")) {
            assertTrue(code, reviewRefused(ApiException(ApiException.Kind.SERVER, code)))
        }
        for (code in listOf(null, "UNAUTHENTICATED", "RATE_LIMITED", "INTERNAL_ERROR", "ACCOUNT_CHANGED", "UNAVAILABLE")) {
            assertFalse("$code", reviewRefused(ApiException(ApiException.Kind.SERVER, code)))
        }
        assertFalse(reviewRefused(ApiException(ApiException.Kind.OFFLINE)))
        assertFalse(reviewRefused(ApiException(ApiException.Kind.INVALID)))
    }

    @Test
    fun excluirContaApagaRespostasPendentesDaRevisao() = runBlocking {
        val store = MemoryKeyValue(
            mapOf("account.id" to "u1", "account.email" to "a@example.com", "lesson.u1.l1" to "{}"),
        )
        val vault = MemoryKeyValue(mapOf("session.token" to "tok"))
        val transport = PracticeTransport { HttpResponse(204, "") }
        lateinit var app: Fluengo
        app = Fluengo(
            Api("https://api.test", transport, { "pt-BR" }, { app.token }, { app.knownDevice }),
            store,
            vault,
        )
        app.reviewOutbox().put(ReviewAnswerRequest("e1", "i1", "hello", "2026-12-29T12:00:00Z"))
        app.reviewOutbox().put(ReviewAnswerRequest("e2", "i2", "water", "2026-12-29T12:01:00Z"))
        assertEquals(2, ReviewOutbox(store, "u1").all().size)

        app.deleteAccount("segredo")
        assertTrue(ReviewOutbox(store, "u1").all().isEmpty())
        assertTrue(store.keys("lesson.u1.").isEmpty())
        assertEquals("DELETE", transport.requests.single().method)
    }
}
