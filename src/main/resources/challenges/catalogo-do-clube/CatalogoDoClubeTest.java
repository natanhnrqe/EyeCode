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

class CatalogoDoClubeTest {
    @BeforeEach
    void prepararFicha() {
        usar("  LIV-07 | Cafe\u0301_😀 | FICÇÃO |  ", "ficção", "Café 😀", "Jardim");
    }

    @Test void readsFields() throws Exception {
        conferir("Campos: 4", "Observação vazia: true");
        fichaComObservacao();
        conferir("Campos: 4", "Observação vazia: false");
        fichaComEmojiInicial();
        conferir("Campos: 4", "Observação vazia: true");
    }

    @Test void extractsIdentifier() throws Exception {
        conferir("Registro: LIV/07", "Inicial: L");
        fichaComObservacao();
        conferir("Registro: DOC/12", "Inicial: D");
    }

    @Test void cleansTitle() throws Exception {
        conferir("Título: Café 😀");
        fichaComObservacao();
        conferir("Título: O mapa");
        fichaComEmojiInicial();
        conferir("Título: 😀 Céu");
    }

    @Test void comparesText() throws Exception {
        conferir("Categoria: true", "Mesmo título: true", "Antes: true");
        fichaComObservacao();
        conferir("Categoria: false", "Mesmo título: false", "Antes: false");
        fichaComEmojiInicial();
        conferir("Categoria: true", "Mesmo título: true", "Antes: false");
    }

    @Test void validatesCode() throws Exception {
        conferir("Código válido: true");
        fichaComObservacao();
        conferir("Código válido: true");
        fichaComEmojiInicial();
        conferir("Código válido: false");
        DadosDoCatalogo.ficha = " DOC-12x | Lua | NATUREZA | nota ";
        conferir("Código válido: false");
        DadosDoCatalogo.ficha = " DOC-١٢ | Lua | NATUREZA | ";
        conferir("Código válido: false");
    }

    @Test void assemblesSummary() throws Exception {
        conferir("Resumo: LIV/07 | Café 😀 | FICÇÃO");
        fichaComObservacao();
        conferir("Resumo: DOC/12 | O mapa | História | emprestar");
        fichaComEmojiInicial();
        conferir("Resumo: liv/9 | 😀 Céu | atualidades");
    }

    @Test void encodesTitle() throws Exception {
        conferir("UTF-16: 7", "Pontos: 6", "UTF-8: 10", "Leitura: Café 😀");
        fichaComObservacao();
        conferir("UTF-16: 6", "Pontos: 6", "UTF-8: 6", "Leitura: O mapa");
        fichaComEmojiInicial();
        conferir("UTF-16: 6", "Pontos: 5", "UTF-8: 9", "Leitura: 😀 Céu");
    }

    private static void fichaComObservacao() {
        usar(" DOC-12 | O_mapa |  História | emprestar ", "Aventura", "Outro", "Mundo");
    }

    private static void fichaComEmojiInicial() {
        usar("liv-9 | 😀_Ce\u0301u | atualidades|", "ATUALIDADES", "😀 Ce\u0301u", "😀 Céu");
    }

    private static void usar(String ficha, String categoria, String referencia, String limite) {
        DadosDoCatalogo.ficha = ficha;
        DadosDoCatalogo.categoriaBuscada = categoria;
        DadosDoCatalogo.tituloReferencia = referencia;
        DadosDoCatalogo.tituloLimite = limite;
    }

    private static void conferir(String... esperadas) throws Exception {
        List<String> saida = executar();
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
            entrada = CatalogoDoClube.class.getMethod("main", String[].class);
        } catch (NoSuchMethodException exception) {
            return fail("Crie o método main em CatalogoDoClube para executar o relatório.");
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
