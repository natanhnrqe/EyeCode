package com.eyecode.ui.web;

import com.eyecode.lessons.catalog.ResourceLearningCatalog;
import com.eyecode.lessons.content.LessonContentService;
import com.eyecode.lessons.session.LessonSessionService;
import com.eyecode.lessons.practice.PracticeValidator;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class WebShellLessonsControllerTest {
    @Test void exposesTheObjectDesignRoadmapWithAnOptionalLoanChallenge() {
        var catalog = WebShellLessonsController.catalogPayload(new ResourceLearningCatalog());
        var java = maps(catalog.get("categories")).getFirst();
        var oop = maps(java.get("topics")).stream().filter(topic -> "java.object-oriented-programming".equals(topic.get("id")))
                .findFirst().orElseThrow();
        var lessons = maps(oop.get("lessons"));
        assertEquals(10, lessons.size());
        assertTrue(lessons.stream().allMatch(lesson -> Boolean.TRUE.equals(lesson.get("executable"))));
        var architecture = lessons.getLast();
        assertEquals("java.object-oriented-programming.dependency-rule", architecture.get("id"));
        assertEquals(List.of("SolicitarEmprestimo.java", "Ferramenta.java", "RegistroEmprestimos.java",
                        "RegistroEmMemoria.java", "Main.java", "RegistroComIdentificador.java"),
                maps(architecture.get("practiceFiles")).stream().map(file -> file.get("name")).toList());
        assertEquals("java/jdk/fundamentos/dependency-rule",
                maps(architecture.get("documentationReferences")).getFirst().get("id"));
        assertEquals(List.of("emprestimo-na-oficina"),
                maps(oop.get("challenges")).stream().map(item -> item.get("id")).toList());
    }

    @Test void linksTheRunnableArrayLessonsAndOptionalStockChallenge() {
        var payload = WebShellLessonsController.catalogPayload(new ResourceLearningCatalog());
        var java = maps(payload.get("categories")).getFirst();
        var arrays = maps(java.get("topics")).stream().filter(topic -> "java.arrays".equals(topic.get("id")))
                .findFirst().orElseThrow();
        var lessons = maps(arrays.get("lessons"));
        assertEquals(10, lessons.size());
        assertTrue(lessons.stream().allMatch(lesson -> Boolean.TRUE.equals(lesson.get("executable"))));
        assertEquals(List.of(Map.of("title", "Arrays em Java", "id", "java/jdk/fundamentos/arrays")),
                lessons.getFirst().get("documentationReferences"));
        assertEquals(List.of("estoque-por-corredores"), maps(arrays.get("challenges")).stream().map(item -> item.get("id")).toList());
    }

    @Test void serializesCategoriesTopicsAndLessonDescriptors() {
        Map<String, Object> payload = WebShellLessonsController.catalogPayload(new ResourceLearningCatalog());
        List<Map<String, Object>> categories = maps(payload.get("categories"));
        assertEquals(4, categories.size());
        Map<String, Object> java = categories.getFirst();
        assertEquals("java", java.get("id"));
        assertTrue(maps(java.get("topics")).stream().allMatch(topic -> "java".equals(topic.get("categoryId"))));
        assertTrue(maps(java.get("topics")).stream().anyMatch(topic -> "java.deep-dive".equals(topic.get("id"))));
        assertFalse(maps(java.get("topics")).stream().anyMatch(topic -> "algorithms.complexity".equals(topic.get("id"))));
        Map<String, Object> strings = maps(java.get("topics")).stream()
                .filter(topic -> "java.strings".equals(topic.get("id"))).findFirst().orElseThrow();
        Map<String, Object> lesson = maps(strings.get("lessons")).stream()
                .filter(item -> "java.strings.manipulation".equals(item.get("id"))).findFirst().orElseThrow();
        assertEquals("BEGINNER", lesson.get("difficulty"));
        assertTrue(((List<?>) lesson.get("concepts")).contains("strip()"));
        assertEquals(List.of(Map.of("title", "String", "id", "java/jdk/java.lang/string")), lesson.get("documentationReferences"));
        assertTrue(maps(strings.get("lessons")).stream().allMatch(entry -> Boolean.TRUE.equals(entry.get("executable"))));
        var topicChallenges = maps(strings.get("challenges"));
        assertEquals(1, topicChallenges.size());
        assertEquals("catalogo-do-clube", topicChallenges.getFirst().get("id"));
        assertEquals("Catálogo do clube de leitura", topicChallenges.getFirst().get("title"));
    }

    @Test void marksPrimitiveTypesAsExecutableWhenItsContentResourceExists() {
        Map<String, Object> payload = WebShellLessonsController.catalogPayload(new ResourceLearningCatalog());
        Map<String, Object> java = maps(payload.get("categories")).getFirst();
        Map<String, Object> fundamentals = maps(java.get("topics")).stream()
                .filter(topic -> "java.fundamentals".equals(topic.get("id"))).findFirst().orElseThrow();
        var topicChallenges = maps(fundamentals.get("challenges"));
        assertEquals(1, topicChallenges.size());
        assertEquals("painel-da-oficina", topicChallenges.getFirst().get("id"));
        assertEquals("Painel da oficina", topicChallenges.getFirst().get("title"));
        assertFalse(maps(fundamentals.get("lessons")).stream()
                .anyMatch(lesson -> "painel-da-oficina".equals(lesson.get("id"))));
        Map<String, Object> primitiveTypes = maps(fundamentals.get("lessons")).stream()
                .filter(lesson -> "java.fundamentals.variables.int".equals(lesson.get("id"))).findFirst().orElseThrow();

        assertEquals("Tipos Primitivos", primitiveTypes.get("title"));
        assertEquals(true, primitiveTypes.get("executable"));
        assertEquals("PRACTICE", primitiveTypes.get("kind"));
        Map<String, Object> howJavaWorks = maps(fundamentals.get("lessons")).stream()
                .filter(lesson -> "java.fundamentals.how-java-works".equals(lesson.get("id"))).findFirst().orElseThrow();
        assertEquals("PRACTICE", howJavaWorks.get("kind"));
        assertEquals("Como Java roda", howJavaWorks.get("title"));
        assertEquals(true, howJavaWorks.get("executable"));
        Map<String, Object> firstProgram = maps(fundamentals.get("lessons")).stream()
                .filter(lesson -> "java.fundamentals.first-program".equals(lesson.get("id"))).findFirst().orElseThrow();
        assertEquals("PRACTICE", firstProgram.get("kind"));
        assertEquals("Main.java", maps(firstProgram.get("practiceFiles")).getFirst().get("name"));
    }

    @Test void preservesSessionStepAndCompiledProgramInTheBridgePayload() {
        var sessions = new LessonSessionService(new LessonContentService());
        var started = sessions.start("java.fundamentals.variables.int");
        var snapshot = sessions.next(started.sessionId());
        Map<String, Object> payload = WebShellLessonsController.sessionPayload(snapshot);
        assertEquals(1, payload.get("currentStep"));
        assertEquals(0, payload.get("currentPresentation"));
        assertEquals(2, payload.get("totalPresentations"));
        assertEquals(2, ((List<?>) payload.get("presentationGuide")).size());
        assertEquals("int", payload.get("presentationId"));
        assertEquals("PRACTICE", payload.get("kind"));
        assertEquals(7, payload.get("totalSteps"));
        assertEquals("HEADING", ((Map<?, ?>) ((List<?>) payload.get("contentBlocks")).getFirst()).get("type"));
        Map<?, ?> annotation = (Map<?, ?>) payload.get("annotation");
        assertEquals("int", annotation.get("title"));
        assertEquals(4, ((Map<?, ?>) annotation.get("range")).get("startLineNumber"));
        Map<?, ?> program = (Map<?, ?>) payload.get("presentationProgram");
        assertTrue(((String) program.get("sourceCode")).contains("public static void main"));
        assertTrue(((String) program.get("targetCode")).contains("int age = 20;"));
        Map<?, ?> operation = (Map<?, ?>) ((List<?>) program.get("operations")).getFirst();
        assertEquals("TYPE_TEXT", operation.get("type"));
        assertEquals("int age = 20;", operation.get("text"));
        assertEquals("        ", operation.get("prefix"));
        assertEquals("\n", operation.get("suffix"));
        assertEquals("FORWARD", payload.get("navigationDirection"));
    }

    @Test void serializesTheReverseProgramForBackNavigation() {
        var sessions = new LessonSessionService(new LessonContentService());
        var started = sessions.start("java.fundamentals.comparison");
        sessions.next(started.sessionId());
        sessions.next(started.sessionId());
        Map<String, Object> payload = WebShellLessonsController.sessionPayload(sessions.previous(started.sessionId()));

        assertEquals("BACKWARD", payload.get("navigationDirection"));
        Map<?, ?> program = (Map<?, ?>) payload.get("presentationProgram");
        assertTrue(((String) program.get("sourceCode")).contains("boolean possuiIngresso"));
        assertTrue(!((String) program.get("targetCode")).contains("boolean possuiIngresso"));
        assertEquals("DELETE_TEXT", ((Map<?, ?>) ((List<?>) program.get("operations")).getFirst()).get("type"));
    }

    @Test void serializesAnAnimatedGenericReplacementForIndependentExamples() {
        var sessions = new LessonSessionService(new LessonContentService());
        var started = sessions.start("java.fundamentals.arithmetic");
        Map<String, Object> payload = WebShellLessonsController.sessionPayload(sessions.next(started.sessionId()));

        Map<?, ?> program = (Map<?, ?>) payload.get("presentationProgram");
        assertEquals("FORWARD", payload.get("navigationDirection"));
        assertEquals("REPLACE_TEXT", ((Map<?, ?>) ((List<?>) program.get("operations")).getFirst()).get("type"));
    }

    @Test void serializesLessonWorkspaceBeforeTheStepPracticeBegins() {
        var snapshot = new LessonSessionService(new LessonContentService()).start("java.fundamentals.variables.int");
        Map<String, Object> payload = WebShellLessonsController.sessionPayload(snapshot);

        assertFalse(payload.containsKey("practice"));
        Map<String, Object> workspace = map(payload.get("workspace"));
        assertEquals("tipos-primitivos", workspace.get("entryFileId"));
        assertEquals("Main.java", maps(workspace.get("files")).getFirst().get("name"));
    }

    @Test void serializesTheInheritanceDemoFilesAndShowsTheExerciseInItsOwnWorkspace() {
        var sessions = new LessonSessionService(new LessonContentService());
        var started = sessions.start("java.object-oriented-programming.inheritance");
        var baseExample = WebShellLessonsController.sessionPayload(started);
        var workspace = map(baseExample.get("workspace"));
        assertEquals("main", workspace.get("entryFileId"));
        assertEquals("Main", workspace.get("mainClass"));
        assertEquals(List.of("Main.java", "Etiqueta.java", "EtiquetaDeKit.java"),
                maps(workspace.get("files")).stream().map(file -> file.get("name")).toList());
        assertEquals(List.of("etiqueta", "etiqueta"),
                maps(baseExample.get("commands")).stream().map(command -> command.get("fileId")).toList());

        var subclassExample = WebShellLessonsController.sessionPayload(sessions.next(started.sessionId()));
        assertEquals(List.of("etiqueta-de-kit", "etiqueta-de-kit"),
                maps(subclassExample.get("commands")).stream().map(command -> command.get("fileId")).toList());
        assertTrue(((String) subclassExample.get("canonicalCode")).contains("new EtiquetaDeKit("));

        var exercise = WebShellLessonsController.sessionPayload(sessions.next(started.sessionId()));
        var practice = map(exercise.get("practice"));
        assertEquals("placa-de-oficina", practice.get("entryFileId"));
        assertEquals("Main", practice.get("mainClass"));
        var files = maps(practice.get("files"));
        assertEquals(List.of("PlacaDeOficina.java", "Main.java", "Placa.java"),
                files.stream().map(file -> file.get("name")).toList());
        assertEquals(List.of(false, true, true), files.stream().map(file -> file.get("readOnly")).toList());
    }

    @Test void serializesTheorySessionPayloadWithoutCommandsOrPractice() {
        var sessions = new LessonSessionService(new LessonContentService());
        var snapshot = sessions.start("java.fundamentals.jvm-jre-jdk");
        Map<String, Object> payload = WebShellLessonsController.sessionPayload(snapshot);
        assertEquals("THEORY", payload.get("kind"));
        assertEquals(List.of(), payload.get("commands"));
        assertFalse(payload.containsKey("practice"));
        assertFalse(payload.toString().contains("<script"));
        assertTrue(maps(payload.get("contentBlocks")).stream().anyMatch(block -> block.containsKey("inlineContent")));
    }

    @Test void serializesTheActivePracticeContract() {
        var sessions = new LessonSessionService(new LessonContentService());
        var started = sessions.start("java.fundamentals.variables.int");
        sessions.next(started.sessionId());
        sessions.next(started.sessionId());
        var practice = sessions.next(started.sessionId());

        Map<String, Object> payload = WebShellLessonsController.sessionPayload(practice);
        assertEquals("PRACTICE", payload.get("phase"));
        assertEquals(false, payload.get("practiceCompleted"));
        @SuppressWarnings("unchecked")
        Map<String, Object> practicePayload = (Map<String, Object>) payload.get("practice");
        assertEquals("integer-score", practicePayload.get("id"));
        assertEquals(2, ((List<?>) practicePayload.get("guideSteps")).size());
        assertEquals("Crie uma variável `int` chamada `score` com valor `100` dentro do método `main`.",
                practicePayload.get("instructionMarkdown"));
        List<Map<String, Object>> instruction = maps(practicePayload.get("instruction"));
        assertEquals(List.of("TEXT", "CODE", "TEXT", "CODE", "TEXT", "CODE", "TEXT", "CODE", "TEXT"),
                instruction.stream().map(part -> part.get("type")).toList());
        assertEquals(List.of("int", "score", "100", "main"), List.of(instruction.get(1).get("text"),
                instruction.get(3).get("text"), instruction.get(5).get("text"), instruction.get(7).get("text")));
        Map<String, Object> file = maps(practicePayload.get("files")).getFirst();
        assertEquals("tipos-primitivos", file.get("id"));
        assertEquals("Main.java", file.get("name"));
        assertEquals("java", file.get("language"));
        assertEquals("public class Main {\n\n    public static void main(String[] args) {\n\n    }\n}\n", file.get("starterCode"));
        assertEquals("tipos-primitivos", practicePayload.get("entryFileId"));
    }

    @Test void verifiesSubmittedPracticeSourceAndReturnsAuthoritativeSession() {
        PracticeSession practice = practiceSession();
        Map<String, Object> failed = WebShellLessonsController.verifyPayload(practice.service(), new PracticeValidator(),
                practice.sessionId(), "integer-score", source("int score = 99;"));
        Map<?, ?> failure = (Map<?, ?>) failed.get("verification");
        Map<?, ?> failedSession = (Map<?, ?>) failed.get("session");
        assertEquals("WRONG_INITIALIZER", failure.get("status"));
        assertEquals("Revise o valor inicial pedido para a variável.", failure.get("message"));
        assertEquals(false, failedSession.get("practiceCompleted"));

        Map<String, Object> succeeded = WebShellLessonsController.verifyPayload(practice.service(), new PracticeValidator(),
                practice.sessionId(), "integer-score", source("int score = 100;"));
        Map<?, ?> success = (Map<?, ?>) succeeded.get("verification");
        Map<?, ?> successfulSession = (Map<?, ?>) succeeded.get("session");
        assertEquals("SUCCESS", success.get("status"));
        assertEquals(true, successfulSession.get("practiceCompleted"));
        assertEquals("PRACTICE", successfulSession.get("phase"));
        assertEquals(true, successfulSession.get("canNext"));
    }

    @Test void rejectsWrongPracticeAndVerificationOutsidePractice() {
        PracticeSession practice = practiceSession();
        assertThrows(IllegalArgumentException.class, () -> WebShellLessonsController.verifyPayload(practice.service(),
                new PracticeValidator(), practice.sessionId(), "other-practice", source("int score = 100;")));

        LessonSessionService beforePractice = new LessonSessionService(new LessonContentService());
        String sessionId = beforePractice.start("java.fundamentals.variables.int").sessionId();
        assertThrows(IllegalStateException.class, () -> WebShellLessonsController.verifyPayload(beforePractice,
                new PracticeValidator(), sessionId, "integer-score", source("int score = 100;")));
    }

    private static PracticeSession practiceSession() {
        LessonSessionService sessions = new LessonSessionService(new LessonContentService());
        var first = sessions.start("java.fundamentals.variables.int");
        sessions.next(first.sessionId());
        sessions.next(first.sessionId());
        sessions.next(first.sessionId());
        return new PracticeSession(sessions, first.sessionId());
    }

    private static String source(String declaration) {
        return "public class Main {\n    public static void main(String[] args) {\n        "
                + declaration + "\n    }\n}\n";
    }

    private record PracticeSession(LessonSessionService service, String sessionId) {
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> maps(Object value) { return (List<Map<String, Object>>) value; }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object value) { return (Map<String, Object>) value; }
}
