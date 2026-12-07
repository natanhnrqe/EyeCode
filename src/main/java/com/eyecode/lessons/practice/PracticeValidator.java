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

import java.util.List;
import java.util.function.Predicate;

public final class PracticeValidator {
    private static final String INTEGER_SCORE = "integer-score";
    private static final String VARIABLES_DECLARE_SCORE = "variables-declare-score";
    private static final String VARIABLES_CHANGE_SCORE = "variables-change-score";
    private static final String VARIABLES_PRINT_SCORE = "variables-print-score";
    private static final String STRINGS_TEXT = "strings-text";
    private static final String ARITHMETIC_CALCULATION = "arithmetic-calculation";
    private static final String ASSIGNMENT_UPDATE = "assignment-update";
    private static final String COMPARISON_LOGIC = "comparison-logic";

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

        PracticeVerificationResult verification = switch (practice.id()) {
            case INTEGER_SCORE -> verifyIntegerScore(source);
            case VARIABLES_DECLARE_SCORE -> verifyDeclaration(source, "score", "int", "10");
            case VARIABLES_CHANGE_SCORE -> verifyAssignment(source, "score", "25");
            case VARIABLES_PRINT_SCORE -> verifyPrintVariable(source, "score");
            case STRINGS_TEXT -> verifyStrings(source);
            case ARITHMETIC_CALCULATION -> verifyStatements(source,
                    statements -> statements.contains(List.of("int", "total", "=", "8", "+", "2", "-", "3", "*", "4", "/", "2", "%", "3", ";")),
                    new PracticeVerificationResult(PracticeVerificationStatus.WRONG_INITIALIZER,
                            "Confira se você declarou `int total` e usou a expressão do enunciado como valor inicial."));
            case ASSIGNMENT_UPDATE -> verifyStatements(source, PracticeValidator::hasPointUpdates,
                    new PracticeVerificationResult(PracticeVerificationStatus.WRONG_ASSIGNMENT,
                            "Comece com `int pontos = 10` e aplique, na ordem do enunciado, as quatro alterações em `pontos`."));
            case COMPARISON_LOGIC -> verifyStatements(source, statements -> statements.stream().anyMatch(statement ->
                            statement.size() == 9 && statement.getFirst().equals("boolean")
                                    && statement.subList(2, 9).equals(List.of("=", "nota", ">=", "60", "&&", "ativo", ";"))),
                    new PracticeVerificationResult(PracticeVerificationStatus.MISSING_COMPARISON,
                            "Guarde `nota >= 60 && ativo` em uma variável `boolean`. As duas condições precisam estar juntas."));
            default -> throw new IllegalArgumentException("Unsupported practice");
        };
        return verification.successful()
                ? new PracticeVerificationResult(verification.status(), successMessage(practice)) : verification;
    }

    public PracticeVerificationResult verifyOutput(LessonPractice practice, String stdout) {
        var expected = practice.expectedOutput();
        if (expected == null) throw new IllegalArgumentException("Prática sem saída esperada");
        if (stdout == null) return result(PracticeVerificationStatus.RUN_REQUIRED);
        List<String> actual = stdout.lines().toList();
        int expectedCount = expected.requiredLines().size() + expected.additionalLines();
        if (actual.isEmpty()) return new PracticeVerificationResult(PracticeVerificationStatus.MISSING_OUTPUT,
                "O programa terminou sem escrever no console. Confira a instrução que deve imprimir a mensagem.");
        for (int i = 0; i < Math.min(expected.requiredLines().size(), actual.size()); i++) {
            String required = expected.requiredLines().get(i);
            if (!required.equals(actual.get(i))) {
                String observed = actual.get(i);
                if (observed.length() > 80) observed = observed.substring(0, 80) + "…";
                return new PracticeVerificationResult(PracticeVerificationStatus.WRONG_OUTPUT,
                        "Na linha " + (i + 1) + ", esperava “" + required + "” e apareceu “" + observed + "”.");
            }
        }
        if (actual.size() != expectedCount || actual.stream().anyMatch(String::isBlank)) {
            return new PracticeVerificationResult(
                    expectedCount == 2 && actual.size() == 1 ? PracticeVerificationStatus.MISSING_SECOND_OUTPUT : PracticeVerificationStatus.WRONG_OUTPUT,
                    "Confira a saída. O exercício pede " + (expectedCount == 1 ? "uma linha." : expectedCount + " linhas com texto."));
        }
        return new PracticeVerificationResult(PracticeVerificationStatus.SUCCESS, successMessage(practice));
    }

    private PracticeVerificationResult verifyDeclaration(String source, String name, String type, String value) {
        JavaFileModel model;
        try { model = parse(source); } catch (ParserException exception) { return result(PracticeVerificationStatus.SYNTAX_ERROR); }
        JavaMethodModel main = mainMethod(model);
        if (main == null) return result(PracticeVerificationStatus.INVALID_CONTEXT);
        JavaVariableModel variable = main.getLocalVariables().stream().filter(v -> name.equals(v.getName())).findFirst().orElse(null);
        if (variable == null) return result(PracticeVerificationStatus.MISSING_DECLARATION);
        if (!type.equals(variable.getType())) return result(PracticeVerificationStatus.WRONG_TYPE);
        return hasLiteral(model.getAstRoot(), variable.getRange(), value) ? result(PracticeVerificationStatus.SUCCESS) : result(PracticeVerificationStatus.WRONG_INITIALIZER);
    }

    private PracticeVerificationResult verifyAssignment(String source, String name, String value) {
        JavaFileModel model;
        try { model = parse(source); } catch (ParserException exception) { return result(PracticeVerificationStatus.SYNTAX_ERROR); }
        JavaMethodModel main = mainMethod(model);
        if (main == null) return result(PracticeVerificationStatus.INVALID_CONTEXT);
        boolean found = AstNodes.descendants(model.getAstRoot()).stream()
                .filter(n -> n.kind() == AstNodeKind.ASSIGNMENT_EXPRESSION && main.getRange().contains(n.range()))
                .anyMatch(n -> n.children().size() == 3 && isName(n.children().get(0), name) && tokenText(n.children().get(1), "=") && tokenText(n.children().get(2), value));
        return result(found ? PracticeVerificationStatus.SUCCESS : PracticeVerificationStatus.MISSING_ASSIGNMENT);
    }

    private PracticeVerificationResult verifyPrintVariable(String source, String name) {
        JavaFileModel model;
        try { model = parse(source); } catch (ParserException exception) { return result(PracticeVerificationStatus.SYNTAX_ERROR); }
        JavaMethodModel main = mainMethod(model);
        if (main == null) return result(PracticeVerificationStatus.INVALID_CONTEXT);
        boolean found = AstNodes.descendants(model.getAstRoot()).stream().filter(n -> n.kind() == AstNodeKind.METHOD_CALL_EXPRESSION)
                .filter(n -> main.getRange().contains(n.range())).anyMatch(n -> n.children().size() == 2 && isSystemOutPrintln(n.children().getFirst()) && isName(n.children().get(1), name));
        return result(found ? PracticeVerificationStatus.SUCCESS : PracticeVerificationStatus.MISSING_OUTPUT);
    }

    private PracticeVerificationResult verifyStrings(String source) {
        JavaFileModel model;
        try { model = parse(source); } catch (ParserException exception) { return result(PracticeVerificationStatus.SYNTAX_ERROR); }
        JavaMethodModel main = mainMethod(model);
        if (main == null) return result(PracticeVerificationStatus.INVALID_CONTEXT);
        JavaVariableModel letra = main.getLocalVariables().stream().filter(v -> "letra".equals(v.getName())).findFirst().orElse(null);
        JavaVariableModel nome = main.getLocalVariables().stream().filter(v -> "nome".equals(v.getName())).findFirst().orElse(null);
        boolean character = letra != null && "char".equals(letra.getType()) && hasLiteral(model.getAstRoot(), letra.getRange(), "B");
        boolean string = nome != null && "String".equals(nome.getType()) && hasLiteral(model.getAstRoot(), nome.getRange(), "Bia");
        boolean printed = AstNodes.descendants(model.getAstRoot()).stream().filter(n -> n.kind() == AstNodeKind.METHOD_CALL_EXPRESSION)
                .anyMatch(n -> main.getRange().contains(n.range()) && n.children().size() == 2 && isSystemOutPrintln(n.children().getFirst()) && isName(n.children().get(1), "nome"));
        return result(character && string && printed ? PracticeVerificationStatus.SUCCESS : PracticeVerificationStatus.WRONG_INITIALIZER);
    }

    private PracticeVerificationResult verifyStatements(String source, Predicate<List<List<String>>> matches,
                                                        PracticeVerificationResult mismatch) {
        JavaFileModel model;
        try { model = parse(source); } catch (ParserException exception) { return result(PracticeVerificationStatus.SYNTAX_ERROR); }
        JavaMethodModel main = mainMethod(model);
        if (main == null) return result(PracticeVerificationStatus.INVALID_CONTEXT);
        var block = AstNodes.descendants(model.getAstRoot()).stream()
                .filter(node -> node.kind() == AstNodeKind.BLOCK && main.getRange().contains(node.range()))
                .findFirst().orElse(null);
        if (block == null) return result(PracticeVerificationStatus.INVALID_CONTEXT);
        var tokens = lexerService.lex(DocumentSnapshot.oneShot(source)).tokens().stream()
                .filter(token -> token.type() != JavaTokenType.WHITESPACE && token.type() != JavaTokenType.COMMENT).toList();
        var statements = block.children().stream().map(statement -> tokens.stream()
                .filter(token -> statement.range().contains(token.range())).map(Token::text).toList()).toList();
        return matches.test(statements) ? result(PracticeVerificationStatus.SUCCESS) : mismatch;
    }

    private static boolean hasPointUpdates(List<List<String>> statements) {
        var required = List.of(List.of("int", "pontos", "=", "10", ";"), List.of("pontos", "+=", "10", ";"),
                List.of("pontos", "++", ";"), List.of("pontos", "-=", "1", ";"), List.of("pontos", "--", ";"));
        return java.util.Collections.indexOfSubList(statements, required) >= 0;
    }

    private static JavaMethodModel mainMethod(JavaFileModel model) {
        return model.getTypes().stream().filter(t -> "Main".equals(t.getName())).findFirst().flatMap(t -> t.getMethods().stream().filter(m -> "main".equals(m.getName())).findFirst()).orElse(null);
    }

    private static boolean hasLiteral(AstNode root, TextRange range, String expected) {
        return AstNodes.descendants(root).stream().filter(n -> n.kind() == AstNodeKind.DECLARATOR && n.range().contains(range))
                .flatMap(n -> AstNodes.descendants(n).stream()).filter(n -> n.kind() == AstNodeKind.LITERAL_EXPRESSION)
                .anyMatch(n -> n.token() != null && expected.equals(n.token().text().replace("\"", "").replace("'", "")));
    }
    private static boolean tokenText(AstNode node, String text) { return node.token() != null && text.equals(node.token().text()); }

    private static String successMessage(LessonPractice practice) {
        if (practice.feedback() != null) return practice.feedback().successMessage();
        String instruction = practice.instruction().stream().map(content -> content.text()).collect(java.util.stream.Collectors.joining());
        if (instruction.isBlank()) return result(PracticeVerificationStatus.SUCCESS).message();
        return "Correto. Você concluiu a tarefa: " + instruction;
    }

    private PracticeVerificationResult verifyIntegerScore(String source) {
        JavaFileModel model;
        try {
            model = parse(source);
        } catch (ParserException exception) {
            return result(PracticeVerificationStatus.SYNTAX_ERROR);
        }

        JavaClassModel mainClass = model.getTypes().stream()
                .filter(type -> "Main".equals(type.getName()))
                .findFirst().orElse(null);
        if (mainClass == null) return result(PracticeVerificationStatus.INVALID_CONTEXT);

        JavaMethodModel main = mainClass.getMethods().stream()
                .filter(method -> "main".equals(method.getName()))
                .findFirst().orElse(null);
        if (main == null) return result(PracticeVerificationStatus.INVALID_CONTEXT);

        JavaVariableModel score = main.getLocalVariables().stream()
                .filter(variable -> "score".equals(variable.getName()))
                .findFirst().orElse(null);
        if (score != null) {
            if (!"int".equals(score.getType())) return result(PracticeVerificationStatus.WRONG_TYPE);
            if (!hasIntegerLiteralInitializer(model.getAstRoot(), score.getRange(), "100")) {
                return result(PracticeVerificationStatus.WRONG_INITIALIZER);
            }
            return result(PracticeVerificationStatus.SUCCESS);
        }

        if (hasScoreOutsideMain(model, mainClass, main)) return result(PracticeVerificationStatus.INVALID_CONTEXT);
        if (main.getLocalVariables().stream().anyMatch(variable -> "int".equals(variable.getType()))) {
            return result(PracticeVerificationStatus.WRONG_NAME);
        }
        return result(PracticeVerificationStatus.MISSING_DECLARATION);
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

    private static boolean hasIntegerLiteralInitializer(AstNode root, TextRange variableRange, String expected) {
        if (root == null) return false;
        return AstNodes.descendants(root).stream()
                .filter(node -> node.kind() == AstNodeKind.LOCAL_VARIABLE_DECLARATION)
                .filter(node -> node.range().contains(variableRange))
                .flatMap(node -> node.children().stream())
                .filter(node -> node.kind() == AstNodeKind.DECLARATOR && node.range().contains(variableRange))
                .flatMap(node -> node.children().stream())
                .anyMatch(node -> node.kind() == AstNodeKind.LITERAL_EXPRESSION
                        && node.token() != null
                        && node.token().type() == JavaTokenType.NUMBER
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
