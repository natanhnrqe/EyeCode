package com.eyecode.ui.web;

import com.eyecode.challenge.ChallengeTestRun;
import com.eyecode.challenge.ChallengeWorkspaceService;

import java.util.LinkedHashMap;
import java.util.Map;

public final class WebShellChallengesController {
    private final WebShellSurface surface;
    private final ChallengeWorkspaceService challenges;
    private final WebShellChallengeCatalog catalog = new WebShellChallengeCatalog();
    private volatile boolean disposed;
    private ActiveRun activeRun;

    private record ActiveRun(String id, Thread worker) {}

    WebShellChallengesController(WebShellSurface surface, ChallengeWorkspaceService challenges) {
        this.surface = surface;
        this.challenges = challenges;
        register("ensure", this::ensure);
        register("state", this::state);
        register("catalog", this::listCatalog);
        register("reset", this::reset);
        register("run", this::run);
        register("stop", this::stop);
    }

    public synchronized void dispose() {
        disposed = true;
        if (activeRun != null) activeRun.worker().interrupt();
    }

    private void register(String operation, WebShellMessageHandler handler) {
        surface.registerHandler("challenges", operation, message -> {
            if (disposed) {
                return message.error(new WebShellError("CHALLENGES_UNAVAILABLE",
                        "Challenges are no longer available", true));
            }
            return handler.handle(message);
        });
    }

    private WebShellEnvelope ensure(WebShellEnvelope message) {
        String id = text(message.payload(), "id");
        if (id.isBlank()) {
            return message.error(new WebShellError("INVALID_CHALLENGE_REQUEST",
                    "Challenges require an id", true));
        }
        try {
            Map<String, Object> definition = catalog.challenge(id);
            ChallengeWorkspaceService.EnsureResult result = challenges.ensure(id);
            return message.response(Map.of(
                    "path", result.path().toString(),
                    "mainFilePath", challenges.mainFilePath(id),
                    "fresh", result.fresh(),
                    "challenge", definition,
                    "javaRelease", ChallengeWorkspaceService.JAVA_RELEASE,
                    "tests", challenges.testDefinitions(id).stream().map(test -> testPayload(id, test)).toList()));
        } catch (RuntimeException exception) {
            return message.error(new WebShellError("INVALID_CHALLENGE_REQUEST",
                    exception.getMessage() == null ? "Challenge workspace failed" : exception.getMessage(), true));
        }
    }

    private Map<String, Object> testPayload(String challengeId, ChallengeTestRun.TestDefinition test) {
        String method = test.id().substring(test.id().lastIndexOf('#') + 1);
        Map<String, Object> step = catalog.step(challengeId, method);
        String name = step.get("title") instanceof String title ? title : test.name();
        Map<String, Object> payload = new LinkedHashMap<>(Map.of("id", test.id(), "name", name,
                "input", test.input(), "expectedOutput", test.expectedOutput()));
        if (step.get("instruction") instanceof String instruction) payload.put("instruction", instruction);
        return payload;
    }

    private WebShellEnvelope state(WebShellEnvelope message) {
        String id = text(message.payload(), "id");
        if (id.isBlank()) {
            return message.error(new WebShellError("INVALID_CHALLENGE_REQUEST",
                    "Challenges require an id", true));
        }
        try {
            return message.response(Map.of("exists", challenges.exists(id), "completed", challenges.completed(id)));
        } catch (RuntimeException exception) {
            return message.error(new WebShellError("INVALID_CHALLENGE_REQUEST",
                    exception.getMessage() == null ? "Challenge workspace failed" : exception.getMessage(), true));
        }
    }

    private WebShellEnvelope listCatalog(WebShellEnvelope message) {
        Map<String, Object> response = new LinkedHashMap<>(catalog.overview());
        response.put("started", catalog.ids().stream().filter(challenges::exists).toList());
        response.put("completed", catalog.ids().stream().filter(challenges::completed).toList());
        return message.response(response);
    }

    private synchronized WebShellEnvelope reset(WebShellEnvelope message) {
        String id = text(message.payload(), "id");
        if (id.isBlank()) {
            return message.error(new WebShellError("INVALID_CHALLENGE_REQUEST",
                    "Challenges require an id", true));
        }
        if (activeRun != null && activeRun.id().equals(id)) {
            return message.error(busyError());
        }
        try {
            challenges.reset(id);
            return message.response(Map.of("reset", true));
        } catch (RuntimeException exception) {
            return message.error(new WebShellError("INVALID_CHALLENGE_REQUEST",
                    exception.getMessage() == null ? "Challenge workspace failed" : exception.getMessage(), true));
        }
    }

    private synchronized WebShellEnvelope run(WebShellEnvelope message) {
        String id = text(message.payload(), "id");
        if (id.isBlank()) {
            return message.error(new WebShellError("INVALID_CHALLENGE_REQUEST",
                    "Challenges require an id", true));
        }
        if (activeRun != null) return message.error(busyError());
        try {
            catalog.challenge(id);
        } catch (IllegalArgumentException exception) {
            return message.error(new WebShellError("INVALID_CHALLENGE_REQUEST", exception.getMessage(), true));
        }
        Thread worker = Thread.ofVirtual().name("eyecode-challenge-tests").unstarted(() -> execute(message, id));
        activeRun = new ActiveRun(id, worker);
        worker.start();
        return null;
    }

    private synchronized WebShellEnvelope stop(WebShellEnvelope message) {
        boolean stopped = activeRun != null && activeRun.id().equals(text(message.payload(), "id"));
        if (stopped) activeRun.worker().interrupt();
        return message.response(Map.of("stopped", stopped));
    }

    private void execute(WebShellEnvelope message, String id) {
        WebShellEnvelope response;
        try {
            response = message.response(runPayload(challenges.runTests(id)));
        } catch (RuntimeException exception) {
            response = message.error(new WebShellError("CHALLENGE_TESTS_FAILED",
                    exception.getMessage() == null ? "Não foi possível executar os testes." : exception.getMessage(), true));
        }
        Thread.interrupted();
        finish(response);
    }

    private synchronized void finish(WebShellEnvelope response) {
        activeRun = null;
        if (!disposed) surface.send(response);
    }

    private static WebShellError busyError() {
        return new WebShellError("CHALLENGE_BUSY", "Aguarde a execução dos testes terminar.", true);
    }

    private static Map<String, Object> runPayload(ChallengeTestRun result) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("message", result.message());
        response.put("output", result.output());
        response.put("durationMillis", result.durationMillis());
        response.put("exitCode", result.exitCode());
        response.put("stopped", result.stopped());
        result.tests().stream().filter(test -> !test.id().contains("#")).findFirst()
                .ifPresent(test -> response.put("errorMessage", test.errorMessage()));
        response.put("tests", result.tests().stream().filter(test -> test.id().contains("#")).map(test -> Map.of(
                "id", test.id(), "name", test.name(), "status", test.status(),
                "errorMessage", test.errorMessage(), "stackTrace", test.stackTrace())).toList());
        return response;
    }

    private static String text(Map<String, Object> payload, String key) {
        Object value = payload == null ? null : payload.get(key);
        return value == null ? "" : String.valueOf(value);
    }
}
