package br.com.eyecode.challenge;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.List;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

class PainelDaOficinaTest {
    @BeforeEach
    void prepararDados() {
        identificar("Bia", 'B', 4_000_000_021L);
        registrarInscricoes(17, 3, 1, 6);
        DadosDaOficina.custoPorKit = 2.75;
        DadosDaOficina.horasPorGrupo = 1.5F;
        definirAcesso(60, true, false, false);
    }

    @Test void printsOpening() throws Exception {
        assertTrue(executar().contains("Painel da oficina"), "Mostre a linha Painel da oficina no console.");
    }

    @Test void buildsBadge() throws Exception {
        conferirLinha(executar(), "Crachá", "B - Bia (#4000000021)");
        identificar("Lia", 'C', 6_000_000_085L);
        conferirLinha(executar(), "Crachá", "C - Lia (#6000000085)");
    }

    @Test void updatesAttendance() throws Exception {
        conferirLinha(executar(), "Participantes", "20");
        registrarInscricoes(6, 0, 4, 4);
        conferirLinha(executar(), "Participantes", "3");
        registrarInscricoes(19, 5, 2, 6);
        conferirLinha(executar(), "Participantes", "23");
    }

    @Test void organizesGroups() throws Exception {
        conferirGrupos(3, 2);
        registrarInscricoes(12, 0, 1, 4);
        conferirGrupos(3, 0);
        registrarInscricoes(1, 1, 0, 5);
        conferirGrupos(0, 3);
    }

    @Test void plansResources() throws Exception {
        conferirRecursos(55.0, 4.5);
        registrarInscricoes(10, 3, 2, 4);
        DadosDaOficina.custoPorKit = 3.25;
        DadosDaOficina.horasPorGrupo = 0.75F;
        conferirRecursos(39.0, 2.25);
    }

    @Test void checksAdmission() throws Exception {
        conferirLinha(executar(), "Entrada", "true");
        definirAcesso(59, true, false, false);
        conferirLinha(executar(), "Entrada", "false");
        definirAcesso(59, true, true, false);
        conferirLinha(executar(), "Entrada", "true");
        definirAcesso(90, false, true, false);
        conferirLinha(executar(), "Entrada", "false");
        definirAcesso(90, true, true, true);
        conferirLinha(executar(), "Entrada", "false");
    }

    private static void identificar(String nome, char turma, long protocolo) {
        DadosDaOficina.nome = nome;
        DadosDaOficina.turma = turma;
        DadosDaOficina.protocolo = protocolo;
    }

    private static void registrarInscricoes(int iniciais, int novas, int desistencias, int capacidade) {
        DadosDaOficina.inscricoesIniciais = iniciais;
        DadosDaOficina.novasInscricoes = (byte) novas;
        DadosDaOficina.desistencias = (short) desistencias;
        DadosDaOficina.pessoasPorGrupo = capacidade;
    }

    private static void definirAcesso(int nota, boolean ativo, boolean autorizado, boolean bloqueado) {
        DadosDaOficina.nota = nota;
        DadosDaOficina.cadastroAtivo = ativo;
        DadosDaOficina.autorizadoPelaEquipe = autorizado;
        DadosDaOficina.bloqueado = bloqueado;
    }

    private static void conferirGrupos(int completos, int sobras) throws Exception {
        List<String> linhas = executar();
        conferirLinha(linhas, "Grupos", String.valueOf(completos));
        conferirLinha(linhas, "Sobras", String.valueOf(sobras));
    }

    private static void conferirRecursos(double materiais, double horas) throws Exception {
        List<String> linhas = executar();
        conferirDecimal(linhas, "Materiais", materiais);
        conferirDecimal(linhas, "Horas", horas);
    }

    private static void conferirLinha(List<String> linhas, String rotulo, String esperado) {
        assertEquals(esperado, valorDaLinha(linhas, rotulo), () -> "Confira o resultado de " + rotulo + " para os dados deste caso.");
    }

    private static void conferirDecimal(List<String> linhas, String rotulo, double esperado) {
        try {
            assertEquals(esperado, Double.parseDouble(valorDaLinha(linhas, rotulo)), 0.0001, rotulo);
        } catch (NumberFormatException exception) {
            fail("Escreva um número depois do rótulo " + rotulo + " e use ponto para os decimais.");
        }
    }

    private static String valorDaLinha(List<String> linhas, String rotulo) {
        String prefixo = rotulo + ":";
        var resultados = linhas.stream().filter(linha -> linha.startsWith(prefixo)).toList();
        assertEquals(1, resultados.size(), () -> "Exiba uma única linha com o rótulo " + prefixo);
        return resultados.getFirst().substring(prefixo.length()).strip();
    }

    private static List<String> executar() throws Exception {
        Method entrada;
        try {
            entrada = PainelDaOficina.class.getMethod("main", String[].class);
        } catch (NoSuchMethodException exception) {
            return fail("Crie o método main em PainelDaOficina para que o painel possa rodar.");
        }
        assertTrue(Modifier.isStatic(entrada.getModifiers()) && entrada.getReturnType() == void.class,
                "Use a forma de main praticada nas primeiras aulas.");
        var bytes = new ByteArrayOutputStream();
        PrintStream console = System.out;
        try (var saida = new PrintStream(bytes, true, UTF_8)) {
            System.setOut(saida);
            try {
                entrada.invoke(null, (Object) new String[0]);
            } finally {
                System.setOut(console);
            }
        }
        return bytes.toString(UTF_8).lines().map(String::strip).toList();
    }
}
