package br.com.eyecode.challenge;

import br.com.eyecode.challenge.oficina.adaptadores.RegistroEmMemoria;
import br.com.eyecode.challenge.oficina.aplicacao.PrazoLimitado;
import br.com.eyecode.challenge.oficina.aplicacao.RegraDePrazo;
import br.com.eyecode.challenge.oficina.aplicacao.RegistroEmprestimos;
import br.com.eyecode.challenge.oficina.aplicacao.SolicitarEmprestimo;
import br.com.eyecode.challenge.oficina.dominio.Ferramenta;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import javax.tools.ToolProvider;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class EmprestimoNaOficinaTest {
    @Test void givesEachToolItsOwnState() {
        var lima = new Ferramenta("LIMA");
        var serra = new Ferramenta("SER-2");
        assertEquals("LIMA", lima.codigo());
        assertEquals("SER-2", serra.codigo());
        assertTrue(lima.disponivel());
        assertTrue(serra.disponivel());
        assertTrue(lima.emprestar());
        assertFalse(lima.disponivel());
        assertTrue(serra.disponivel());
    }

    @Test void preservesAvailabilityRules() {
        var torno = new Ferramenta("TORNO");
        assertFalse(torno.devolver());
        assertTrue(torno.disponivel());
        assertTrue(torno.emprestar());
        assertFalse(torno.emprestar());
        assertFalse(torno.disponivel());
        assertTrue(torno.devolver());
        assertFalse(torno.devolver());
        assertTrue(torno.emprestar());
    }

    @Test void checksTheConfiguredDeadline() {
        RegraDePrazo curto = new PrazoLimitado(2);
        RegraDePrazo longo = new PrazoLimitado(7);
        assertFalse(curto.permite(-1));
        assertFalse(longo.permite(0));
        assertTrue(curto.permite(1));
        assertTrue(curto.permite(2));
        assertFalse(curto.permite(3));
        assertTrue(longo.permite(3));
        assertTrue(longo.permite(7));
        assertFalse(longo.permite(8));
    }

    @Test void coordinatesOnlyApprovedLoans() {
        List<String> eventos = new ArrayList<>();
        RegistroEmprestimos observador = (codigo, dias) -> eventos.add(codigo + ":" + dias);
        var caso = new SolicitarEmprestimo(dias -> dias == 3, observador);
        var serra = new Ferramenta("SER-2");

        assertFalse(caso.executar(serra, 4));
        assertTrue(serra.disponivel());
        assertTrue(eventos.isEmpty());

        assertTrue(caso.executar(serra, 3));
        assertFalse(serra.disponivel());
        assertEquals(List.of("SER-2:3"), eventos);
        assertFalse(caso.executar(serra, 3));
        assertEquals(List.of("SER-2:3"), eventos);

        var broca = new Ferramenta("BROCA");
        var outroCaso = new SolicitarEmprestimo(dias -> dias == 2, observador);
        assertTrue(outroCaso.executar(broca, 2));
        assertEquals(List.of("SER-2:3", "BROCA:2"), eventos);
    }

    @Test void keepsARecordInTheAdapter() {
        var registro = new RegistroEmMemoria();
        assertEquals(0, registro.total());
        assertEquals("", registro.ultimoCodigo());
        assertEquals(0, registro.ultimosDias());

        registro.registrar("LIMA", 3);
        assertEquals(1, registro.total());
        assertEquals("LIMA", registro.ultimoCodigo());
        assertEquals(3, registro.ultimosDias());

        registro.registrar("BROCA", 5);
        assertEquals(2, registro.total());
        assertEquals("BROCA", registro.ultimoCodigo());
        assertEquals(5, registro.ultimosDias());
    }

    @Test void keepsSourceDependenciesInward(@TempDir Path isolamento) throws IOException {
        var memoria = new RegistroEmMemoria();
        var caso = new SolicitarEmprestimo(new PrazoLimitado(2), memoria);
        assertTrue(caso.executar(new Ferramenta("FURA"), 2));
        assertEquals("FURA", memoria.ultimoCodigo());
        assertEquals(2, memoria.ultimosDias());

        Path oficina = Path.of("src", "main", "java", "br", "com", "eyecode", "challenge", "oficina");
        List<Path> dominio = fontesJava(oficina.resolve("dominio"));
        compilarIsolado(isolamento.resolve("dominio"), dominio, "O domínio precisa compilar isoladamente.");

        List<Path> interior = new ArrayList<>(dominio);
        interior.addAll(fontesJava(oficina.resolve("aplicacao")));
        compilarIsolado(isolamento.resolve("interior"), interior, "Domínio e aplicação precisam compilar sem os adaptadores.");
    }

    private static List<Path> fontesJava(Path pasta) throws IOException {
        try (var arquivos = Files.walk(pasta)) {
            return arquivos.filter(Files::isRegularFile).filter(arquivo -> arquivo.toString().endsWith(".java"))
                    .sorted().toList();
        }
    }

    private static void compilarIsolado(Path destino, List<Path> fontes, String mensagem) throws IOException {
        var compilador = ToolProvider.getSystemJavaCompiler();
        assertNotNull(compilador, "A verificação de dependências requer o compilador do JDK.");
        Files.createDirectories(destino);
        var argumentos = new ArrayList<>(List.of("-encoding", "UTF-8", "-proc:none",
                "-classpath", destino.toString(), "-sourcepath", destino.toString(), "-d", destino.toString()));
        fontes.stream().map(Path::toString).forEach(argumentos::add);
        var diagnosticos = new ByteArrayOutputStream();
        int status = compilador.run(null, diagnosticos, diagnosticos, argumentos.toArray(String[]::new));
        assertEquals(0, status, () -> mensagem + "\n" + diagnosticos.toString(UTF_8));
    }
}
