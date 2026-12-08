package br.com.eyecode.challenge;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.Arrays;
import java.util.List;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

class EstoquePorCorredoresTest {
    @BeforeEach
    void prepararEstoque() {
        usar(new int[][] {{4, 1, 3}, {2, 5}, {}}, 8);
    }

    @Test void countsShelves() throws Exception {
        conferir("Corredores: 3", "Prateleiras: [3, 2, 0]");
        estoqueComEmpate();
        conferir("Corredores: 3", "Prateleiras: [0, 1, 2]");
        semCorredores();
        conferir("Corredores: 0", "Prateleiras: []");
    }

    @Test void totalsInventory() throws Exception {
        conferir("Totais: [8, 7, 0]", "Geral: 15");
        estoqueComEmpate();
        conferir("Totais: [0, 6, 6]", "Geral: 12");
        semCorredores();
        conferir("Totais: []", "Geral: 0");
    }

    @Test void findsFirstCorridor() throws Exception {
        conferir("Primeiro corredor: 0");
        DadosDoEstoque.totalProcurado = 0;
        conferir("Primeiro corredor: 2");
        estoqueComEmpate();
        conferir("Primeiro corredor: 1");
        estoqueSemAlvo();
        conferir("Primeiro corredor: -1");
        semCorredores();
        conferir("Primeiro corredor: -1");
    }

    @Test void findsLargestCorridor() throws Exception {
        conferir("Maior corredor: 0", "Maior total: 8");
        estoqueComEmpate();
        conferir("Maior corredor: 1", "Maior total: 6");
        usar(new int[][] {{}, {0}}, 0);
        conferir("Maior corredor: 0", "Maior total: 0");
        semCorredores();
        conferir("Maior corredor: -1", "Maior total: 0");
    }

    @Test void sortsTotals() throws Exception {
        conferir("Ordenados: [0, 7, 8]", "Originais: [8, 7, 0]");
        estoqueComEmpate();
        conferir("Ordenados: [0, 6, 6]", "Originais: [0, 6, 6]");
        estoqueSemAlvo();
        conferir("Ordenados: [1, 3]", "Originais: [3, 1]");
        semCorredores();
        conferir("Ordenados: []", "Originais: []");
    }

    @Test void findsInOrderedTotals() throws Exception {
        conferir("Existe ordenado: true");
        estoqueComEmpate();
        conferir("Existe ordenado: true");
        estoqueSemAlvo();
        conferir("Existe ordenado: false");
        semCorredores();
        conferir("Existe ordenado: false");
    }

    private static void estoqueComEmpate() {
        usar(new int[][] {{}, {6}, {1, 5}}, 6);
    }

    private static void estoqueSemAlvo() {
        usar(new int[][] {{3, 0}, {1}}, 2);
    }

    private static void semCorredores() {
        usar(new int[0][], 0);
    }

    private static void usar(int[][] caixas, int alvo) {
        DadosDoEstoque.caixasPorCorredor = caixas;
        DadosDoEstoque.totalProcurado = alvo;
    }

    private static void conferir(String... esperadas) throws Exception {
        String entrada = Arrays.deepToString(DadosDoEstoque.caixasPorCorredor);
        List<String> saida = executar();
        assertEquals(entrada, Arrays.deepToString(DadosDoEstoque.caixasPorCorredor),
                "Preserve os dados das prateleiras durante a geração do relatório.");
        for (String linha : esperadas) {
            String rotulo = linha.substring(0, linha.indexOf(':') + 1);
            var encontradas = saida.stream().filter(item -> item.startsWith(rotulo)).toList();
            assertEquals(List.of(linha), encontradas,
                    () -> "Confira a linha de " + rotulo + " para os dados deste caso.");
        }
    }

    private static List<String> executar() throws Exception {
        Method entrada;
        try {
            entrada = EstoquePorCorredores.class.getMethod("main", String[].class);
        } catch (NoSuchMethodException exception) {
            return fail("Crie o método main em EstoquePorCorredores para executar o relatório.");
        }
        assertTrue(Modifier.isStatic(entrada.getModifiers()) && entrada.getReturnType() == void.class,
                "Use a forma de main praticada nas aulas.");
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
