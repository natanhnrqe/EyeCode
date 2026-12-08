package com.eyecode.lessons.practice;

import com.eyecode.lessons.content.LessonPractice;
import com.eyecode.lessons.content.LessonInlineContent;
import com.eyecode.lessons.content.LessonInlineContentType;
import com.eyecode.lessons.content.LessonContentService;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PracticeValidatorTest {
    private final PracticeValidator validator = new PracticeValidator();
    private final LessonPractice practice = new LessonPractice("integer-score",
            List.of(new LessonInlineContent(LessonInlineContentType.TEXT, "Instrucao", null)), "class Main {}");

    @Test void acceptsTheRequiredDeclaration() {
        assertStatus(PracticeVerificationStatus.SUCCESS, source("int score = 100;"));
    }

    @Test void acceptsWhitespaceAndComments() {
        assertStatus(PracticeVerificationStatus.SUCCESS, source("""
                /* pontuação */
                int   score /* valor */ = 100 ;
                """));
    }

    @Test void rejectsWrongInitializer() {
        assertStatus(PracticeVerificationStatus.WRONG_INITIALIZER, source("int score = 99;"));
    }

    @Test void rejectsWrongType() {
        assertStatus(PracticeVerificationStatus.WRONG_TYPE, source("long score = 100;"));
    }

    @Test void rejectsWrongName() {
        assertStatus(PracticeVerificationStatus.WRONG_NAME, source("int points = 100;"));
    }

    @Test void rejectsMissingDeclaration() {
        assertStatus(PracticeVerificationStatus.MISSING_DECLARATION, source("String name = \"EyeCode\";"));
    }

    @Test void rejectsDeclarationOutsideMain() {
        assertStatus(PracticeVerificationStatus.INVALID_CONTEXT, """
                public class Main {
                    int score = 100;
                    public static void main(String[] args) { }
                }
                """);
    }

    @Test void rejectsMissingMainContext() {
        assertStatus(PracticeVerificationStatus.INVALID_CONTEXT, """
                public class Main {
                    void run() { int score = 100; }
                }
                """);
    }

    @Test void rejectsMalformedJava() {
        assertStatus(PracticeVerificationStatus.SYNTAX_ERROR, "package ;");
    }

    @Test void ignoresUnrelatedDeclarations() {
        assertStatus(PracticeVerificationStatus.WRONG_INITIALIZER, source("""
                int score = 99;
                int total = 100;
                """));
    }

    @Test void reportsSuccessThroughTheStructuredResult() {
        PracticeVerificationResult result = validator.verify(practice, source("int score = 100;"));
        assertTrue(result.successful());
        assertEquals("Correto. Você concluiu a tarefa: Instrucao", result.message());
    }

    @Test void verifiesTheFirstProgramByItsActualOutput() {
        LessonPractice message = new LessonContentService().load("java.fundamentals.first-program").steps().get(4).practice();
        assertEquals(PracticeVerificationStatus.RUN_REQUIRED, validator.verify(message, source("System.out.println(\"Olá, EyeCode!\");")).status());
        assertEquals(PracticeVerificationStatus.SUCCESS, validator.verifyOutput(message, "Olá, EyeCode!\n").status());
        assertEquals(PracticeVerificationStatus.WRONG_OUTPUT, validator.verifyOutput(message, "Olá, mundo!\n").status());
        assertEquals(PracticeVerificationStatus.MISSING_OUTPUT, validator.verifyOutput(message, "").status());
    }

    @Test void verifiesTheSecondProgramLineInSequence() {
        LessonPractice secondLine = new LessonContentService().load("java.fundamentals.first-program").steps().getLast().practice();
        PracticeVerificationResult success = validator.verifyOutput(secondLine, "Olá, EyeCode!\r\nMeu primeiro programa Java!\r\n");
        assertEquals(PracticeVerificationStatus.SUCCESS, success.status());
        assertTrue(success.message().contains("ordem"));
        assertEquals(PracticeVerificationStatus.MISSING_SECOND_OUTPUT, validator.verifyOutput(secondLine, "Olá, EyeCode!\n").status());
        assertEquals(PracticeVerificationStatus.WRONG_OUTPUT, validator.verifyOutput(secondLine, "Meu primeiro programa Java!\nOlá, EyeCode!\n").status());
    }

    private void assertStatus(PracticeVerificationStatus expected, String source) {
        assertEquals(expected, validator.verify(practice, source).status());
    }

    private static String source(String declaration) {
        return "public class Main {\n"
                + "    public static void main(String[] args) {\n"
                + "        " + declaration + "\n"
                + "    }\n"
                + "}\n";
    }

    @Test void verifiesTheNewFundamentalsPractices() {
        assertEquals(PracticeVerificationStatus.SUCCESS, validator.verify(practice("variables-declare-score"), source("int score = 10;")).status());
        assertEquals(PracticeVerificationStatus.SUCCESS, validator.verify(practice("variables-change-score"), source("int score = 10; score = 25;")).status());
        assertEquals(PracticeVerificationStatus.SUCCESS, validator.verify(practice("variables-print-score"), source("int score = 25; System.out.println(score);")).status());
        assertEquals(PracticeVerificationStatus.SUCCESS, validator.verify(practice("strings-text"), source("char letra = 'B'; String nome = \"Bia\"; System.out.println(nome);")).status());
        assertEquals(PracticeVerificationStatus.SUCCESS, validator.verify(practice("arithmetic-calculation"), source("int total = 8 + 2 - 3 * 4 / 2 % 3;")).status());
        assertEquals(PracticeVerificationStatus.SUCCESS, validator.verify(practice("assignment-update"), source("int pontos = 10; pontos += 10; pontos++; pontos -= 1; pontos--;")).status());
        assertEquals(PracticeVerificationStatus.SUCCESS, validator.verify(practice("comparison-logic"), source("int nota = 70; boolean ativo = true; boolean aprovado = nota >= 60 && ativo;")).status());
    }

    @Test void rejectsTheOperatorFalsePositivesFromTheAudit() {
        assertEquals(PracticeVerificationStatus.WRONG_INITIALIZER, validator.verify(practice("arithmetic-calculation"),
                source("int resultado = 40 + 8 - 3 * 4 / 2 % 3;")).status());
        assertEquals(PracticeVerificationStatus.WRONG_ASSIGNMENT, validator.verify(practice("assignment-update"),
                source("int pontos = 10; int outro = 1; outro += 10; outro++; outro -= 1; outro--;")).status());
        assertEquals(PracticeVerificationStatus.MISSING_COMPARISON, validator.verify(practice("comparison-logic"),
                source("boolean limite = 1 >= 2; boolean valor = true && false;")).status());
    }

    @Test void guidesPointsUpdatesInTheOrderOfTheExercise() {
        var update = practice("assignment-update");
        assertEquals(5, PracticeValidator.guideSteps(update).size());
        String outOfOrder = source("int pontos = 10; pontos++; pontos += 10; pontos -= 1; pontos--;");
        assertEquals(1, validator.completedGuideSteps(update, outOfOrder, null));
        assertEquals(PracticeVerificationStatus.WRONG_ASSIGNMENT, validator.verify(update, outOfOrder).status());
        assertEquals(3, validator.completedGuideSteps(update, source("int pontos = 10; pontos += 10; pontos++;"), null));
        String correct = source("int pontos = 10; pontos += 10; pontos++; pontos -= 1; pontos--;");
        assertEquals(5, validator.completedGuideSteps(update, correct, null));
        assertTrue(validator.verify(update, correct).successful());
    }

    @Test void marksDeclarationBeforeInitializerAndRevokesWhenTheTypeChanges() {
        assertEquals(1, validator.completedGuideSteps(practice, source("int score;"), null));
        assertEquals(1, validator.completedGuideSteps(practice, source("int score = 99;"), null));
        assertEquals(2, validator.completedGuideSteps(practice, source("int score = 100;"), null));
        assertEquals(0, validator.completedGuideSteps(practice, source("long score = 100L;"), null));
    }

    @Test void marksOutputStepsOnlyForACompleteMatchingRun() {
        var output = new LessonContentService().load("java.fundamentals.first-program").steps().getLast().practice();
        assertEquals(3, PracticeValidator.guideSteps(output).size());
        assertEquals(0, validator.completedGuideSteps(output, "", null));
        assertEquals(1, validator.completedGuideSteps(output, "", "Meu primeiro programa Java!\n"));
        assertEquals(2, validator.completedGuideSteps(output, "", "Olá, EyeCode!\n"));
        assertEquals(2, validator.completedGuideSteps(output, "", "Olá, EyeCode!\nMeu primeiro programa Java!\nOutra linha\n"));
        assertEquals(3, validator.completedGuideSteps(output, "", "Olá, EyeCode!\nMeu primeiro programa Java!\n"));
    }

    @Test void keepsFeedbackBoundToThePracticeThatWasValidated() {
        LessonContentService content = new LessonContentService();
        LessonPractice score = content.load("java.fundamentals.variables").steps().getFirst().practice();
        LessonPractice strings = content.load("java.fundamentals.strings").steps().stream().map(stage -> stage.practice())
                .filter(practice -> practice != null && practice.id().equals("strings-text")).findFirst().orElseThrow();
        LessonPractice firstProgram = content.load("java.fundamentals.first-program").steps().get(4).practice();

        PracticeVerificationResult scoreResult = validator.verify(score, source("int score = 10;"));
        PracticeVerificationResult stringsResult = validator.verify(strings, source("char letra = 'B'; String nome = \"Bia\"; System.out.println(nome);"));
        PracticeVerificationResult firstProgramResult = validator.verifyOutput(firstProgram, "Olá, EyeCode!\n");

        assertTrue(scoreResult.message().contains("score"));
        assertTrue(stringsResult.successful());
        assertTrue(stringsResult.message().contains("letra"));
        assertTrue(!stringsResult.message().contains("score") && !stringsResult.message().contains("100"));
        assertTrue(!firstProgramResult.message().contains("score") && !firstProgramResult.message().contains("100"));
    }

    private static LessonPractice practice(String id) {
        return new LessonPractice(id, List.of(new LessonInlineContent(LessonInlineContentType.TEXT, "Instrucao", null)), "class Main {}");
    }
}
