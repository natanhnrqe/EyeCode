package com.eyecode.lessons.practice;

import com.eyecode.editor.intelligence.document.DocumentSnapshot;
import com.eyecode.editor.intelligence.document.TextRange;
import com.eyecode.editor.v2.language.java.lexer.JavaTokenStream;
import com.eyecode.editor.v2.language.java.model.JavaClassModel;
import com.eyecode.editor.v2.language.java.model.JavaFileModel;
import com.eyecode.editor.v2.language.java.model.JavaMethodModel;
import com.eyecode.editor.v2.language.java.model.JavaVariableModel;
import com.eyecode.editor.v2.language.java.parser.JavaParser;
import com.eyecode.editor.v2.language.java.parser.ParserException;
import com.eyecode.language.ast.AstNode;
import com.eyecode.language.ast.AstNodeKind;
import com.eyecode.language.ast.AstNodes;
import com.eyecode.language.Token;
import com.eyecode.language.java.JavaLexerService;
import com.eyecode.language.java.JavaTokenType;
import com.eyecode.lessons.content.LessonPractice;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.function.ToIntFunction;

public final class PracticeValidator {
    private static final String INTEGER_SCORE = "integer-score";
    private static final String VARIABLES_DECLARE_SCORE = "variables-declare-score";
    private static final String VARIABLES_CHANGE_SCORE = "variables-change-score";
    private static final String VARIABLES_PRINT_SCORE = "variables-print-score";
    private static final String STRINGS_TEXT = "strings-text";
    private static final String ARITHMETIC_CALCULATION = "arithmetic-calculation";
    private static final String ASSIGNMENT_UPDATE = "assignment-update";
    private static final String COMPARISON_LOGIC = "comparison-logic";
    private static final List<List<String>> POINT_UPDATES = List.of(
            List.of("int", "pontos", "=", "10", ";"), List.of("pontos", "+=", "10", ";"),
            List.of("pontos", "++", ";"), List.of("pontos", "-=", "1", ";"), List.of("pontos", "--", ";"));

    private record Assessment(PracticeVerificationResult verification, int completedSteps) { }

    private final JavaLexerService lexerService;

    public PracticeValidator() {
        this(new JavaLexerService());
    }

    PracticeValidator(JavaLexerService lexerService) {
        this.lexerService = lexerService;
    }

    public PracticeVerificationResult verify(LessonPractice practice, String source) {
        if (practice == null) {
            throw new IllegalArgumentException("Unsupported practice");
        }
        if (practice.expectedOutput() != null) return result(PracticeVerificationStatus.RUN_REQUIRED);
        return withSuccessFeedback(practice, assessCode(practice, source).verification());
    }

