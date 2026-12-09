package com.eyecode.ui.web;

import com.eyecode.challenge.ChallengeWorkspaceService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class WebShellChallengesControllerTest {
    @TempDir
    Path temporary;

    @Test
    void ensureStateAndResetFollowTheChallengesChannelContract() {
        Surface surface = new Surface();
        WebShellChallengesController controller = new WebShellChallengesController(surface,
                new ChallengeWorkspaceService(temporary));

        WebShellEnvelope ensured = surface.handler("challenges", "ensure").handle(request("one",
                Map.of("id", "cnpj-validator")));
        assertEquals("RESPONSE", ensured.kind().name());
        assertEquals("challenges", ensured.channel());
        assertEquals("ensure", ensured.name());
        assertEquals(temporary.resolve("cnpj-validator").toString(), ensured.payload().get("path"));
        assertEquals(Boolean.TRUE, ensured.payload().get("fresh"));
        assertTrue(String.valueOf(ensured.payload().get("mainFilePath")).endsWith("CnpjValidator.java"),
                () -> "mainFilePath=" + ensured.payload().get("mainFilePath"));

        WebShellEnvelope state = surface.handler("challenges", "state").handle(request("two",
                Map.of("id", "cnpj-validator")));
        assertEquals(Boolean.TRUE, state.payload().get("exists"));

        WebShellEnvelope reset = surface.handler("challenges", "reset").handle(request("three",
                Map.of("id", "cnpj-validator")));
        assertEquals(Boolean.TRUE, reset.payload().get("reset"));

        controller.dispose();
    }

    @Test
    void opensFundamentalsWithSixDescribedChecksAndOnlyTheStarterClass() throws IOException {
        Surface surface = new Surface();
        var controller = new WebShellChallengesController(surface, new ChallengeWorkspaceService(temporary));
        try {
            var ensured = surface.handler("challenges", "ensure").handle(request("fundamentals",
                    Map.of("id", "painel-da-oficina")));

            assertEquals(null, ensured.error());
            var steps = ((List<?>) ensured.payload().get("tests")).stream().map(Map.class::cast).toList();
            assertEquals(List.of("Abra o painel", "Monte o crachá", "Atualize as inscrições", "Distribua a turma em grupos",
                            "Planeje materiais e duração", "Confira o credenciamento"),
                    steps.stream().map(step -> step.get("name")).toList());
            for (var step : steps) {
                assertTrue(step.get("id").toString().startsWith("br.com.eyecode.challenge.PainelDaOficinaTest#"));
                assertFalse(step.get("instruction").toString().isBlank());
            }
            Path source = Path.of((String) ensured.payload().get("mainFilePath"));
            assertTrue(Files.readString(source).matches("(?s).*public class PainelDaOficina\\s*\\{\\s*}\\s*"));
            assertTrue(Files.isRegularFile(source.resolveSibling("DadosDaOficina.java")));
        } finally {
            controller.dispose();
        }
    }

    @Test
    void opensTheStringsChallengeWithSevenChecksAndDataSeparateFromTheSolution() throws IOException {
        Surface surface = new Surface();
        var controller = new WebShellChallengesController(surface, new ChallengeWorkspaceService(temporary));
        try {
            var ensured = surface.handler("challenges", "ensure").handle(request("strings",
                    Map.of("id", "catalogo-do-clube")));
            assertEquals(null, ensured.error());
            var steps = ((List<?>) ensured.payload().get("tests")).stream().map(Map.class::cast).toList();
            assertEquals(List.of("Separe os campos", "Separe o identificador", "Prepare o título", "Compare os textos",
                            "Valide o formato completo", "Monte o resumo", "Meça e releia o título em UTF-8"),
                    steps.stream().map(step -> step.get("name")).toList());
            for (var step : steps) {
                assertTrue(step.get("id").toString().startsWith("br.com.eyecode.challenge.CatalogoDoClubeTest#"));
                assertFalse(step.get("instruction").toString().isBlank());
            }
            Path source = Path.of((String) ensured.payload().get("mainFilePath"));
            assertTrue(Files.readString(source).matches("(?s).*public class CatalogoDoClube\\s*\\{\\s*}\\s*"));
            assertTrue(Files.readString(source.resolveSibling("DadosDoCatalogo.java")).contains("😀"));
        } finally {
            controller.dispose();
        }
    }

    @Test
    void opensTheArraysChallengeWithSixChecksAndSeparateInventoryData() throws IOException {
        var surface = new Surface();
        var controller = new WebShellChallengesController(surface, new ChallengeWorkspaceService(temporary));
        try {
            var response = surface.handler("challenges", "ensure").handle(request("arrays", Map.of("id", "estoque-por-corredores")));
            assertEquals(null, response.error());
            var tests = ((List<?>) response.payload().get("tests")).stream().map(Map.class::cast).toList();
            assertEquals(List.of("Conte corredores e prateleiras", "Some o estoque", "Localize o primeiro corredor",
                            "Encontre o corredor com maior subtotal", "Ordene uma cópia dos subtotais",
                            "Confira a presença na lista ordenada"),
                    tests.stream().map(test -> test.get("name")).toList());
            assertTrue(tests.stream().allMatch(test -> !test.get("instruction").toString().isBlank()));
            Path source = Path.of((String) response.payload().get("mainFilePath"));
            assertTrue(Files.readString(source).matches("(?s).*public class EstoquePorCorredores\\s*\\{\\s*}\\s*"));
            assertTrue(Files.isRegularFile(source.resolveSibling("DadosDoEstoque.java")));
        } finally {
            controller.dispose();
        }
    }

    @Test
    void scaffoldsTheLoanChallengeInSeparatePackagesAndRestoresTheStarters() throws IOException {
        var surface = new Surface();
        var controller = new WebShellChallengesController(surface, new ChallengeWorkspaceService(temporary));
        try {
            var resource = Map.<String, Object>of("id", "emprestimo-na-oficina");
            var response = surface.handler("challenges", "ensure").handle(request("oop", resource));
            assertEquals(null, response.error());
            var tests = ((List<?>) response.payload().get("tests")).stream().map(Map.class::cast).toList();
            assertEquals(6, tests.size());
            assertEquals("Confira a direção das dependências", tests.getLast().get("name"));
            Path sources = Path.of((String) response.payload().get("mainFilePath")).getParent();
            assertTrue(Files.isRegularFile(sources.resolve("oficina/dominio/Ferramenta.java")));
            assertTrue(Files.isRegularFile(sources.resolve("oficina/adaptadores/RegistroEmMemoria.java")));
            Path useCase = sources.resolve("oficina/aplicacao/SolicitarEmprestimo.java");
            String starter = Files.readString(useCase);
            Files.writeString(useCase, "alteração na solução");
            assertEquals(null, surface.handler("challenges", "reset").handle(request("oop-reset", resource)).error());
            assertEquals(starter, Files.readString(useCase));
        } finally {
            controller.dispose();
        }
    }

    @Test
    void exposesTheTemperatureStatementAndJUnitCasesFromJava() {
        Surface surface = new Surface();
        WebShellChallengesController controller = new WebShellChallengesController(surface,
                new ChallengeWorkspaceService(temporary));
        WebShellEnvelope ensured = surface.handler("challenges", "ensure").handle(request("one",
                Map.of("id", "conversor-temperatura")));

        Map<?, ?> definition = (Map<?, ?>) ensured.payload().get("challenge");
        Map<?, ?> statement = (Map<?, ?>) definition.get("statement");
        List<?> cases = (List<?>) ensured.payload().get("tests");
        assertEquals("Conversor de Temperatura", definition.get("title"));
        assertTrue(statement.get("instructions").toString().contains("toFahrenheit(double celsius)"));
        assertEquals(3, cases.size());
        assertEquals("0.0 °C", ((Map<?, ?>) cases.getFirst()).get("input"));
        assertEquals("32.0 °F", ((Map<?, ?>) cases.getFirst()).get("expectedOutput"));
        assertTrue(String.valueOf(ensured.payload().get("mainFilePath")).endsWith("ConversorTemperatura.java"));

        WebShellEnvelope catalog = surface.handler("challenges", "catalog").handle(request("catalog", "two", Map.of()));
        assertTrue(((List<?>) catalog.payload().get("challenges")).stream().map(Map.class::cast)
                .anyMatch(challenge -> "conversor-temperatura".equals(challenge.get("id"))));
        assertEquals(List.of(), catalog.payload().get("completed"));
        controller.dispose();
    }

    @Test
    void ensureRejectsInvalidOrMissingIds() {
        Surface surface = new Surface();
        WebShellChallengesController controller = new WebShellChallengesController(surface,
                new ChallengeWorkspaceService(temporary));

        WebShellEnvelope missing = surface.handler("challenges", "ensure").handle(request("one", Map.of()));
        assertEquals("INVALID_CHALLENGE_REQUEST", missing.error().code());
        assertTrue(missing.error().recoverable());

        WebShellEnvelope invalid = surface.handler("challenges", "ensure").handle(request("two",
                Map.of("id", "../escape")));
        assertEquals("INVALID_CHALLENGE_REQUEST", invalid.error().code());

        controller.dispose();
    }

    @Test
    void runRejectsMissingChallengeId() {
        Surface surface = new Surface();
        WebShellChallengesController controller = new WebShellChallengesController(surface,
                new ChallengeWorkspaceService(temporary));

        WebShellEnvelope response = surface.handler("challenges", "run").handle(request("run", "run", Map.of()));

        assertEquals("INVALID_CHALLENGE_REQUEST", response.error().code());
        controller.dispose();
    }

    @Test
    void disposedControllerRejectsRequests() {
        Surface surface = new Surface();
        WebShellChallengesController controller = new WebShellChallengesController(surface,
                new ChallengeWorkspaceService(temporary));
        controller.dispose();

        WebShellEnvelope response = surface.handler("challenges", "state").handle(request("one",
                Map.of("id", "cnpj-validator")));
        assertNotNull(response.error());
        assertEquals("CHALLENGES_UNAVAILABLE", response.error().code());
    }

    private static WebShellEnvelope request(String requestId, Map<String, Object> payload) {
        return request("ensure", requestId, payload);
    }

    private static WebShellEnvelope request(String name, String requestId, Map<String, Object> payload) {
        return WebShellEnvelope.request("challenges", name, requestId, payload);
    }

    private static final class Surface implements WebShellSurface {
        private final Map<String, WebShellMessageHandler> handlers = new ConcurrentHashMap<>();

        @Override
        public void registerHandler(String channel, String name, WebShellMessageHandler handler) {
            handlers.put(channel + "/" + name, handler);
        }

        @Override
        public void send(WebShellEnvelope message) {
        }

        private WebShellMessageHandler handler(String channel, String name) {
            return handlers.get(channel + "/" + name);
        }
    }
}
