package com.eyecode.challenge;

import com.eyecode.runtime.ProcessTree;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class ChallengeWorkspaceService {
    public static final int JAVA_RELEASE = 21;

    public record EnsureResult(Path path, boolean fresh) {
    }

    private static final Pattern ID_PATTERN = Pattern.compile("[a-z0-9-]{1,64}");
    private static final Pattern TEST_METHOD = Pattern.compile("@Test\\s+void\\s+([\\w$]+)\\s*\\(");
    private static final String TEST_PACKAGE = "br.com.eyecode.challenge.";
    private static final String COMPLETION_FILE = ".eyecode/completed";
    private static final String MAIN_SOURCE_ROOT = "src/main/java/br/com/eyecode/challenge/";
    private static final String LOAN_CHALLENGE_ID = "emprestimo-na-oficina";
    private static final Map<String, List<String>> CHALLENGE_SOURCE_FILES = Map.of(
            "painel-da-oficina", List.of("DadosDaOficina.java"),
            "catalogo-do-clube", List.of("DadosDoCatalogo.java"),
            "estoque-por-corredores", List.of("DadosDoEstoque.java"),
            LOAN_CHALLENGE_ID, List.of("oficina/dominio/Ferramenta.java", "oficina/aplicacao/RegraDePrazo.java",
                    "oficina/aplicacao/PrazoLimitado.java", "oficina/aplicacao/RegistroEmprestimos.java",
                    "oficina/aplicacao/SolicitarEmprestimo.java", "oficina/adaptadores/RegistroEmMemoria.java"));
    private static final List<TemperatureCase> TEMPERATURE_CASES = List.of(
            new TemperatureCase("convertsFreezingPoint", "Ponto de congelamento", 0.0, 32.0),
            new TemperatureCase("convertsBoilingPoint", "Ponto de ebulição", 100.0, 212.0),
            new TemperatureCase("convertsNegativeValues", "Temperatura negativa", -40.0, -40.0));
    private record TemperatureCase(String method, String label, double celsius, double fahrenheit) {}

    private final Path root;
    private final Object testExecutionLock = new Object();
    private final com.eyecode.runtime.BuildToolExecutableResolver buildTools;
    private final com.eyecode.runtime.JavaToolchainResolver toolchain;

    public ChallengeWorkspaceService() {
        this(Path.of(System.getProperty("user.home"), ".eyecode", "challenges"));
    }

    public ChallengeWorkspaceService(Path root) {
        this(root, new com.eyecode.runtime.BuildToolExecutableResolver(),
                new com.eyecode.runtime.JavaToolchainResolver());
    }

    ChallengeWorkspaceService(Path root, com.eyecode.runtime.BuildToolExecutableResolver buildTools,
                              com.eyecode.runtime.JavaToolchainResolver toolchain) {
        this.root = Objects.requireNonNull(root, "root");
        this.buildTools = Objects.requireNonNull(buildTools, "buildTools");
        this.toolchain = Objects.requireNonNull(toolchain, "toolchain");
    }

    public synchronized EnsureResult ensure(String id) {
        Path directory = challengeDirectory(id).toAbsolutePath().normalize();
        boolean fresh = !Files.isRegularFile(entryFile(directory, classNameOf(id)));
        if (fresh) scaffold(directory, id);
        else refreshUnchangedStarter(directory, id);
        return new EnsureResult(directory, fresh);
    }

    public synchronized String mainFilePath(String id) {
        Path directory = challengeDirectory(id).toAbsolutePath().normalize();
        return directory.resolve(mainClassPath(classNameOf(id))).toString();
    }

    public synchronized boolean exists(String id) {
        Path directory = challengeDirectory(id);
        return Files.isRegularFile(entryFile(directory, classNameOf(id)));
    }

    public boolean completed(String id) {
        return Files.isRegularFile(challengeDirectory(id).resolve(COMPLETION_FILE));
    }

    public List<ChallengeTestRun.TestDefinition> testDefinitions(String id) {
        String className = classNameOf(id);
        String prefix = TEST_PACKAGE + className + "Test#";
        if ("conversor-temperatura".equals(id)) {
            return TEMPERATURE_CASES.stream().map(test -> new ChallengeTestRun.TestDefinition(
                    prefix + test.method(), test.label(), test.celsius() + " °C", test.fahrenheit() + " °F"))
                    .toList();
        }
        return TEST_METHOD.matcher(testSource(id, className)).results()
                .map(match -> match.group(1))
                .filter(name -> !"starterCompiles".equals(name))
                .map(name -> new ChallengeTestRun.TestDefinition(prefix + name, name, "", ""))
                .toList();
    }

    public synchronized void reset(String id) {
        Path directory = challengeDirectory(id);
        writeSources(directory, id);
        refreshMavenTestPlugins(directory.resolve("pom.xml"), id);
        try {
            Files.deleteIfExists(directory.resolve(COMPLETION_FILE));
        } catch (IOException exception) {
            throw new IllegalStateException("Não foi possível limpar o progresso do desafio.", exception);
        }
    }

    public ChallengeTestRun runTests(String id) {
        synchronized (testExecutionLock) {
            return executeTests(id);
        }
    }

    private ChallengeTestRun executeTests(String id) {
        long started = System.nanoTime();
        List<ChallengeTestRun.TestDefinition> definitions = testDefinitions(id);
        if (definitions.isEmpty()) {
            return new ChallengeTestRun(List.of(), "Este desafio ainda não tem uma suíte de exercícios.", "", 0, null, false);
        }
        if (Thread.currentThread().isInterrupted()) {
            return new ChallengeTestRun(List.of(), "A execução dos testes foi interrompida.", "", 0, null, true);
        }
        Path directory = ensure(id).path();
        Path reports = directory.resolve("target/surefire-reports");
        List<String> command;
        try {
            command = buildTools.mavenCommand(directory, "--batch-mode", "--no-transfer-progress", "-Dstyle.color=never", "test");
        } catch (IllegalArgumentException exception) {
            return new ChallengeTestRun(List.of(failure("runner-unavailable", "Maven indisponível",
                    exception.getMessage(), "")), "Não foi possível iniciar o Maven.", "", elapsedMillis(started), null, false);
        }
        Path output = null;
        Process process = null;
        try {
            clearTestReports(reports);
            output = Files.createTempFile("eyecode-challenge-", ".log");
            ProcessBuilder builder = new ProcessBuilder(command).directory(directory.toFile())
                    .redirectErrorStream(true).redirectOutput(output.toFile());
            toolchain.childEnvironment().forEach(builder.environment()::put);
            process = builder.start();
            if (!process.waitFor(180, TimeUnit.SECONDS)) {
                ProcessTree.destroy(process, true);
                process.waitFor(5, TimeUnit.SECONDS);
                return new ChallengeTestRun(List.of(failure("runner-timeout", "Tempo limite", "O Maven excedeu o limite de 180 segundos.", "")),
                        "A execução dos testes excedeu o tempo limite.", readTail(output), elapsedMillis(started), null, false);
            }
            int exitCode = process.exitValue();
            String log = readTail(output);
            List<ChallengeTestRun.TestCase> cases = readTestReports(reports).stream()
                    .filter(test -> !"hiddenTestCase".equals(test.name()) && !"starterCompiles".equals(test.name()))
                    .toList();
            if (cases.isEmpty()) {
                String message = exitCode == 0 ? "Nenhum teste de exercício foi encontrado."
                        : "O Maven falhou antes de gerar os resultados do JUnit.";
                String detail = exitCode == 0 ? "Restaure o código inicial para recuperar a suíte JUnit."
                        : "Consulte a saída do Maven para ver o erro.";
                return new ChallengeTestRun(List.of(failure("no-exercise-tests", message, detail, "")),
                        message, log, elapsedMillis(started), exitCode, false);
            }
            boolean passed = exitCode == 0 && cases.stream().allMatch(test -> "success".equals(test.status()))
                    && definitions.stream().allMatch(definition -> cases.stream().anyMatch(test -> test.id().equals(definition.id())));
            if (passed && !completed(id)) write(directory.resolve(COMPLETION_FILE), "completed\n");
            String message = passed ? "Todos os testes passaram."
                    : exitCode == 0 ? "A validação não executou todos os testes exigidos." : "Existem testes com falha.";
            return new ChallengeTestRun(cases, message, log, elapsedMillis(started), exitCode, false);
        } catch (InterruptedException exception) {
            ProcessTree.destroy(process, true);
            try {
                if (process != null) process.waitFor(5, TimeUnit.SECONDS);
            } catch (InterruptedException ignored) {
            }
            Thread.currentThread().interrupt();
            return new ChallengeTestRun(List.of(), "A execução dos testes foi interrompida.",
                    readTail(output), elapsedMillis(started), null, true);
        } catch (IOException exception) {
            return new ChallengeTestRun(List.of(failure("runner-unavailable", "Maven indisponível", exception.getMessage(), "")),
                    "Não foi possível iniciar o Maven.", readTail(output), elapsedMillis(started), null, false);
        } finally {
            if (output != null) {
                try { Files.deleteIfExists(output); } catch (IOException ignored) { }
            }
        }
    }

    private static long elapsedMillis(long started) {
        return TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
    }

    private Path challengeDirectory(String id) {
        requireValidId(id);
        return root.resolve(id);
    }

    private static void scaffold(Path directory, String id) {
        write(directory.resolve("pom.xml"), pomSource(id));
        writeSources(directory, id);
    }

    private static void writeSources(Path directory, String id) {
        String className = classNameOf(id);
        write(directory.resolve(testClassPath(className)), testSource(id, className));
        for (String file : CHALLENGE_SOURCE_FILES.getOrDefault(id, List.of())) {
            write(directory.resolve(MAIN_SOURCE_ROOT + file), challengeSource(id, file));
        }
        write(directory.resolve(mainClassPath(className)), starterSource(id, className));
    }

    private static void refreshUnchangedStarter(Path directory, String id) {
        String className = classNameOf(id);
        Path source = directory.resolve(mainClassPath(className));
        Path tests = directory.resolve(testClassPath(className));
        try {
            if (Files.readString(source).equals(starterSource(className))) {
                write(source, starterSource(id, className));
            }
            if (Files.exists(tests) && Files.readString(tests).equals(legacyTestSource(className))) {
                write(tests, testSource(id, className));
            }
        } catch (IOException ignored) { }
        refreshMavenTestPlugins(directory.resolve("pom.xml"), id);
    }

    private static void refreshMavenTestPlugins(Path pom, String id) {
        if (!Files.isRegularFile(pom)) return;
        try {
            String xml = Files.readString(pom, StandardCharsets.UTF_8);
            if (!xml.contains("junit-jupiter") || xml.contains("maven-surefire-plugin")) return;
            Matcher build = Pattern.compile("(?s)  <build>.*?</build>\\R").matcher(pomSource(id));
            if (!build.find()) return;
            int dependencies = xml.indexOf("  <dependencies>");
            if (dependencies >= 0) write(pom, xml.substring(0, dependencies) + build.group() + xml.substring(dependencies));
        } catch (IOException ignored) { }
    }

    private static String legacyTestSource(String className) {
        return """
                package br.com.eyecode.challenge;

                import org.junit.jupiter.api.Test;

                class %sTest {

                    @Test
                    void hiddenTestCase() {
                    }
                }
                """.formatted(className);
    }

    private static Path entryFile(Path directory, String className) {
        return directory.resolve(mainClassPath(className));
    }

    private static String mainClassPath(String className) {
        return MAIN_SOURCE_ROOT + className + ".java";
    }

    private static void clearTestReports(Path reports) throws IOException {
        if (!Files.isDirectory(reports)) return;
        try (var files = Files.list(reports)) {
            for (Path report : files.filter(path -> path.getFileName().toString().endsWith(".xml")).toList()) {
                Files.deleteIfExists(report);
            }
        }
    }

    private static List<ChallengeTestRun.TestCase> readTestReports(Path reports) {
        if (!Files.isDirectory(reports)) return List.of();
        Pattern testcase = Pattern.compile("<testcase\\b([^>]*?)(?:/\\s*>|>(.*?)</testcase>)", Pattern.DOTALL);
        Pattern attributeName = Pattern.compile("\\bname=\"([^\"]*)\"");
        Pattern attributeClass = Pattern.compile("\\bclassname=\"([^\"]*)\"");
        Pattern failureMessage = Pattern.compile("<(?:failure|error)\\b[^>]*?message=\"([^\"]*)\"");
        List<ChallengeTestRun.TestCase> results = new ArrayList<>();
        try (var files = Files.list(reports)) {
            for (Path file : files.filter(path -> path.getFileName().toString().endsWith(".xml")).sorted(Comparator.naturalOrder()).toList()) {
                String xml = Files.readString(file, StandardCharsets.UTF_8);
                Matcher matches = testcase.matcher(xml);
                while (matches.find()) {
                    String attributes = matches.group(1);
                    String body = matches.group(2) == null ? "" : matches.group(2);
                    String name = attribute(attributeName, attributes, file.getFileName().toString());
                    String className = attribute(attributeClass, attributes, "test");
                    Matcher failed = failureMessage.matcher(body);
                    boolean isFailure = body.contains("<failure") || body.contains("<error");
                    String message = failed.find() ? decodeXml(failed.group(1)) : "";
                    String stack = isFailure ? stripXml(body) : "";
                    results.add(new ChallengeTestRun.TestCase(className + "#" + name, name,
                            isFailure ? "failure" : body.contains("<skipped") ? "skipped" : "success", message, stack));
                }
            }
        } catch (IOException ignored) { }
        return List.copyOf(results);
    }

    private static String attribute(Pattern pattern, String attributes, String fallback) {
        Matcher matcher = pattern.matcher(attributes);
        return matcher.find() ? decodeXml(matcher.group(1)) : fallback;
    }

    private static String decodeXml(String value) {
        return value.replace("&quot;", "\"").replace("&apos;", "'").replace("&lt;", "<")
                .replace("&gt;", ">").replace("&amp;", "&");
    }

    private static String stripXml(String body) {
        String plain = body.replaceAll("(?s)<\\!\\[CDATA\\[(.*?)]]>", "$1")
                .replaceAll("<[^>]+>", "").replace("&#10;", "\n");
        return decodeXml(plain).trim();
    }

    private static String readTail(Path file) {
        if (file == null) return "";
        try (var input = new java.io.RandomAccessFile(file.toFile(), "r")) {
            long length = input.length();
            int size = (int) Math.min(length, 16000);
            byte[] bytes = new byte[size];
            input.seek(length - size);
            input.readFully(bytes);
            return new String(bytes, StandardCharsets.UTF_8).replaceAll("\\x1B\\[[0-?]*[ -/]*[@-~]", "").strip();
        } catch (IOException exception) {
            return "";
        }
    }

    private static ChallengeTestRun.TestCase failure(String id, String name, String message, String stack) {
        return new ChallengeTestRun.TestCase(id, name, "failure", message == null ? "" : message,
                stack == null ? "" : stack);
    }

    private static String testClassPath(String className) {
        return "src/test/java/br/com/eyecode/challenge/" + className + "Test.java";
    }

    static void requireValidId(String id) {
        if (id == null || !ID_PATTERN.matcher(id).matches()) {
            throw new IllegalArgumentException("Invalid challenge id: " + id);
        }
    }

    static String classNameOf(String id) {
        StringBuilder name = new StringBuilder();
        for (String part : id.split("-")) {
            if (part.isEmpty()) continue;
            name.append(Character.toUpperCase(part.charAt(0)));
            if (part.length() > 1) name.append(part.substring(1));
        }
        return name.toString();
    }

    static String pomSource(String id) {
        return """
                <?xml version="1.0" encoding="UTF-8"?>
                <project xmlns="http://maven.apache.org/POM/4.0.0"
                         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
                         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 http://maven.apache.org/xsd/maven-4.0.0.xsd">
                  <modelVersion>4.0.0</modelVersion>
                  <groupId>br.com.eyecode.challenge</groupId>
                  <artifactId>%s</artifactId>
                  <version>1.0.0</version>
                  <packaging>jar</packaging>
                  <properties>
                    <maven.compiler.release>%d</maven.compiler.release>
                    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
                  </properties>
                  <build>
                    <plugins>
                      <plugin>
                        <groupId>org.apache.maven.plugins</groupId>
                        <artifactId>maven-compiler-plugin</artifactId>
                        <version>3.15.0</version>
                      </plugin>
                      <plugin>
                        <groupId>org.apache.maven.plugins</groupId>
                        <artifactId>maven-surefire-plugin</artifactId>
                        <version>3.5.4</version>
                      </plugin>
                    </plugins>
                  </build>
                  <dependencies>
                    <dependency>
                      <groupId>org.junit.jupiter</groupId>
                      <artifactId>junit-jupiter</artifactId>
                      <version>5.10.2</version>
                      <scope>test</scope>
                    </dependency>
                  </dependencies>
                </project>
                """.formatted(id, JAVA_RELEASE);
    }

    static String starterSource(String className) {
        return """
                package br.com.eyecode.challenge;

                public class %s {

                    public boolean solve(String input) {
                        return false;
                    }
                }
                """.formatted(className);
    }

    static String starterSource(String id, String className) {
        if (LOAN_CHALLENGE_ID.equals(id)) return challengeSource(id, className + ".java");
        if (CHALLENGE_SOURCE_FILES.containsKey(id)) return source(className, "");
        return switch (id) {
            case "cnpj-validator" -> source(className, "public boolean isValid(String cnpj) {\n        return false;\n    }");
            case "fizzbuzz" -> source(className, "public java.util.List<String> fizzBuzz(int start, int end) {\n        return java.util.List.of();\n    }");
            case "conversor-temperatura" -> source(className, "public double toFahrenheit(double celsius) {\n        return 0.0;\n    }");
            case "ano-bissexto" -> source(className, "public boolean isLeapYear(int year) {\n        return false;\n    }");
            case "media-aprovacao" -> source(className, "public boolean isApproved(double[] grades) {\n        return false;\n    }");
            case "palindromo" -> source(className, "public boolean isPalindrome(String text) {\n        return false;\n    }");
            case "conta-bancaria" -> """
                    package br.com.eyecode.challenge;

                    public class %s {

                        private double saldo;

                        public %s(double saldoInicial) {
                            // TODO: inicialize o saldo com o valor informado
                        }

                        public void depositar(double valor) {
                            // TODO: some valores positivos ao saldo
                        }

                        public boolean sacar(double valor) {
                            // TODO: devolva false quando o valor for inválido ou maior que o saldo
                            return false;
                        }

                        public double getSaldo() {
                            return saldo;
                        }
                    }
                    """.formatted(className, className);
            case "relogio-digital" -> """
                    package br.com.eyecode.challenge;

                    public class %s {

                        private int hora;
                        private int minuto;

                        public %s() {
                            // TODO: inicie o relógio às 00:00
                        }

                        public %s(int hora, int minuto) {
                            // TODO: valide hora (0..23) e minuto (0..59) e armazene o estado
                        }

                        public void avancarMinutos(int minutos) {
                            // TODO: avance o relógio com retorno à meia-noite (ciclo de 24h)
                        }

                        @Override
                        public String toString() {
                            // TODO: formate o horário como HH:MM
                            return "00:00";
                        }
                    }
                    """.formatted(className, className, className);
            case "formas-geometricas" -> """
                    package br.com.eyecode.challenge;

                    public class %s {

                        public interface Forma {
                            double area();
                            double perimetro();
                        }

                        public static class Circulo implements Forma {

                            private final double raio;

                            public Circulo(double raio) {
                                this.raio = raio;
                            }

                            @Override
                            public double area() {
                                // TODO: use Math.PI * raio * raio
                                return 0.0;
                            }

                            @Override
                            public double perimetro() {
                                // TODO: use 2 * Math.PI * raio
                                return 0.0;
                            }
                        }

                        public static class Retangulo implements Forma {

                            private final double largura;
                            private final double altura;

                            public Retangulo(double largura, double altura) {
                                this.largura = largura;
                                this.altura = altura;
                            }

                            @Override
                            public double area() {
                                // TODO: use largura * altura
                                return 0.0;
                            }

                            @Override
                            public double perimetro() {
                                // TODO: use 2 * (largura + altura)
                                return 0.0;
                            }
                        }
                    }
                    """.formatted(className);
            case "folha-pagamento" -> """
                    package br.com.eyecode.challenge;

                    import java.util.ArrayList;
                    import java.util.List;

                    public class %s {

                        public abstract static class Funcionario {

                            private final String nome;

                            protected Funcionario(String nome) {
                                this.nome = nome;
                            }

                            public String getNome() {
                                return nome;
                            }

                            public abstract double salario();
                        }

                        public static class Horista extends Funcionario {

                            private final int horas;
                            private final double valorHora;

                            public Horista(String nome, int horas, double valorHora) {
                                super(nome);
                                this.horas = horas;
                                this.valorHora = valorHora;
                            }

                            @Override
                            public double salario() {
                                // TODO: devolva horas * valorHora
                                return 0.0;
                            }
                        }

                        public static class Assalariado extends Funcionario {

                            private final double salarioMensal;

                            public Assalariado(String nome, double salarioMensal) {
                                super(nome);
                                this.salarioMensal = salarioMensal;
                            }

                            @Override
                            public double salario() {
                                // TODO: devolva o salário mensal fixo
                                return 0.0;
                            }
                        }

                        private final List<Funcionario> funcionarios = new ArrayList<>();

                        public void contratar(Funcionario funcionario) {
                            funcionarios.add(funcionario);
                        }

                        public double totalDaFolha() {
                            // TODO: some salario() de cada funcionário contratado
                            return 0.0;
                        }
                    }
                    """.formatted(className);
            case "biblioteca" -> """
                    package br.com.eyecode.challenge;

                    import java.util.ArrayList;
                    import java.util.List;

                    public class %s {

                        public static class Livro {

                            private final String titulo;
                            private final int paginas;

                            public Livro(String titulo, int paginas) {
                                this.titulo = titulo;
                                this.paginas = paginas;
                            }

                            public String getTitulo() {
                                return titulo;
                            }

                            public int getPaginas() {
                                return paginas;
                            }
                        }

                        private final List<Livro> livros = new ArrayList<>();

                        public void adicionar(String titulo, int paginas) {
                            // TODO: crie um Livro e guarde na lista interna
                        }

                        public int totalDePaginas() {
                            // TODO: some as páginas de todos os livros
                            return 0;
                        }

                        public boolean possui(String titulo) {
                            // TODO: procure um livro com o título exato
                            return false;
                        }

                        public int quantidadeDeLivros() {
                            return livros.size();
                        }
                    }
                    """.formatted(className);
            case "estoque-produtos" -> """
                    package br.com.eyecode.challenge;

                    import java.util.ArrayList;
                    import java.util.List;

                    public class %s {

                        public static class Produto {

                            private final String nome;
                            private final double preco;
                            private int quantidade;

                            public Produto(String nome, double preco, int quantidade) {
                                this.nome = nome;
                                this.preco = preco;
                                this.quantidade = quantidade;
                            }

                            public String getNome() {
                                return nome;
                            }

                            public double getPreco() {
                                return preco;
                            }

                            public int getQuantidade() {
                                return quantidade;
                            }

                            public void reduzir(int quantidade) {
                                if (quantidade > this.quantidade) {
                                    throw new IllegalArgumentException("quantidade insuficiente");
                                }
                                this.quantidade -= quantidade;
                            }
                        }

                        private final List<Produto> produtos = new ArrayList<>();

                        public void registrar(String nome, double preco, int quantidade) {
                            // TODO: adicione um novo Produto à lista interna
                        }

                        public List<Produto> getProdutos() {
                            // TODO: devolva uma cópia defensiva da lista de produtos
                            return List.of();
                        }

                        public boolean retirar(String nome, int quantidade) {
                            // TODO: encontre o produto, confira o saldo e chame reduzir
                            return false;
                        }

                        public double valorEmEstoque() {
                            // TODO: some preco * quantidade de cada produto
                            return 0.0;
                        }
                    }
                    """.formatted(className);
            case "busca-binaria" -> source(className, "public int buscaBinaria(int[] numeros, int alvo) {\n        // TODO: compare o meio e siga apenas metade do intervalo\n        return -1;\n    }");
            case "ordenacao-bolha" -> source(className, "public int[] ordenarCrescente(int[] numeros) {\n        // TODO: compare vizinhos, troque e repita até ordenar; devolva um array novo\n        return numeros;\n    }");
            case "remover-duplicados" -> """
                    package br.com.eyecode.challenge;

                    import java.util.List;

                    public class %s {

                        public List<Integer> removerDuplicados(List<Integer> numeros) {
                            // TODO: mantenha apenas o primeiro valor de cada sequência repetida
                            return numeros;
                        }
                    }
                    """.formatted(className);
            case "interseccao-listas" -> """
                    package br.com.eyecode.challenge;

                    import java.util.List;

                    public class %s {

                        public List<Integer> interseccao(List<Integer> a, List<Integer> b) {
                            // TODO: percorra a mantendo apenas valores presentes em b, sem repetir
                            return List.of();
                        }
                    }
                    """.formatted(className);
            case "contagem-caracteres" -> """
                    package br.com.eyecode.challenge;

                    import java.util.Map;

                    public class %s {

                        public Map<Character, Integer> contarCaracteres(String texto) {
                            // TODO: acumule a frequência de cada caractere no mapa
                            return Map.of();
                        }
                    }
                    """.formatted(className);
            case "anagramas" -> """
                    package br.com.eyecode.challenge;

                    import java.util.List;

                    public class %s {

                        public List<List<String>> agruparAnagramas(List<String> palavras) {
                            // TODO: normalize cada palavra (ex.: ordene os caracteres) e agrupe por chave
                            return List.of();
                        }
                    }
                    """.formatted(className);
            case "par-com-soma" -> source(className, "public int[] parComSoma(int[] numerosOrdenados, int alvo) {\n        // TODO: mova ponteiros do início e do fim conforme a soma cresça ou decresça\n        return new int[0];\n    }");
            case "janela-maior-soma" -> source(className, "public int maiorSomaJanela(int[] numeros, int tamanho) {\n        // TODO: valide a janela, calcule a soma inicial e deslize somando o novo e saindo o antigo\n        return 0;\n    }");
            case "fibonacci" -> source(className, "public long fibonacci(int n) {\n        // TODO: trate os casos-base e some as duas chamadas anteriores\n        return 0;\n    }");
            case "caminhos-escada" -> source(className, "public long caminhosEscada(int degraus) {\n        // TODO: some os caminhos de (degraus - 1) e (degraus - 2) com casos-base\n        return 0;\n    }");
            case "busca-largura" -> source(className, "public int distancia(int vertices, int[][] arestas, int origem, int destino) {\n        // TODO: faça BFS a partir da origem registrando a distância de cada vértice\n        return -1;\n    }");
            case "menor-caminho" -> """
                    package br.com.eyecode.challenge;

                    import java.util.List;

                    public class %s {

                        public List<Integer> menorCaminho(int vertices, int[][] arestas, int origem, int destino) {
                            // TODO: execute Dijkstra com fila de prioridade pela distância acumulada
                            return List.of();
                        }
                    }
                    """.formatted(className);
            case "caixa-generica" -> """
                    package br.com.eyecode.challenge;

                    import java.util.Optional;
                    import java.util.function.Function;

                    public class %s {

                        public static class Caixa<T> {

                            private T valor;

                            public Caixa(T valor) {
                                // TODO: armazene o valor informado
                            }

                            public T get() {
                                // TODO: devolva o valor armazenado
                                return null;
                            }

                            public <R> Caixa<R> map(Function<T, R> transformador) {
                                // TODO: aplique a função sobre o valor e devolva uma nova Caixa
                                return null;
                            }

                            public Optional<T> optional() {
                                // TODO: devolva Optional.ofNullable do valor
                                return Optional.empty();
                            }
                        }
                    }
                    """.formatted(className);
            case "processamento-pedidos" -> """
                    package br.com.eyecode.challenge;

                    import java.util.List;
                    import java.util.Map;

                    public class %s {

                        public record Pedido(String cliente, String categoria, double valor) {
                        }

                        public List<Pedido> filtrarPorCategoria(List<Pedido> pedidos, String categoria) {
                            // TODO: use stream().filter(...) para manter apenas a categoria
                            return List.of();
                        }

                        public double totalValor(List<Pedido> pedidos) {
                            // TODO: use mapToDouble(Pedido::valor).sum()
                            return 0.0;
                        }

                        public List<Pedido> ordenarMaisCarosPrimeiro(List<Pedido> pedidos) {
                            // TODO: use sorted com comparator decrescente por valor
                            return List.of();
                        }

                        public Map<String, Double> totalPorCategoria(List<Pedido> pedidos) {
                            // TODO: use collect(Collectors.groupingBy + summingDouble)
                            return Map.of();
                        }
                    }
                    """.formatted(className);
            case "transformacao-dados" -> """
                    package br.com.eyecode.challenge;

                    import java.util.List;
                    import java.util.Map;
                    import java.util.Optional;

                    public class %s {

                        public List<String> palavrasMaiusculasOrdenadas(String texto) {
                            // TODO: split por espaços, filtre vazias, maiúsculas, ordenadas
                            return List.of();
                        }

                        public Optional<String> primeiraPalavraAcimaDe(String texto, int tamanho) {
                            // TODO: filtre por length > tamanho e use findFirst
                            return Optional.empty();
                        }

                        public Map<Integer, Long> contagemPorTamanho(String texto) {
                            // TODO: use Collectors.groupingBy(String::length, counting())
                            return Map.of();
                        }
                    }
                    """.formatted(className);
            case "consulta-opcional" -> """
                    package br.com.eyecode.challenge;

                    import java.util.HashMap;
                    import java.util.Map;
                    import java.util.Optional;
                    import java.util.function.Supplier;
                    import java.util.function.UnaryOperator;

                    public class %s {

                        private final Map<String, String> repositorio = new HashMap<>();

                        public void adicionar(String chave, String valor) {
                            repositorio.put(chave, valor);
                        }

                        public Optional<String> buscar(String chave) {
                            // TODO: Optional.ofNullable(repositorio.get(chave))
                            return Optional.empty();
                        }

                        public String buscarOuPadrao(String chave, String padrao) {
                            // TODO: use buscar(chave).orElse(padrao)
                            return padrao;
                        }

                        public String buscarOuCriar(String chave, Supplier<String> fabrica) {
                            // TODO: use buscar(chave).orElseGet(fabrica)
                            return null;
                        }

                        public Optional<String> valorProcessado(String chave, UnaryOperator<String> processador) {
                            // TODO: use buscar(chave).map(processador)
                            return Optional.empty();
                        }
                    }
                    """.formatted(className);
            case "contador-seguro" -> """
                    package br.com.eyecode.challenge;

                    import java.util.concurrent.atomic.AtomicInteger;

                    public class %s {

                        private final AtomicInteger valor = new AtomicInteger();

                        public void incrementar() {
                            // TODO: valor.incrementAndGet()
                        }

                        public void incrementarVezes(int vezes) {
                            // TODO: repita incrementar() a quantidade informada
                        }

                        public int get() {
                            return valor.get();
                        }
                    }
                    """.formatted(className);
            case "mapeador-campos" -> """
                    package br.com.eyecode.challenge;

                    public class %s {

                        public void copiar(Object origem, Object destino) {
                            // TODO: percorra origem.getClass().getDeclaredFields()
                            // para cada field com nome e tipo iguais no destino, copie o valor via reflexão
                            // lance IllegalArgumentException para origem ou destino nulos
                        }
                    }
                    """.formatted(className);
            case "validador-senha" -> """
                    package br.com.eyecode.challenge;

                    public class %s {

                        public boolean valida(String senha) {
                            // TODO: ≥8 chars, letra, dígito e especial (!@#$%%&*), sem espaços
                            return false;
                        }

                        public int pontuacao(String senha) {
                            // TODO: 1 ponto por regra atendida (máx 4)
                            return 0;
                        }
                    }
                    """.formatted(className);
            case "extrato-conta" -> """
                    package br.com.eyecode.challenge;

                    import java.util.ArrayList;
                    import java.util.List;

                    public class %s {

                        private final List<String> linhas = new ArrayList<>();
                        private double saldo;

                        public void registrar(String descricao, double valor) {
                            // TODO: valide descrição e valor, acumule saldo e guarde "descricao: valor"
                        }

                        public double getSaldo() {
                            return saldo;
                        }

                        public List<String> getExtrato() {
                            // TODO: devolva List.copyOf das linhas registradas
                            return List.of();
                        }
                    }
                    """.formatted(className);
            case "processador-pagamento" -> """
                    package br.com.eyecode.challenge;

                    public class %s {

                        public interface Gateway {
                            boolean autorizar(String id, double valor);
                        }

                        private final Gateway gateway;
                        private int aprovados;
                        private int reprovados;

                        public ProcessadorPagamento(Gateway gateway) {
                            // TODO: guarde o gateway (lance IllegalArgumentException se nulo)
                            this.gateway = gateway;
                        }

                        public boolean processar(String id, double valor) {
                            // TODO: valide id/valor, chame gateway.autorizar e atualize contadores
                            return false;
                        }

                        public int getAprovados() {
                            return aprovados;
                        }

                        public int getReprovados() {
                            return reprovados;
                        }
                    }
                    """.formatted(className, className);
            case "calculadora-robusta" -> """
                    package br.com.eyecode.challenge;

                    public class %s {

                        public double dividir(double numerador, double denominador) {
                            // TODO: lance ArithmeticException quando denominador for 0
                            return 0.0;
                        }

                        public double raizQuadrada(double valor) {
                            // TODO: lance IllegalArgumentException para valor negativo
                            return 0.0;
                        }

                        public double media(double[] valores) {
                            // TODO: lance IllegalArgumentException para array nulo ou vazio
                            return 0.0;
                        }
                    }
                    """.formatted(className);
            case "analise-notas" -> """
                    package br.com.eyecode.challenge;

                    import java.util.List;
                    import java.util.Optional;

                    public class %s {

                        public double media(List<Double> notas) {
                            // TODO: lance IllegalArgumentException para null/vazio, calcule a média
                            return 0.0;
                        }

                        public boolean aprovado(double nota) {
                            // TODO: lance IllegalArgumentException fora de 0–10; aprovado com nota >= 7
                            return false;
                        }

                        public Optional<Double> menorNota(List<Double> notas) {
                            // TODO: vazio para lista vazia; IllegalArgumentException para null
                            return Optional.empty();
                        }
                    }
                    """.formatted(className);
            case "refatorar-relatorio" -> """
                    package br.com.eyecode.challenge;

                    import java.util.List;

                    public class %s {

                        public String resumo(List<String> linhas) {
                            // TODO: refatore este método em auxiliares privados e corrija os casos-limite
                            if (linhas == null) {
                                throw new IllegalArgumentException("linhas nulas");
                            }
                            double total = 0;
                            int contadas = 0;
                            for (int i = 0; i < linhas.size(); i++) {
                                String linha = linhas.get(i);
                                if (linha == null || linha.isBlank()) {
                                    continue;
                                }
                                total += Double.parseDouble(linha.trim());
                                contadas++;
                            }
                            if (contadas == 0) {
                                return "0 linhas";
                            }
                            return contadas + " linhas; total=" + total + "; media=" + (total / contadas);
                        }
                    }
                    """.formatted(className);
            default -> starterSource(className);
        };
    }

    private static String source(String className, String method) {
        return "package br.com.eyecode.challenge;\n\npublic class " + className + " {\n    " + method + "\n}\n";
    }

    static String testSource(String id, String className) {
        if (CHALLENGE_SOURCE_FILES.containsKey(id)) return challengeSource(id, className + "Test.java");
        String tests = switch (id) {
            case "cnpj-validator" -> """
                    @Test void acceptsValidCnpj() { assertTrue(new %s().isValid("04.252.011/0001-10")); }
                    @Test void rejectsInvalidCnpj() { assertFalse(new %s().isValid("04.252.011/0001-11")); }
                    @Test void rejectsRepeatedDigits() { assertFalse(new %s().isValid("00000000000000")); }
                    """.formatted(className, className, className);
            case "fizzbuzz" -> """
                    @Test void processesInclusiveRange() { assertEquals(java.util.List.of("1", "2", "Fizz", "4", "Buzz"), new %s().fizzBuzz(1, 5)); }
                    @Test void handlesMultiplesOfBothDivisors() { assertEquals(java.util.List.of("FizzBuzz"), new %s().fizzBuzz(15, 15)); }
                    @Test void handlesZeroAndNegativeNumbers() { assertEquals(java.util.List.of("Fizz", "-2", "-1", "FizzBuzz"), new %s().fizzBuzz(-3, 0)); }
                    """.formatted(className, className, className);
            case "conversor-temperatura" -> TEMPERATURE_CASES.stream()
                    .map(test -> "@Test void %s() { assertEquals(%s, new %s().toFahrenheit(%s), 0.0001); }"
                            .formatted(test.method(), test.fahrenheit(), className, test.celsius()))
                    .collect(java.util.stream.Collectors.joining("\n"));
            case "ano-bissexto" -> """
                    @Test void acceptsDivisibleByFour() { assertTrue(new %s().isLeapYear(2024)); }
                    @Test void rejectsCenturyNotDivisibleByFourHundred() { assertFalse(new %s().isLeapYear(1900)); }
                    @Test void acceptsDivisibleByFourHundred() { assertTrue(new %s().isLeapYear(2000)); }
                    """.formatted(className, className, className);
            case "media-aprovacao" -> """
                    @Test void approvesAverageAtThreshold() { assertTrue(new %s().isApproved(new double[]{7.0, 7.0})); }
                    @Test void rejectsAverageBelowThreshold() { assertFalse(new %s().isApproved(new double[]{5.0, 6.0})); }
                    @Test void rejectsEmptyGrades() { assertFalse(new %s().isApproved(new double[]{})); }
                    @Test void rejectsOutOfRangeGrade() { assertFalse(new %s().isApproved(new double[]{11.0})); }
                    """.formatted(className, className, className, className);
            case "palindromo" -> """
                    @Test void acceptsPhraseIgnoringSpacesAndPunctuation() { assertTrue(new %s().isPalindrome("Socorram-me, subi no ônibus em Marrocos")); }
                    @Test void ignoresLetterCase() { assertTrue(new %s().isPalindrome("EyeCode edocEYE")); }
                    @Test void rejectsNonPalindrome() { assertFalse(new %s().isPalindrome("EyeCode")); }
                    @Test void rejectsNullAndNoLetters() { assertFalse(new %s().isPalindrome(null)); assertFalse(new %s().isPalindrome(" !!! ")); }
                    """.formatted(className, className, className, className, className);
            case "conta-bancaria" -> """
                    @Test void startingBalanceIsPreserved() { assertEquals(100.0, new %s(100.0).getSaldo()); }
                    @Test void depositIncreasesBalance() { %s conta = new %s(0.0); conta.depositar(50.0); assertEquals(50.0, conta.getSaldo()); }
                    @Test void withdrawalBelowBalanceSucceeds() { %s conta = new %s(100.0); assertTrue(conta.sacar(30.0)); assertEquals(70.0, conta.getSaldo()); }
                    @Test void withdrawalExceedingBalanceIsRejected() { %s conta = new %s(100.0); assertFalse(conta.sacar(200.0)); assertEquals(100.0, conta.getSaldo()); }
                    @Test void invalidAmountsDoNotChangeBalance() { %s conta = new %s(100.0); conta.depositar(-50.0); assertFalse(conta.sacar(0.0)); assertEquals(100.0, conta.getSaldo()); }
                    """.formatted(className, className, className, className, className, className, className, className, className);
            case "relogio-digital" -> """
                    @Test void defaultStartsAtMidnight() { assertEquals("00:00", new %s().toString()); }
                    @Test void formatsTwoDigits() { assertEquals("09:05", new %s(9, 5).toString()); }
                    @Test void advancesAcrossHourBoundary() { %s relogio = new %s(9, 55); relogio.avancarMinutos(10); assertEquals("10:05", relogio.toString()); }
                    @Test void wrapsAfterMidnight() { %s relogio = new %s(23, 50); relogio.avancarMinutos(20); assertEquals("00:10", relogio.toString()); }
                    @Test void rejectsInvalidTimeAndNegativeAdvance() { assertThrows(IllegalArgumentException.class, () -> new %s(24, 0)); assertThrows(IllegalArgumentException.class, () -> new %s(9, 60)); assertThrows(IllegalArgumentException.class, () -> new %s(9, 0).avancarMinutos(-1)); }
                    """.formatted(className, className, className, className, className, className, className, className, className);
            case "formas-geometricas" -> """
                    @Test void circleMeasuresUsePi() { %s.Circulo circulo = new %s.Circulo(1.0); assertEquals(Math.PI, circulo.area(), 1e-9); assertEquals(2 * Math.PI, circulo.perimetro(), 1e-9); }
                    @Test void rectangleMeasuresAreExact() { %s.Retangulo retangulo = new %s.Retangulo(3.0, 4.0); assertEquals(12.0, retangulo.area(), 1e-9); assertEquals(14.0, retangulo.perimetro(), 1e-9); }
                    @Test void sumsAreasThroughTheInterface() { java.util.List<%s.Forma> formas = java.util.List.of(new %s.Circulo(1.0), new %s.Retangulo(3.0, 4.0)); double total = 0.0; for (%s.Forma forma : formas) { total += forma.area(); } assertEquals(Math.PI + 12.0, total, 1e-9); }
                    @Test void scalesMeasuresWithRadius() { %s.Circulo circulo = new %s.Circulo(2.0); assertEquals(4 * Math.PI, circulo.area(), 1e-9); assertEquals(4 * Math.PI, circulo.perimetro(), 1e-9); }
                    """.formatted(className, className, className, className, className, className, className, className, className, className);
            case "folha-pagamento" -> """
                    @Test void horistaSalaryIsHoursTimesRate() { assertEquals(1000.0, new %s.Horista("Ana", 40, 25.0).salario(), 1e-9); }
                    @Test void assalariadoSalaryIsMonthlyValue() { assertEquals(3500.0, new %s.Assalariado("Bia", 3500.0).salario(), 1e-9); }
                    @Test void totalSumsEveryContractedEmployee() { %s folha = new %s(); folha.contratar(new %s.Horista("Ana", 40, 25.0)); folha.contratar(new %s.Assalariado("Bia", 3500.0)); assertEquals(4500.0, folha.totalDaFolha(), 1e-9); }
                    @Test void emptyPayrollTotalsZero() { assertEquals(0.0, new %s().totalDaFolha(), 1e-9); }
                    """.formatted(className, className, className, className, className, className, className);
            case "biblioteca" -> """
                    @Test void addedBooksAreCounted() { %s biblioteca = new %s(); biblioteca.adicionar("Clean Code", 400); biblioteca.adicionar("Refatoração", 440); assertEquals(2, biblioteca.quantidadeDeLivros()); }
                    @Test void totalPagesSumsEveryBook() { %s biblioteca = new %s(); biblioteca.adicionar("Clean Code", 400); biblioteca.adicionar("Refatoração", 440); assertEquals(840, biblioteca.totalDePaginas()); }
                    @Test void findsBookByExactTitle() { %s biblioteca = new %s(); biblioteca.adicionar("Clean Code", 400); assertTrue(biblioteca.possui("Clean Code")); assertFalse(biblioteca.possui("clean code")); }
                    @Test void emptyLibraryHasNoBooks() { %s biblioteca = new %s(); assertEquals(0, biblioteca.quantidadeDeLivros()); assertEquals(0, biblioteca.totalDePaginas()); assertFalse(biblioteca.possui("Clean Code")); }
                    """.formatted(className, className, className, className, className, className, className, className);
            case "estoque-produtos" -> """
                    @Test void registrarAddsProductToList() { %s estoque = new %s(); estoque.registrar("Arroz", 2.5, 4); assertEquals(1, estoque.getProdutos().size()); assertEquals("Arroz", estoque.getProdutos().get(0).getNome()); }
                    @Test void valorEmEstoqueSumsPriceTimesQuantity() { %s estoque = new %s(); estoque.registrar("Arroz", 2.5, 4); estoque.registrar("Feijão", 4.0, 2); assertEquals(18.0, estoque.valorEmEstoque(), 1e-9); }
                    @Test void retirarReducesStockWhenSufficient() { %s estoque = new %s(); estoque.registrar("Arroz", 2.5, 4); assertTrue(estoque.retirar("Arroz", 1)); assertEquals(3, estoque.getProdutos().get(0).getQuantidade()); }
                    @Test void retirarRejectsInsufficientStockOrUnknownProduct() { %s estoque = new %s(); estoque.registrar("Arroz", 2.5, 4); assertFalse(estoque.retirar("Arroz", 10)); assertFalse(estoque.retirar("Feijão", 1)); assertEquals(4, estoque.getProdutos().get(0).getQuantidade()); }
                    """.formatted(className, className, className, className, className, className, className, className);
            case "busca-binaria" -> """
                    @Test void findsTargetInTheMiddle() { assertEquals(3, new %s().buscaBinaria(new int[]{1, 3, 5, 7, 9}, 7)); }
                    @Test void returnsMinusOneWhenTargetIsAbsent() { assertEquals(-1, new %s().buscaBinaria(new int[]{1, 3, 5}, 4)); }
                    @Test void handlesSingleElementArray() { assertEquals(0, new %s().buscaBinaria(new int[]{5}, 5)); assertEquals(-1, new %s().buscaBinaria(new int[]{5}, 2)); }
                    @Test void emptyArrayReturnsMinusOne() { assertEquals(-1, new %s().buscaBinaria(new int[0], 1)); }
                    """.formatted(className, className, className, className, className);
            case "ordenacao-bolha" -> """
                    @Test void sortsUnsortedValues() { assertArrayEquals(new int[]{1, 2, 4, 5}, new %s().ordenarCrescente(new int[]{5, 1, 4, 2})); }
                    @Test void keepsAlreadySortedValues() { assertArrayEquals(new int[]{1, 2, 3}, new %s().ordenarCrescente(new int[]{1, 2, 3})); }
                    @Test void handlesNegativesAndDuplicates() { assertArrayEquals(new int[]{-1, 0, 3, 3}, new %s().ordenarCrescente(new int[]{3, -1, 3, 0})); }
                    @Test void emptyAndSingleElementArrays() { assertArrayEquals(new int[0], new %s().ordenarCrescente(new int[0])); assertArrayEquals(new int[]{7}, new %s().ordenarCrescente(new int[]{7})); }
                    """.formatted(className, className, className, className, className);
            case "remover-duplicados" -> """
                    @Test void removesConsecutiveDuplicates() { assertEquals(java.util.List.of(1, 2, 3), new %s().removerDuplicados(java.util.List.of(1, 1, 2, 3, 3))); }
                    @Test void keepsAlreadyUniqueList() { assertEquals(java.util.List.of(1, 2, 3), new %s().removerDuplicados(java.util.List.of(1, 2, 3))); }
                    @Test void singleElementListStaysSame() { assertEquals(java.util.List.of(5), new %s().removerDuplicados(java.util.List.of(5))); }
                    @Test void emptyListYieldsEmptyResult() { assertEquals(java.util.List.of(), new %s().removerDuplicados(java.util.List.of())); }
                    """.formatted(className, className, className, className);
            case "interseccao-listas" -> """
                    @Test void keepsValuesPresentInBothLists() { assertEquals(java.util.List.of(2, 3), new %s().interseccao(java.util.List.of(1, 2, 3), java.util.List.of(2, 3, 4))); }
                    @Test void returnsEmptyWhenNoCommonValues() { assertEquals(java.util.List.of(), new %s().interseccao(java.util.List.of(1, 2), java.util.List.of(3))); }
                    @Test void ignoresDuplicatesFromFirstList() { assertEquals(java.util.List.of(2), new %s().interseccao(java.util.List.of(2, 2, 3), java.util.List.of(2))); }
                    @Test void emptyInputYieldsEmptyResult() { assertEquals(java.util.List.of(), new %s().interseccao(java.util.List.of(), java.util.List.of(1))); }
                    """.formatted(className, className, className, className);
            case "contagem-caracteres" -> """
                    @Test void countsEveryCharacter() { assertEquals(java.util.Map.of('a', 2, 'b', 1), new %s().contarCaracteres("aab")); }
                    @Test void emptyTextYieldsEmptyMap() { assertEquals(java.util.Map.of(), new %s().contarCaracteres("")); }
                    @Test void distinguishesLetterCase() { assertEquals(java.util.Map.of('A', 1, 'a', 1), new %s().contarCaracteres("Aa")); }
                    @Test void countsSpacesToo() { assertEquals(java.util.Map.of('a', 1, ' ', 1, 'b', 1), new %s().contarCaracteres("a b")); }
                    """.formatted(className, className, className, className);
            case "anagramas" -> """
                    @Test void groupsWordsWithSameLetters() { assertEquals(java.util.List.of(java.util.List.of("eat", "tea"), java.util.List.of("tan")), new %s().agruparAnagramas(java.util.List.of("eat", "tea", "tan"))); }
                    @Test void singleWordFormsSingleGroup() { assertEquals(java.util.List.of(java.util.List.of("abc")), new %s().agruparAnagramas(java.util.List.of("abc"))); }
                    @Test void wordsWithoutAnagramsStayAlone() { assertEquals(java.util.List.of(java.util.List.of("abc"), java.util.List.of("def")), new %s().agruparAnagramas(java.util.List.of("abc", "def"))); }
                    @Test void emptyInputYieldsEmptyResult() { assertEquals(java.util.List.of(), new %s().agruparAnagramas(java.util.List.of())); }
                    """.formatted(className, className, className, className);
            case "par-com-soma" -> """
                    @Test void findsPairWithSum() { assertArrayEquals(new int[]{1, 3}, new %s().parComSoma(new int[]{1, 2, 3, 4}, 6)); }
                    @Test void returnsEmptyArrayWhenNoPairExists() { assertEquals(0, new %s().parComSoma(new int[]{1, 2, 3}, 100).length); }
                    @Test void prefersTheLeftmostStartingIndex() { assertArrayEquals(new int[]{0, 3}, new %s().parComSoma(new int[]{1, 2, 3, 4}, 5)); }
                    @Test void singleElementHasNoPair() { assertEquals(0, new %s().parComSoma(new int[]{5}, 10).length); }
                    """.formatted(className, className, className, className);
            case "janela-maior-soma" -> """
                    @Test void findsBestWindowSum() { assertEquals(7, new %s().maiorSomaJanela(new int[]{1, 2, 3, 4}, 2)); }
                    @Test void largestSumCanBeNegative() { assertEquals(-3, new %s().maiorSomaJanela(new int[]{-1, -2, -3, -4}, 2)); }
                    @Test void windowCoveringWholeArray() { assertEquals(6, new %s().maiorSomaJanela(new int[]{2, 1, 3}, 3)); }
                    @Test void rejectsInvalidWindowSizes() { assertThrows(IllegalArgumentException.class, () -> new %s().maiorSomaJanela(new int[]{1, 2, 3}, 0)); assertThrows(IllegalArgumentException.class, () -> new %s().maiorSomaJanela(new int[]{1, 2, 3}, 4)); }
                    """.formatted(className, className, className, className, className, className);
            case "fibonacci" -> """
                    @Test void baseCases() { assertEquals(0L, new %s().fibonacci(0)); assertEquals(1L, new %s().fibonacci(1)); }
                    @Test void computesTenthNumber() { assertEquals(55L, new %s().fibonacci(10)); }
                    @Test void computesTwentiethNumber() { assertEquals(6765L, new %s().fibonacci(20)); }
                    @Test void negativeInputIsRejected() { assertThrows(IllegalArgumentException.class, () -> new %s().fibonacci(-1)); }
                    """.formatted(className, className, className, className, className);
            case "caminhos-escada" -> """
                    @Test void emptyStaircaseHasOnePath() { assertEquals(1L, new %s().caminhosEscada(0)); }
                    @Test void singleStepHasOnePath() { assertEquals(1L, new %s().caminhosEscada(1)); }
                    @Test void twoStepsHaveTwoPaths() { assertEquals(2L, new %s().caminhosEscada(2)); }
                    @Test void fiveStepStaircaseHasEightPaths() { assertEquals(8L, new %s().caminhosEscada(5)); }
                    @Test void negativeStepsAreRejected() { assertThrows(IllegalArgumentException.class, () -> new %s().caminhosEscada(-1)); }
                    """.formatted(className, className, className, className, className);
            case "busca-largura" -> """
                    @Test void directNeighborHasDistanceOne() { assertEquals(1, new %s().distancia(3, new int[][]{{0, 1}}, 0, 1)); }
                    @Test void sameVertexHasDistanceZero() { assertEquals(0, new %s().distancia(2, new int[][]{{0, 1}}, 1, 1)); }
                    @Test void unreachableVertexReturnsMinusOne() { assertEquals(-1, new %s().distancia(3, new int[][]{{0, 1}}, 0, 2)); }
                    @Test void multiHopPathUsesEveryEdge() { assertEquals(3, new %s().distancia(4, new int[][]{{0, 1}, {1, 2}, {2, 3}}, 0, 3)); }
                    """.formatted(className, className, className, className);
            case "menor-caminho" -> """
                    @Test void onlyPathFollowsTheSingleEdge() { assertEquals(java.util.List.of(0, 1), new %s().menorCaminho(2, new int[][]{{0, 1, 5}}, 0, 1)); }
                    @Test void cheaperIndirectRouteWins() { assertEquals(java.util.List.of(0, 1, 2), new %s().menorCaminho(3, new int[][]{{0, 1, 1}, {1, 2, 1}, {0, 2, 10}}, 0, 2)); }
                    @Test void unreachableDestinationYieldsEmptyList() { assertEquals(java.util.List.of(), new %s().menorCaminho(3, new int[][]{{0, 1, 1}}, 0, 2)); }
                    @Test void originEqualsDestinationYieldsSingleVertex() { assertEquals(java.util.List.of(1), new %s().menorCaminho(2, new int[][]{{0, 1, 3}}, 1, 1)); }
                    """.formatted(className, className, className, className);
            case "caixa-generica" -> """
                    @Test void storesAndReturnsTheValue() { assertEquals("abc", new %s.Caixa<>("abc").get()); }
                    @Test void mapTransformsTheValueIntoANewBox() { assertEquals(3, new %s.Caixa<>("abc").map(String::length).get()); }
                    @Test void originalBoxSurvivesMap() { %s.Caixa<String> caixa = new %s.Caixa<>("abc"); caixa.map(String::length); assertEquals("abc", caixa.get()); }
                    @Test void optionalReflectsNullValue() { assertTrue(new %s.Caixa<>(null).optional().isEmpty()); assertEquals("x", new %s.Caixa<>("x").optional().orElse(null)); }
                    """.formatted(className, className, className, className, className, className);
            case "processamento-pedidos" -> """
                    @Test void filtersByCategoryKeepingOrder() { %s.Pedido p1 = new %s.Pedido("Ana", "livros", 50.0); %s.Pedido p2 = new %s.Pedido("Bia", "brinquedos", 30.0); %s.Pedido p3 = new %s.Pedido("Caio", "livros", 20.0); assertEquals(java.util.List.of(p1, p3), new %s().filtrarPorCategoria(java.util.List.of(p1, p2, p3), "livros")); }
                    @Test void totalsEveryOrderValue() { %s.Pedido p1 = new %s.Pedido("Ana", "livros", 50.0); %s.Pedido p2 = new %s.Pedido("Bia", "brinquedos", 30.0); assertEquals(80.0, new %s().totalValor(java.util.List.of(p1, p2)), 1e-9); }
                    @Test void sortsByValueDescending() { %s.Pedido barato = new %s.Pedido("Ana", "livros", 10.0); %s.Pedido caro = new %s.Pedido("Bia", "livros", 90.0); assertEquals(java.util.List.of(caro, barato), new %s().ordenarMaisCarosPrimeiro(java.util.List.of(barato, caro))); }
                    @Test void groupsTotalsByCategory() { %s.Pedido p1 = new %s.Pedido("Ana", "livros", 50.0); %s.Pedido p2 = new %s.Pedido("Bia", "brinquedos", 30.0); %s.Pedido p3 = new %s.Pedido("Caio", "livros", 20.0); assertEquals(java.util.Map.of("livros", 70.0, "brinquedos", 30.0), new %s().totalPorCategoria(java.util.List.of(p1, p2, p3))); }
                    """.formatted(className, className, className, className, className, className, className, className, className, className, className, className, className, className, className, className, className, className, className, className, className, className, className, className);
            case "transformacao-dados" -> """
                    @Test void uppercasesAndSortsWords() { assertEquals(java.util.List.of("AVE", "CACHORRO", "GATO"), new %s().palavrasMaiusculasOrdenadas("gato cachorro ave")); }
                    @Test void ignoresExtraSpaces() { assertEquals(java.util.List.of("AB"), new %s().palavrasMaiusculasOrdenadas("  ab ")); }
                    @Test void findsFirstLongWord() { assertEquals("baleia", new %s().primeiraPalavraAcimaDe("um baleia azul", 4).orElse(null)); }
                    @Test void firstLongWordEmptyWhenNoneMatches() { assertTrue(new %s().primeiraPalavraAcimaDe("um gato", 10).isEmpty()); }
                    @Test void countsWordsByLength() { assertEquals(java.util.Map.of(2, 2L, 4, 1L), new %s().contagemPorTamanho("um gato")); }
                    """.formatted(className, className, className, className, className);
            case "consulta-opcional" -> """
                    @Test void findsStoredValue() { %s repo = new %s(); repo.adicionar("user", "ana"); assertEquals("ana", repo.buscar("user").orElse(null)); }
                    @Test void absentKeyYieldsEmptyOptional() { assertTrue(new %s().buscar("nope").isEmpty()); }
                    @Test void orElseProvidesDefault() { assertEquals("guest", new %s().buscarOuPadrao("nope", "guest")); }
                    @Test void orElseGetRunsFactoryOnlyWhenAbsent() { %s repo = new %s(); repo.adicionar("k", "v"); java.util.concurrent.atomic.AtomicBoolean ran = new java.util.concurrent.atomic.AtomicBoolean(); assertEquals("v", repo.buscarOuCriar("k", () -> { ran.set(true); return "novo"; })); assertFalse(ran.get()); assertEquals("novo", repo.buscarOuCriar("other", () -> "novo")); }
                    @Test void mapProcessesPresentValue() { %s repo = new %s(); repo.adicionar("user", "ana"); assertEquals("ANA", repo.valorProcessado("user", String::toUpperCase).orElse(null)); assertTrue(repo.valorProcessado("nope", String::toUpperCase).isEmpty()); }
                    """.formatted(className, className, className, className, className, className, className, className);
            case "contador-seguro" -> """
                    @Test void incrementsAccumulate() { %s contador = new %s(); contador.incrementar(); contador.incrementar(); assertEquals(2, contador.get()); }
                    @Test void incrementarVezesAddsMany() { %s contador = new %s(); contador.incrementarVezes(5); assertEquals(5, contador.get()); }
                    @Test void concurrentIncrementsLoseNothing() throws InterruptedException { %s contador = new %s(); Thread[] threads = new Thread[8]; for (int i = 0; i < threads.length; i++) { threads[i] = new Thread(() -> contador.incrementarVezes(1000)); } for (Thread t : threads) { t.start(); } for (Thread t : threads) { t.join(); } assertEquals(8000, contador.get()); }
                    """.formatted(className, className, className, className, className, className);
            case "mapeador-campos" -> """
                    static class OrigemPessoa { private String nome = "Ana"; private int idade = 30; public String getNome() { return nome; } public int getIdade() { return idade; } }
                    static class DestinoPessoa { private String nome; private int idade; public String getNome() { return nome; } public int getIdade() { return idade; } }
                    @Test void copiesMatchingFieldsByNameAndType() { OrigemPessoa origem = new OrigemPessoa(); DestinoPessoa destino = new DestinoPessoa(); new %s().copiar(origem, destino); assertEquals("Ana", destino.getNome()); assertEquals(30, destino.getIdade()); }
                    @Test void nonMatchingFieldsStayUnchanged() { OrigemPessoa origem = new OrigemPessoa(); DestinoPessoa destino = new DestinoPessoa(); new %s().copiar(origem, destino); assertNotNull(destino.getNome()); }
                    @Test void nullArgumentsAreRejected() { assertThrows(IllegalArgumentException.class, () -> new %s().copiar(null, new DestinoPessoa())); assertThrows(IllegalArgumentException.class, () -> new %s().copiar(new OrigemPessoa(), null)); }
                    """.formatted(className, className, className, className);
            case "validador-senha" -> """
                    @Test void acceptsStrongPassword() { assertTrue(new %s().valida("Abcdefg1!")); }
                    @Test void rejectsShortPassword() { assertFalse(new %s().valida("Ab1!abc")); }
                    @Test void rejectsMissingDigitOrSpecial() { assertFalse(new %s().valida("abcdefghij")); assertFalse(new %s().valida("abcdefg1ij")); }
                    @Test void rejectsNullOrBlankOrSpaces() { assertFalse(new %s().valida(null)); assertFalse(new %s().valida(" ")); assertFalse(new %s().valida("Abcd1 ef!")); }
                    @Test void scoresEachRule() { assertEquals(4, new %s().pontuacao("Abcdefg1!")); assertEquals(2, new %s().pontuacao("Abc1")); assertEquals(0, new %s().pontuacao(null)); }
                    """.formatted(className, className, className, className, className, className, className, className, className, className);
            case "extrato-conta" -> """
                    @Test void accumulatesPositiveAndNegativeTransactions() { %s conta = new %s(); conta.registrar("Depósito", 100.0); conta.registrar("Saque", -30.0); assertEquals(70.0, conta.getSaldo(), 1e-9); }
                    @Test void extratoRecordsLinesInOrder() { %s conta = new %s(); conta.registrar("Depósito", 100.0); conta.registrar("Saque", -30.0); assertEquals(java.util.List.of("Depósito: 100.0", "Saque: -30.0"), conta.getExtrato()); }
                    @Test void blankOrZeroEntriesAreRejected() { %s conta = new %s(); assertThrows(IllegalArgumentException.class, () -> conta.registrar("", 10.0)); assertThrows(IllegalArgumentException.class, () -> conta.registrar("ok", 0.0)); }
                    @Test void exposedExtratoIsImmutable() { %s conta = new %s(); conta.registrar("Depósito", 1.0); assertThrows(UnsupportedOperationException.class, () -> conta.getExtrato().add("hack")); }
                    """.formatted(className, className, className, className, className, className, className, className);
            case "processador-pagamento" -> """
                    static class GatewayFalso implements %s.Gateway { int chamadas; boolean resultado = true; public boolean autorizar(String id, double valor) { chamadas++; return resultado; } }
                    @Test void approvedPaymentIncrementsCounter() { GatewayFalso gateway = new GatewayFalso(); %s processador = new %s(gateway); assertTrue(processador.processar("ORD-1", 99.9)); assertEquals(1, processador.getAprovados()); assertEquals(1, gateway.chamadas); }
                    @Test void rejectedPaymentCountsAsRefused() { GatewayFalso gateway = new GatewayFalso(); gateway.resultado = false; %s processador = new %s(gateway); assertFalse(processador.processar("ORD-2", 10.0)); assertEquals(1, processador.getReprovados()); }
                    @Test void invalidInputNeverReachesTheGateway() { GatewayFalso gateway = new GatewayFalso(); %s processador = new %s(gateway); assertThrows(IllegalArgumentException.class, () -> processador.processar("", 10.0)); assertThrows(IllegalArgumentException.class, () -> processador.processar("ORD", -1.0)); assertEquals(0, gateway.chamadas); }
                    @Test void nullGatewayIsRejected() { assertThrows(IllegalArgumentException.class, () -> new %s(null)); }
                    """.formatted(className, className, className, className, className, className, className, className);
            case "calculadora-robusta" -> """
                    @Test void dividesNormally() { assertEquals(5.0, new %s().dividir(10.0, 2.0), 1e-9); }
                    @Test void divisionByZeroThrows() { assertThrows(ArithmeticException.class, () -> new %s().dividir(1.0, 0.0)); }
                    @Test void squareRootOfNegativeThrows() { assertThrows(IllegalArgumentException.class, () -> new %s().raizQuadrada(-1.0)); assertEquals(3.0, new %s().raizQuadrada(9.0), 1e-9); }
                    @Test void averageOfEmptyOrNullThrows() { assertThrows(IllegalArgumentException.class, () -> new %s().media(null)); assertThrows(IllegalArgumentException.class, () -> new %s().media(new double[]{})); assertEquals(2.0, new %s().media(new double[]{1.0, 3.0}), 1e-9); }
                    """.formatted(className, className, className, className, className, className, className);
            case "analise-notas" -> """
                    @Test void computesSimpleAverage() { assertEquals(7.0, new %s().media(java.util.List.of(8.0, 6.0)), 1e-9); }
                    @Test void emptyOrNullListThrowsOnAverage() { assertThrows(IllegalArgumentException.class, () -> new %s().media(null)); assertThrows(IllegalArgumentException.class, () -> new %s().media(java.util.List.of())); }
                    @Test void approvalThresholdIsSeven() { %s analise = new %s(); assertTrue(analise.aprovado(7.0)); assertFalse(analise.aprovado(6.9)); }
                    @Test void outOfScaleGradeThrows() { assertThrows(IllegalArgumentException.class, () -> new %s().aprovado(11.0)); assertThrows(IllegalArgumentException.class, () -> new %s().aprovado(-0.5)); }
                    @Test void menorNotaHandlesEmptyAndValues() { assertTrue(new %s().menorNota(java.util.List.of()).isEmpty()); assertEquals(6.0, new %s().menorNota(java.util.List.of(8.0, 6.0)).orElse(null), 1e-9); assertThrows(IllegalArgumentException.class, () -> new %s().menorNota(null)); }
                    """.formatted(className, className, className, className, className, className, className, className, className, className);
            case "refatorar-relatorio" -> """
                    @Test void formatsSummaryWithTotalAndAverage() { assertEquals("3 linhas; total=6.0; media=2.0", new %s().resumo(java.util.List.of("1", "2", "3"))); }
                    @Test void blankLinesAreIgnored() { assertEquals("2 linhas; total=3.0; media=1.5", new %s().resumo(java.util.List.of("1", " ", "2"))); }
                    @Test void nullListThrows() { assertThrows(IllegalArgumentException.class, () -> new %s().resumo(null)); }
                    @Test void emptyListThrows() { assertThrows(IllegalArgumentException.class, () -> new %s().resumo(java.util.List.of())); }
                    @Test void allBlankListThrows() { assertThrows(IllegalArgumentException.class, () -> new %s().resumo(java.util.List.of(" ", ""))); }
                    """.formatted(className, className, className, className, className, className);
            default -> "@Test void starterCompiles() { assertNotNull(new %s()); }".formatted(className);
        };
        return "package br.com.eyecode.challenge;\n\nimport org.junit.jupiter.api.Test;\nimport static org.junit.jupiter.api.Assertions.*;\n\nclass " + className + "Test {\n    " + tests.replace("\n", "\n    ") + "\n}\n";
    }

    private static String challengeSource(String id, String file) {
        String resource = "/challenges/" + id + "/" + file;
        try (var input = ChallengeWorkspaceService.class.getResourceAsStream(resource)) {
            if (input == null) throw new IllegalStateException("Recurso do desafio ausente: " + resource);
            return new String(input.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException exception) {
            throw new IllegalStateException("Não foi possível ler o recurso do desafio: " + resource, exception);
        }
    }

    private static void write(Path file, String content) {
        try {
            Files.createDirectories(file.getParent());
            Files.writeString(file, content, StandardCharsets.UTF_8);
        } catch (IOException exception) {
            throw new IllegalStateException("Failed to write challenge file: " + file, exception);
        }
    }
}