    public static List<String> guideSteps(LessonPractice practice) {
        var expected = practice.expectedOutput();
        if (expected != null) {
            var steps = new ArrayList<String>();
            steps.add("Execute a versão atual do código até o programa terminar.");
            for (String line : expected.requiredLines()) {
                steps.add("Na linha " + steps.size() + " do console, imprima “" + line + "”.");
            }
            for (int i = 0; i < expected.additionalLines(); i++) steps.add("Imprima mais uma linha com uma mensagem sua.");
            int count = steps.size() - 1;
            steps.set(count, steps.get(count) + (count == 1
                    ? " Essa deve ser a única linha." : " A saída deve ter " + count + " linhas ao todo."));
            return List.copyOf(steps);
        }
        return switch (practice.id()) {
            case INTEGER_SCORE -> List.of(
                    "Declare uma variável `int` chamada `score` dentro de `main`.",
                    "Inicialize `score` com `100` na declaração.");
            case VARIABLES_DECLARE_SCORE -> List.of(
                    "Declare `int score` dentro de `main`.",
                    "Dê a `score` o valor inicial `10`.");
            case VARIABLES_CHANGE_SCORE -> List.of(
                    "Mantenha a variável `int score` dentro de `main`.",
                    "Depois da declaração, atribua `25` a `score`.");
            case VARIABLES_PRINT_SCORE -> List.of(
                    "Mantenha a variável `int score` dentro de `main`.",
                    "Imprima o valor de `score` com `System.out.println(score)`.");
            case STRINGS_TEXT -> List.of(
                    "Declare `char letra` com o caractere `'B'`.",
                    "Declare `String nome` com o texto `\"Bia\"`.",
                    "Imprima o valor da variável `nome`.");
            case ARITHMETIC_CALCULATION -> List.of(
                    "Declare uma variável do tipo `int` chamada `total`.",
                    "Use `8 + 2 - 3 * 4 / 2 % 3` como valor inicial de `total`.");
            case ASSIGNMENT_UPDATE -> List.of(
                    "Comece com `int pontos = 10;`.",
                    "Some dez com `pontos += 10;`.",
                    "Acrescente um com `pontos++;`.",
                    "Subtraia um com `pontos -= 1;`.",
                    "Diminua mais um com `pontos--;`.");
            case COMPARISON_LOGIC -> List.of(
                    "Declare uma nova variável do tipo `boolean` para o resultado.",
                    "Guarde nela a condição `nota >= 60 && ativo`.");
            default -> List.of();
        };
    }

    public int completedGuideSteps(LessonPractice practice, String source, String stdout) {
        return (practice.expectedOutput() == null ? assessCode(practice, source) : assessOutput(practice, stdout)).completedSteps();
    }

    private Assessment assessCode(LessonPractice practice, String source) {
        return switch (practice.id()) {
            case INTEGER_SCORE -> verifyIntegerScore(source);
            case VARIABLES_DECLARE_SCORE -> verifyDeclaration(source);
            case VARIABLES_CHANGE_SCORE -> verifyAssignment(source);
            case VARIABLES_PRINT_SCORE -> verifyPrintVariable(source);
            case STRINGS_TEXT -> verifyStrings(source);
            case ARITHMETIC_CALCULATION -> verifyStatements(source, 2, statements -> {
                        if (statements.contains(List.of("int", "total", "=", "8", "+", "2", "-", "3", "*", "4", "/", "2", "%", "3", ";"))) return 2;
                        return statements.stream().anyMatch(statement -> statement.size() > 2
                                && statement.subList(0, 2).equals(List.of("int", "total"))
                                && ("=".equals(statement.get(2)) || ";".equals(statement.get(2)))) ? 1 : 0;
                    },
                    new PracticeVerificationResult(PracticeVerificationStatus.WRONG_INITIALIZER,
                            "Confira se você declarou `int total` e usou a expressão do enunciado como valor inicial."));
            case ASSIGNMENT_UPDATE -> verifyStatements(source, POINT_UPDATES.size(), PracticeValidator::pointUpdatePrefix,
                    new PracticeVerificationResult(PracticeVerificationStatus.WRONG_ASSIGNMENT,
                            "Comece com `int pontos = 10` e aplique, na ordem do enunciado, as quatro alterações em `pontos`."));
            case COMPARISON_LOGIC -> verifyStatements(source, 2, PracticeValidator::comparisonPrefix,
                    new PracticeVerificationResult(PracticeVerificationStatus.MISSING_COMPARISON,
                            "Guarde `nota >= 60 && ativo` em uma variável `boolean`. As duas condições precisam estar juntas."));
            default -> throw new IllegalArgumentException("Unsupported practice");
        };
    }

    public PracticeVerificationResult verifyOutput(LessonPractice practice, String stdout) {
        return withSuccessFeedback(practice, assessOutput(practice, stdout).verification());
    }

