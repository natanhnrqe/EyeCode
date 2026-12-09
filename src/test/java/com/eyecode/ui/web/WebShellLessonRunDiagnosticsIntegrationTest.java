package com.eyecode.ui.web;

import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class WebShellLessonRunDiagnosticsIntegrationTest {

    private static final String TYPE_MISMATCH = """
            public class Main {
                public static void main(String[] args) {
                    int idade = "vinte";
                    System.out.println(idade);
                }
            }
            """;

    private static final String DIVISION_BY_ZERO = """
            public class Main {
                public static void main(String[] args) {
                    int total = 10;
                    int resultado = total / 0;
                    System.out.println(resultado);
                }
            }
            """;

    private static final String VALID = """
            public class Main {
                public static void main(String[] args) {
                    int total = 10;
                    System.out.println(total);
                }
            }
            """;

    @Test
    void failedLessonCompilationPublishesRealDiagnosticsWithEducation() throws Exception {
        CapturingSurface surface = new CapturingSurface();
        WebShellWorkspaceRuntime controller = WebShellWorkspaceComposition.create(
                surface, target -> { }, WebShellNativeUi.unavailable());
        try {
            surface.handler("run", "run").handle(request("run-1", TYPE_MISMATCH));
            assertTrue(surface.lessonRunLatch.await(30, TimeUnit.SECONDS));
            List<Map<String, Object>> diagnostics = surface.lessonRunEvents.get(0);
            assertEquals(1, diagnostics.size());
            Map<String, Object> diagnostic = diagnostics.get(0);
            assertEquals("lesson://fundamentals/s1/main", diagnostic.get("uri"));
            assertEquals("ERROR", diagnostic.get("severity"));
            assertEquals(3, diagnostic.get("startLine"));
            assertTrue(String.valueOf(diagnostic.get("message")).contains("incompatible types"));
            Map<String, Object> education = (Map<String, Object>) diagnostic.get("education");
            assertNotNull(education);
            assertEquals("Tipos incompatíveis", education.get("title"));
        } finally {
            controller.close();
        }
    }

    @Test
    void missingSemicolonReachesTheProblemsFlowWithItsEducation() throws Exception {
        CapturingSurface surface = new CapturingSurface();
        WebShellWorkspaceRuntime controller = WebShellWorkspaceComposition.create(
                surface, target -> { }, WebShellNativeUi.unavailable());
        try {
            String source = """
                    public class Main {
                        public static void main(String[] args) {
                            int total = 10
                            System.out.println(total);
                        }
                    }
                    """;
            surface.handler("run", "run").handle(request("run-2", source));
            assertTrue(surface.lessonRunLatch.await(30, TimeUnit.SECONDS));
            Map<String, Object> diagnostic = surface.lessonRunEvents.get(0).get(0);
            assertEquals(3, diagnostic.get("startLine"));
            Map<String, Object> education = (Map<String, Object>) diagnostic.get("education");
            assertEquals("Falta o ponto e vírgula", education.get("title"));
        } finally {
            controller.close();
        }
    }

    @Test
    void runtimeExceptionFromTheTraceIsAssociatedWithTheRealLineAndExplained() throws Exception {
        CapturingSurface surface = new CapturingSurface();
        WebShellWorkspaceRuntime controller = WebShellWorkspaceComposition.create(
                surface, target -> { }, WebShellNativeUi.unavailable());
        try {
            WebShellEnvelope started = surface.handler("run", "trace").handle(request("trace-1", DIVISION_BY_ZERO));
            assertEquals(Boolean.TRUE, started.payload().get("started"));
            assertTrue(surface.traceLatch.await(60, TimeUnit.SECONDS));
            assertEquals("RUNTIME_ERROR", surface.traceEvent.get().payload().get("status"));
            assertEquals(4, surface.traceEvent.get().payload().get("runtimeErrorLine"));

            assertTrue(surface.lessonRunLatch.await(10, TimeUnit.SECONDS));
            Map<String, Object> diagnostic = surface.lessonRunEvents.get(0).get(0);
            assertEquals("lesson://fundamentals/s1/main", diagnostic.get("uri"));
            assertEquals(4, diagnostic.get("startLine"));
            assertTrue(String.valueOf(diagnostic.get("message")).contains("ArithmeticException"));
            Map<String, Object> education = (Map<String, Object>) diagnostic.get("education");
            assertEquals("Divisão por zero", education.get("title"));
        } finally {
            controller.close();
        }
    }

    @Test
    void successfulLessonRunDoesNotPublishRunDiagnostics() throws Exception {
        CapturingSurface surface = new CapturingSurface();
        WebShellWorkspaceRuntime controller = WebShellWorkspaceComposition.create(
                surface, target -> { }, WebShellNativeUi.unavailable());
        try {
            surface.handler("run", "run").handle(request("run-3", VALID));
            assertTrue(surface.finishedLatch.await(30, TimeUnit.SECONDS));
            assertEquals(0, surface.lessonRunEvents.size());
        } finally {
            controller.close();
        }
    }

    @Test
    void verifiesOutputFromTheSamePracticeAndSource() throws Exception {
        CapturingSurface surface = new CapturingSurface();
        WebShellWorkspaceRuntime controller = WebShellWorkspaceComposition.create(
                surface, target -> { }, WebShellNativeUi.unavailable());
        try {
            var started = lessonRequest(surface, "session/start",
                    Map.of("lessonId", "java.fundamentals.how-java-works"));
            assertEquals(true, started.payload().get("canRunExample"));
            String sessionId = (String) started.payload().get("sessionId");
            var nextExample = lessonRequest(surface, "session/next", Map.of("sessionId", sessionId));
            assertEquals("outra-linha", nextExample.payload().get("presentationId"));
            assertEquals(true, nextExample.payload().get("canRunExample"));
            var repair = lessonRequest(surface, "session/next", Map.of("sessionId", sessionId));
            assertEquals("PRACTICE", repair.payload().get("phase"));
            String source = """
                    public class Main {
                        public static void main(String[] args) {
                            String mensagem = "Olá, mundo!";
                            System.out.println(mensagem);
                        }
                    }
                    """;
            var attempt = practiceAttempt(sessionId, "repair-first-run", source);
            assertEquals("RUN_REQUIRED", verificationStatus(surface, attempt));
            assertEquals(0, lessonRequest(surface, "session/practiceGuide", attempt).payload().get("completedSteps"));

            var run = WebShellEnvelope.request("run", "run", "pilot-run", attempt);
            assertEquals(true, surface.handler("run", "run").handle(run).payload().get("started"));
            assertTrue(surface.finishedLatch.await(30, TimeUnit.SECONDS));
            assertEquals(2, lessonRequest(surface, "session/practiceGuide", attempt).payload().get("completedSteps"));
            assertEquals("SUCCESS", verificationStatus(surface, attempt));

            var edited = practiceAttempt(sessionId, "repair-first-run", source.replace("mundo", "turma"));
            assertEquals(0, lessonRequest(surface, "session/practiceGuide", edited).payload().get("completedSteps"));
            assertEquals("RUN_REQUIRED", verificationStatus(surface, edited));
            assertEquals("SUCCESS", verificationStatus(surface, attempt));
            var make = lessonRequest(surface, "session/next", Map.of("sessionId", sessionId));
            assertEquals("PRACTICE", make.payload().get("phase"));
            assertEquals("RUN_REQUIRED", verificationStatus(surface, practiceAttempt(sessionId, "make-first-run", source)));
        } finally {
            controller.close();
        }
    }

    @Test
    void runsTheSameGroupsCalculationWithAllPublishedCases() throws Exception {
        CapturingSurface surface = new CapturingSurface();
        WebShellWorkspaceRuntime controller = WebShellWorkspaceComposition.create(
                surface, target -> { }, WebShellNativeUi.unavailable());
        try {
            var session = lessonRequest(surface, "session/start", Map.of("lessonId", "java.fundamentals.arithmetic"));
            String sessionId = (String) session.payload().get("sessionId");
            for (int index = 0; index < 4; index++) {
                session = lessonRequest(surface, "session/next", Map.of("sessionId", sessionId));
            }
            assertEquals("PRACTICE", session.payload().get("phase"));
            assertEquals("SUCCESS", verificationStatus(surface, practiceAttempt(sessionId, "arithmetic-calculation",
                    "public class Main { public static void main(String[] args) { int total = 8 + 2 - 3 * 4 / 2 % 3; } }")));
            var practice = (Map<?, ?>) lessonRequest(surface, "session/next", Map.of("sessionId", sessionId)).payload().get("practice");
            assertEquals("grupos-e-sobras", practice.get("id"));
            assertEquals("CasosGrupos", practice.get("mainClass"));
            var files = (List<?>) practice.get("files");
            assertEquals(2, files.size());
            var editable = (Map<?, ?>) files.getFirst();
            var cases = (Map<?, ?>) files.getLast();
            assertEquals(true, cases.get("readOnly"));
            String source = ((String) editable.get("starterCode"))
                    .replace("grupos = 0", "grupos = participantes / capacidade")
                    .replace("sobras = 0", "sobras = participantes % capacidade");
            Map<String, Object> attempt = Map.of(
                    "context", "lesson", "sessionId", sessionId, "practiceId", practice.get("id"), "source", source,
                    "lessonWorkspace", Map.of("mainClass", practice.get("mainClass"), "files", List.of(
                            Map.of("name", editable.get("name"), "source", source),
                            Map.of("name", cases.get("name"), "source", cases.get("starterCode")))));

            var run = WebShellEnvelope.request("run", "run", "fundamentals-groups", attempt);
            assertEquals(true, surface.handler("run", "run").handle(run).payload().get("started"));
            assertTrue(surface.finishedLatch.await(30, TimeUnit.SECONDS));
            assertEquals("SUCCESS", verificationStatus(surface, attempt));
            assertEquals(4, lessonRequest(surface, "session/practiceGuide", attempt).payload().get("completedSteps"));
        } finally {
            controller.close();
        }
    }

    @Test
    void verifiesAccentsEmojiAndAnEmptyFieldThroughTheLessonRuntime() throws Exception {
        var surface = new CapturingSurface();
        var controller = WebShellWorkspaceComposition.create(surface, target -> { }, WebShellNativeUi.unavailable());
        try {
            var session = lessonRequest(surface, "session/start", Map.of("lessonId", "java.strings.encoding"));
            String sessionId = (String) session.payload().get("sessionId");
            for (int index = 0; index < 3; index++) {
                assertEquals(true, session.payload().get("canRunExample"));
                session = lessonRequest(surface, "session/next", Map.of("sessionId", sessionId));
            }
            assertEquals("PRACTICE", session.payload().get("phase"));
            var practice = (Map<?, ?>) session.payload().get("practice");
            assertEquals("ler-e-escrever-utf8", practice.get("id"));
            var file = (Map<?, ?>) ((List<?>) practice.get("files")).getFirst();
            String source = ((String) file.get("starterCode"))
                    .replace("new byte[0]", "original.getBytes(StandardCharsets.UTF_8)")
                    .replace("String lido = \"\";", "String lido = new String(dados, StandardCharsets.UTF_8);");
            var attempt = practiceAttempt(sessionId, "ler-e-escrever-utf8", source);
            assertEquals("RUN_REQUIRED", verificationStatus(surface, attempt));
            var run = WebShellEnvelope.request("run", "run", "strings-utf8", attempt);
            assertEquals(true, surface.handler("run", "run").handle(run).payload().get("started"));
            assertTrue(surface.finishedLatch.await(30, TimeUnit.SECONDS));
            assertEquals("SUCCESS", verificationStatus(surface, attempt));
            assertEquals(5, lessonRequest(surface, "session/practiceGuide", attempt).payload().get("completedSteps"));
        } finally {
            controller.close();
        }
    }

    @Test
    void verifiesJaggedMatrixTotalsThroughTheLessonRuntime() throws Exception {
        var surface = new CapturingSurface();
        var controller = WebShellWorkspaceComposition.create(surface, target -> { }, WebShellNativeUi.unavailable());
        try {
            var session = lessonRequest(surface, "session/start", Map.of("lessonId", "java.arrays.matrices"));
            String sessionId = (String) session.payload().get("sessionId");
            for (int index = 0; index < 3; index++) {
                assertEquals(true, session.payload().get("canRunExample"));
                session = lessonRequest(surface, "session/next", Map.of("sessionId", sessionId));
            }
            assertEquals("PRACTICE", session.payload().get("phase"));
            var practice = (Map<?, ?>) session.payload().get("practice");
            assertEquals("somar-corredores", practice.get("id"));
            var file = (Map<?, ?>) ((List<?>) practice.get("files")).getFirst();
            String source = ((String) file.get("starterCode")).replace("return new int[estoque.length];", """
                    int[] totais = new int[estoque.length];
                    for (int linha = 0; linha < estoque.length; linha++) {
                        for (int caixas : estoque[linha]) totais[linha] += caixas;
                    }
                    return totais;
                    """);
            var attempt = practiceAttempt(sessionId, "somar-corredores", source);
            assertEquals("RUN_REQUIRED", verificationStatus(surface, attempt));
            var run = WebShellEnvelope.request("run", "run", "arrays-jagged-matrix", attempt);
            assertEquals(true, surface.handler("run", "run").handle(run).payload().get("started"));
            assertTrue(surface.finishedLatch.await(30, TimeUnit.SECONDS));
            assertEquals("SUCCESS", verificationStatus(surface, attempt));
            assertEquals(4, lessonRequest(surface, "session/practiceGuide", attempt).payload().get("completedSteps"));
            var next = lessonRequest(surface, "session/next", Map.of("sessionId", sessionId));
            assertEquals("conferir-matrizes", ((Map<?, ?>) next.payload().get("practice")).get("id"));
        } finally {
            controller.close();
        }
    }

    @Test
    void verifiesTheLoanUseCaseWithTwoAdaptersThroughTheLessonRuntime() throws Exception {
        var surface = new CapturingSurface();
        var controller = WebShellWorkspaceComposition.create(surface, target -> { }, WebShellNativeUi.unavailable());
        try {
            var session = lessonRequest(surface, "session/start", Map.of("lessonId", "java.object-oriented-programming.dependency-rule"));
            String sessionId = (String) session.payload().get("sessionId");
            for (int index = 0; index < 2; index++) {
                assertEquals(true, session.payload().get("canRunExample"));
                session = lessonRequest(surface, "session/next", Map.of("sessionId", sessionId));
            }
            assertEquals("PRACTICE", session.payload().get("phase"));
            var practice = (Map<?, ?>) session.payload().get("practice");
            assertEquals("configurar-fluxo-de-emprestimo", practice.get("id"));
            assertEquals("oficina.Main", practice.get("mainClass"));
            var files = ((List<?>) practice.get("files")).stream().map(Map.class::cast).toList();
            assertEquals("SolicitarEmprestimo.java", files.getFirst().get("name"));
            String source = ((String) files.getFirst().get("starterCode")).replace("return false;", """
                    if (dias < 1 || dias > 7) return false;
                    if (!ferramenta.emprestar()) return false;
                    registro.registrar(ferramenta.codigo(), dias);
                    return true;
                    """);
            var attempt = practiceAttempt(sessionId, "configurar-fluxo-de-emprestimo", source);
            attempt.put("lessonWorkspace", Map.of("mainClass", practice.get("mainClass"), "files",
                    files.stream().map(file -> Map.of(
                            "name", file.get("name"),
                            "source", "main".equals(file.get("id")) ? source : file.get("starterCode"),
                            "uri", "lesson://oop/" + sessionId + "/" + file.get("id"))).toList()));
            assertEquals("RUN_REQUIRED", verificationStatus(surface, attempt));
            var run = WebShellEnvelope.request("run", "run", "oop-two-adapters", attempt);
            assertEquals(true, surface.handler("run", "run").handle(run).payload().get("started"));
            assertTrue(surface.finishedLatch.await(30, TimeUnit.SECONDS));
            assertEquals("SUCCESS", verificationStatus(surface, attempt));
            assertEquals(6, lessonRequest(surface, "session/practiceGuide", attempt).payload().get("completedSteps"));
        } finally {
            controller.close();
        }
    }

    private static Map<String, Object> practiceAttempt(String sessionId, String practiceId, String source) {
        var payload = new LinkedHashMap<>(request("snapshot", source).payload());
        payload.put("sessionId", sessionId);
        payload.put("practiceId", practiceId);
        payload.put("source", source);
        return payload;
    }

    private static String verificationStatus(CapturingSurface surface, Map<String, Object> attempt) {
        var response = lessonRequest(surface, "session/verify", attempt);
        assertEquals(null, response.error());
        return (String) ((Map<?, ?>) response.payload().get("verification")).get("status");
    }

    private static WebShellEnvelope lessonRequest(CapturingSurface surface, String name, Map<String, Object> payload) {
        return surface.handler("lessons", name).handle(WebShellEnvelope.request("lessons", name, name, payload));
    }

    private static WebShellEnvelope request(String requestId, String source) {
        return WebShellEnvelope.request("run", "run", requestId, Map.of(
                "context", "lesson",
                "lessonWorkspace", Map.of(
                        "files", List.of(Map.of(
                                "name", "Main.java",
                                "source", source,
                                "uri", "lesson://fundamentals/s1/main")),
                        "mainClass", "Main")));
    }

    private static final class CapturingSurface implements WebShellSurface {
        private final Map<String, WebShellMessageHandler> handlers = new java.util.concurrent.ConcurrentHashMap<>();
        private final CopyOnWriteArrayList<List<Map<String, Object>>> lessonRunEvents = new CopyOnWriteArrayList<>();
        private final CountDownLatch lessonRunLatch = new CountDownLatch(1);
        private final AtomicReference<WebShellEnvelope> traceEvent = new AtomicReference<>();
        private final CountDownLatch traceLatch = new CountDownLatch(1);
        private final CountDownLatch finishedLatch = new CountDownLatch(1);

        @Override
        public void send(WebShellEnvelope message) {
            if (message == null || message.kind() != WebShellEnvelope.Kind.EVENT) return;
            if ("run".equals(message.channel()) && "trace".equals(message.name())) {
                traceEvent.set(message);
                traceLatch.countDown();
            }
            if ("diagnostics".equals(message.channel()) && "lessonRun".equals(message.name())) {
                lessonRunEvents.add((List<Map<String, Object>>) message.payload().get("diagnostics"));
                lessonRunLatch.countDown();
            }
            if ("run".equals(message.channel()) && "state".equals(message.name())) {
                if ("IDLE".equals(message.payload().get("phase"))
                        && Boolean.TRUE.equals(message.payload().get("finished"))
                        && !Boolean.TRUE.equals(message.payload().get("running"))) {
                    finishedLatch.countDown();
                }
            }
        }

        @Override
        public void registerHandler(String channel, String name, WebShellMessageHandler handler) {
            handlers.put(channel + "/" + name, handler);
        }

        private WebShellMessageHandler handler(String channel, String name) {
            return handlers.get(channel + "/" + name);
        }
    }
}
