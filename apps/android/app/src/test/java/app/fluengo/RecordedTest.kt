package app.fluengo

import app.fluengo.domain.recordedName
import app.fluengo.domain.recordedTimingsName
import org.junit.Assert.assertEquals
import org.junit.Test

class RecordedTest {
    /** Valores calculados pelo site; se mudarem, o app deixa de achar os arquivos. */
    @Test
    fun onomeDoArquivoEOMesmoDoSite() {
        assertEquals("784f82484d16f7fe.mp3", recordedName("Bom dia!", "Nora"))
        assertEquals("387386fd634c203f.mp3", recordedName("Olá"))
        assertEquals("51f3a34a320353c4.mp3", recordedName("Olá", "Lívia"))
        assertEquals("bea51337f46762ed.mp3", recordedName("Eu sou a Ana.", "narration"))
    }

    @Test
    fun osTemposFicamAoLaDoMesmoAudio() {
        assertEquals("784f82484d16f7fe.json", recordedTimingsName("Bom dia!", "Nora"))
        assertEquals("387386fd634c203f.json", recordedTimingsName("Olá"))
    }
}