    private Assessment assessOutput(LessonPractice practice, String stdout) {
        var expected = practice.expectedOutput();
        if (expected == null) throw new IllegalArgumentException("Prática sem saída esperada");
        if (stdout == null) return assessment(PracticeVerificationStatus.RUN_REQUIRED, 0);
        List<String> actual = stdout.lines().toList();
        int expectedCount = expected.requiredLines().size() + expected.additionalLines();
        if (actual.isEmpty()) return new Assessment(new PracticeVerificationResult(PracticeVerificationStatus.MISSING_OUTPUT,
                "O programa terminou sem escrever no console. Confira a instrução que deve imprimir a mensagem."), 1);
        for (int i = 0; i < Math.min(expected.requiredLines().size(), actual.size()); i++) {
            String required = expected.requiredLines().get(i);
            if (!required.equals(actual.get(i))) {
                String observed = actual.get(i);
                if (observed.length() > 80) observed = observed.substring(0, 80) + "…";
                return new Assessment(new PracticeVerificationResult(PracticeVerificationStatus.WRONG_OUTPUT,
                        "Na linha " + (i + 1) + ", esperava “" + required + "” e apareceu “" + observed + "”."), i + 1);
            }
        }
        if (actual.size() != expectedCount || actual.stream().anyMatch(String::isBlank)) {
            int linesBeforeMismatch = (int) actual.stream().takeWhile(line -> !line.isBlank()).count();
            return new Assessment(new PracticeVerificationResult(
                    expectedCount == 2 && actual.size() == 1 ? PracticeVerificationStatus.MISSING_SECOND_OUTPUT : PracticeVerificationStatus.WRONG_OUTPUT,
                    "Confira a saída. O exercício pede " + (expectedCount == 1 ? "uma linha." : expectedCount + " linhas com texto.")),
                    Math.min(1 + linesBeforeMismatch, expectedCount));
        }
        return assessment(PracticeVerificationStatus.SUCCESS, 1 + expectedCount);
    }

    private Assessment verifyDeclaration(String source) {
        JavaFileModel model;
        try { model = parse(source); } catch (ParserException exception) { return assessment(PracticeVerificationStatus.SYNTAX_ERROR, 0); }
        JavaMethodModel main = mainMethod(model);
        if (main == null) return assessment(PracticeVerificationStatus.INVALID_CONTEXT, 0);
        JavaVariableModel score = localVariable(main, "score");
        if (score == null) return assessment(PracticeVerificationStatus.MISSING_DECLARATION, 0);
        if (!"int".equals(score.getType())) return assessment(PracticeVerificationStatus.WRONG_TYPE, 0);
        return hasLiteralInitializer(model.getAstRoot(), score.getRange(), "10")
                ? assessment(PracticeVerificationStatus.SUCCESS, 2) : assessment(PracticeVerificationStatus.WRONG_INITIALIZER, 1);
    }

    private Assessment verifyAssignment(String source) {
        JavaFileModel model;
        try { model = parse(source); } catch (ParserException exception) { return assessment(PracticeVerificationStatus.SYNTAX_ERROR, 0); }
        JavaMethodModel main = mainMethod(model);
        if (main == null) return assessment(PracticeVerificationStatus.INVALID_CONTEXT, 0);
        JavaVariableModel score = localVariable(main, "score");
        if (score == null) return assessment(PracticeVerificationStatus.MISSING_DECLARATION, 0);
        if (!"int".equals(score.getType())) return assessment(PracticeVerificationStatus.WRONG_TYPE, 0);
        boolean found = AstNodes.descendants(model.getAstRoot()).stream()
                .filter(n -> n.kind() == AstNodeKind.ASSIGNMENT_EXPRESSION && main.getRange().contains(n.range()))
                .filter(n -> n.range().startOffset() >= score.getRange().endOffset())
                .anyMatch(n -> n.children().size() == 3 && isName(n.children().get(0), "score")
                        && tokenText(n.children().get(1), "=") && tokenText(n.children().get(2), "25"));
        return found ? assessment(PracticeVerificationStatus.SUCCESS, 2) : assessment(PracticeVerificationStatus.MISSING_ASSIGNMENT, 1);
    }

