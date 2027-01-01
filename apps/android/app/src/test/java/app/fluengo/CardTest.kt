package app.fluengo

import app.fluengo.domain.StepRecord
import app.fluengo.data.accuracyPercent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CardTest {
    @Test fun firstTryOnly() {
        val skipped = StepRecord(skipped = true)
        assertNull(accuracyPercent(listOf(skipped)))
        assertEquals(50, accuracyPercent(listOf(skipped, StepRecord(solved = true), StepRecord(errors = 1, solved = true))))
    }
}