    private Assessment verifyPrintVariable(String source) {
        JavaFileModel model;
        try { model = parse(source); } catch (ParserException exception) { return assessment(PracticeVerificationStatus.SYNTAX_ERROR, 0); }
        JavaMethodModel main = mainMethod(model);
        if (main == null) return assessment(PracticeVerificationStatus.INVALID_CONTEXT, 0);
        JavaVariableModel score = localVariable(main, "score");
        if (score == null) return assessment(PracticeVerificationStatus.MISSING_DECLARATION, 0);
        if (!"int".equals(score.getType())) return assessment(PracticeVerificationStatus.WRONG_TYPE, 0);
        return printsVariable(model, main, score)
                ? assessment(PracticeVerificationStatus.SUCCESS, 2) : assessment(PracticeVerificationStatus.MISSING_OUTPUT, 1);
    }

    private Assessment verifyStrings(String source) {
        JavaFileModel model;
        try { model = parse(source); } catch (ParserException exception) { return assessment(PracticeVerificationStatus.SYNTAX_ERROR, 0); }
        JavaMethodModel main = mainMethod(model);
        if (main == null) return assessment(PracticeVerificationStatus.INVALID_CONTEXT, 0);
        JavaVariableModel letra = localVariable(main, "letra");
        JavaVariableModel nome = localVariable(main, "nome");
        if (letra == null || !"char".equals(letra.getType()) || !hasLiteralInitializer(model.getAstRoot(), letra.getRange(), "'B'")) {
            return assessment(PracticeVerificationStatus.WRONG_INITIALIZER, 0);
        }
        if (nome == null || !"String".equals(nome.getType()) || !hasLiteralInitializer(model.getAstRoot(), nome.getRange(), "\"Bia\"")) {
            return assessment(PracticeVerificationStatus.WRONG_INITIALIZER, 1);
        }
        return printsVariable(model, main, nome)
                ? assessment(PracticeVerificationStatus.SUCCESS, 3) : assessment(PracticeVerificationStatus.MISSING_OUTPUT, 2);
    }

    private Assessment verifyStatements(String source, int total, ToIntFunction<List<List<String>>> prefix,
                                        PracticeVerificationResult mismatch) {
        JavaFileModel model;
        try { model = parse(source); } catch (ParserException exception) { return assessment(PracticeVerificationStatus.SYNTAX_ERROR, 0); }
        JavaMethodModel main = mainMethod(model);
        if (main == null) return assessment(PracticeVerificationStatus.INVALID_CONTEXT, 0);
        var block = AstNodes.descendants(model.getAstRoot()).stream()
                .filter(node -> node.kind() == AstNodeKind.BLOCK && main.getRange().contains(node.range()))
                .findFirst().orElse(null);
        if (block == null) return assessment(PracticeVerificationStatus.INVALID_CONTEXT, 0);
        var tokens = lexerService.lex(DocumentSnapshot.oneShot(source)).tokens().stream()
                .filter(token -> token.type() != JavaTokenType.WHITESPACE && token.type() != JavaTokenType.COMMENT).toList();
        var statements = block.children().stream().map(statement -> tokens.stream()
                .filter(token -> statement.range().contains(token.range())).map(Token::text).toList()).toList();
        int completed = prefix.applyAsInt(statements);
        return completed == total ? assessment(PracticeVerificationStatus.SUCCESS, total) : new Assessment(mismatch, completed);
    }

    private static int pointUpdatePrefix(List<List<String>> statements) {
        int completed = POINT_UPDATES.size();
        while (completed > 0 && Collections.indexOfSubList(statements, POINT_UPDATES.subList(0, completed)) < 0) completed--;
        return completed;
    }

    private static int comparisonPrefix(List<List<String>> statements) {
        var declarations = statements.stream().filter(statement -> statement.size() > 2
                && statement.getFirst().equals("boolean") && !statement.get(1).equals("ativo")
                && ("=".equals(statement.get(2)) || ";".equals(statement.get(2)))).toList();
        if (declarations.stream().anyMatch(statement -> statement.subList(2, statement.size())
                .equals(List.of("=", "nota", ">=", "60", "&&", "ativo", ";")))) return 2;
        return declarations.isEmpty() ? 0 : 1;
    }

    private static JavaVariableModel localVariable(JavaMethodModel main, String name) {
        return main.getLocalVariables().stream().filter(variable -> name.equals(variable.getName())).findFirst().orElse(null);
    }

    private static boolean printsVariable(JavaFileModel model, JavaMethodModel main, JavaVariableModel variable) {
        return AstNodes.descendants(model.getAstRoot()).stream().filter(node -> node.kind() == AstNodeKind.METHOD_CALL_EXPRESSION)
                .filter(node -> main.getRange().contains(node.range()) && node.range().startOffset() >= variable.getRange().endOffset())
                .anyMatch(node -> node.children().size() == 2 && isSystemOutPrintln(node.children().getFirst())
                        && isName(node.children().get(1), variable.getName()));
    }

    private static JavaMethodModel mainMethod(JavaFileModel model) {
        return model.getTypes().stream().filter(t -> "Main".equals(t.getName())).findFirst().flatMap(t -> t.getMethods().stream().filter(m -> "main".equals(m.getName())).findFirst()).orElse(null);
    }

    private static boolean tokenText(AstNode node, String text) { return node.token() != null && text.equals(node.token().text()); }

    private static String successMessage(LessonPractice practice) {
        if (practice.feedback() != null) return practice.feedback().successMessage();
        String instruction = practice.instruction().stream().map(content -> content.text()).collect(java.util.stream.Collectors.joining());
        if (instruction.isBlank()) return result(PracticeVerificationStatus.SUCCESS).message();
        return "Correto. Você concluiu a tarefa: " + instruction;
    }

    private static PracticeVerificationResult withSuccessFeedback(LessonPractice practice, PracticeVerificationResult verification) {
        return verification.successful() ? new PracticeVerificationResult(verification.status(), successMessage(practice)) : verification;
    }

    private static Assessment assessment(PracticeVerificationStatus status, int completedSteps) {
        return new Assessment(result(status), completedSteps);
    }

    private Assessment verifyIntegerScore(String source) {
        JavaFileModel model;
        try {
            model = parse(source);
        } catch (ParserException exception) {
            return assessment(PracticeVerificationStatus.SYNTAX_ERROR, 0);
        }

        JavaClassModel mainClass = model.getTypes().stream()
                .filter(type -> "Main".equals(type.getName()))
                .findFirst().orElse(null);
        if (mainClass == null) return assessment(PracticeVerificationStatus.INVALID_CONTEXT, 0);

        JavaMethodModel main = mainClass.getMethods().stream()
                .filter(method -> "main".equals(method.getName()))
                .findFirst().orElse(null);
        if (main == null) return assessment(PracticeVerificationStatus.INVALID_CONTEXT, 0);

        JavaVariableModel score = main.getLocalVariables().stream()
                .filter(variable -> "score".equals(variable.getName()))
                .findFirst().orElse(null);
        if (score != null) {
            if (!"int".equals(score.getType())) return assessment(PracticeVerificationStatus.WRONG_TYPE, 0);
            if (!hasLiteralInitializer(model.getAstRoot(), score.getRange(), "100")) {
                return assessment(PracticeVerificationStatus.WRONG_INITIALIZER, 1);
            }
            return assessment(PracticeVerificationStatus.SUCCESS, 2);
        }

        if (hasScoreOutsideMain(model, mainClass, main)) return assessment(PracticeVerificationStatus.INVALID_CONTEXT, 0);
        if (main.getLocalVariables().stream().anyMatch(variable -> "int".equals(variable.getType()))) {
            return assessment(PracticeVerificationStatus.WRONG_NAME, 0);
        }
        return assessment(PracticeVerificationStatus.MISSING_DECLARATION, 0);
    }

    private JavaFileModel parse(String source) {
        String safeSource = source == null ? "" : source;
        return new JavaParser(new JavaTokenStream(
                lexerService.lex(DocumentSnapshot.oneShot(safeSource)).tokens(), safeSource)).parse();
    }

    private static boolean hasScoreOutsideMain(JavaFileModel model, JavaClassModel mainClass,
                                               JavaMethodModel main) {
        if (mainClass.getFields().stream().anyMatch(field -> "score".equals(field.getName()))) return true;
        return model.getTypes().stream()
                .flatMap(type -> type.getMethods().stream())
                .filter(method -> method != main)
                .flatMap(method -> method.getLocalVariables().stream())
                .anyMatch(variable -> "score".equals(variable.getName()));
    }

    private static boolean hasLiteralInitializer(AstNode root, TextRange variableRange, String expected) {
        if (root == null) return false;
        return AstNodes.descendants(root).stream()
                .filter(node -> node.kind() == AstNodeKind.LOCAL_VARIABLE_DECLARATION)
                .filter(node -> node.range().contains(variableRange))
                .flatMap(node -> node.children().stream())
                .filter(node -> node.kind() == AstNodeKind.DECLARATOR && node.range().contains(variableRange))
                .flatMap(node -> node.children().stream())
                .anyMatch(node -> node.kind() == AstNodeKind.LITERAL_EXPRESSION
                        && node.token() != null
                        && expected.equals(node.token().text()));
    }

    private static boolean isSystemOutPrintln(AstNode target) {
        return isFieldAccess(target, "println")
                && isFieldAccess(target.children().getFirst(), "out")
                && isName(target.children().getFirst().children().getFirst(), "System");
    }

    private static boolean isFieldAccess(AstNode node, String member) {
        return node.kind() == AstNodeKind.FIELD_ACCESS_EXPRESSION
                && node.children().size() == 2
                && isName(node.children().get(1), member);
    }

    private static boolean isName(AstNode node, String expected) {
        return node.kind() == AstNodeKind.NAME_EXPRESSION
                && node.token() != null
                && expected.equals(node.token().text());
    }

    private static PracticeVerificationResult result(PracticeVerificationStatus status) {
        return new PracticeVerificationResult(status, switch (status) {
            case SUCCESS -> "Prática concluída corretamente.";
            case SYNTAX_ERROR -> "O código Java ainda está incompleto ou possui um erro de sintaxe.";
            case INVALID_CONTEXT -> "Mantenha o código pedido dentro do método `main`.";
            case MISSING_DECLARATION -> "Não encontrei a declaração pedida dentro de `main`.";
            case WRONG_TYPE -> "Revise o tipo pedido para a variável.";
            case WRONG_NAME -> "Revise o nome pedido para a variável.";
            case WRONG_INITIALIZER -> "Revise o valor inicial pedido para a variável.";
            case MISSING_OUTPUT -> "Adicione uma instrução `System.out.println` dentro de `main`.";
            case WRONG_OUTPUT -> "Revise o texto exibido e a ordem das instruções `println`.";
            case MISSING_SECOND_OUTPUT -> "Adicione uma segunda instrução `System.out.println` dentro de `main`.";
            case MISSING_ASSIGNMENT -> "Faça a atribuição solicitada dentro de `main`.";
            case WRONG_ASSIGNMENT -> "Revise o valor atribuído à variável.";
            case MISSING_OPERATOR -> "Use todos os operadores pedidos na expressão.";
            case MISSING_COMPARISON -> "Adicione a comparação solicitada e combine seu resultado lógico.";
            case MISSING_LOGICAL_OPERATOR -> "Adicione um operador lógico à condição.";
            case RUN_REQUIRED -> "Execute o código desta etapa e confira a saída da versão atual.";
            case RUN_FAILED -> "Confira o erro em Problemas ou em Saída, ajuste o código e execute de novo.";
        });
    }
}
