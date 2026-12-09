package com.eyecode.ui.web;

import com.eyecode.lessons.catalog.LearningCatalog;
import com.eyecode.lessons.catalog.LearningCategory;
import com.eyecode.lessons.catalog.LearningRoadmapItem;
import com.eyecode.lessons.catalog.LearningRoadmapSection;
import com.eyecode.lessons.catalog.LearningTopic;
import com.eyecode.lessons.catalog.LessonDescriptor;
import com.eyecode.lessons.catalog.ResourceLearningCatalog;
import com.eyecode.lessons.content.LessonContentService;
import com.eyecode.lessons.content.LessonContentBlock;
import com.eyecode.lessons.content.LessonEditorCommand;
import com.eyecode.lessons.content.LessonEditorRange;
import com.eyecode.lessons.content.LessonFile;
import com.eyecode.lessons.content.LessonInlineContent;
import com.eyecode.lessons.session.LessonSessionService;
import com.eyecode.lessons.session.LessonSessionSnapshot;
import com.eyecode.lessons.session.LessonPracticeVerification;
import com.eyecode.lessons.practice.PracticeVerificationResult;
import com.eyecode.lessons.practice.PracticeVerificationStatus;
import com.eyecode.runtime.LessonRunRequest;
import com.eyecode.runtime.RunService.LessonRunResult;
import com.eyecode.lessons.practice.PracticeValidator;
import com.eyecode.lessons.presentation.PresentationOperation;
import com.eyecode.lessons.presentation.PresentationProgram;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

public final class WebShellLessonsController {
    private final LearningCatalog catalog;
    private final String catalogError;
    private final LessonContentService contentService;
    private final LessonSessionService sessionService;
    private final PracticeValidator practiceValidator;
    private final Function<LessonRunRequest, LessonRunResult> finishedLessonRun;

    public WebShellLessonsController(WebShellSurface surface) {
        this(surface, request -> null);
    }

    public WebShellLessonsController(WebShellSurface surface, Function<LessonRunRequest, LessonRunResult> finishedLessonRun) {
        this.finishedLessonRun = finishedLessonRun;
        LearningCatalog loadedCatalog = null;
        String loadError = null;
        try {
            loadedCatalog = new ResourceLearningCatalog();
        } catch (RuntimeException exception) {
            loadError = exception.getMessage();
        }
        catalog = loadedCatalog;
        catalogError = loadError;
        contentService = new LessonContentService();
        sessionService = new LessonSessionService(contentService);
        practiceValidator = new PracticeValidator();
        surface.registerHandler("lessons", "catalog", this::catalog);
        surface.registerHandler("lessons", "session/start", this::start);
        surface.registerHandler("lessons", "session/next", this::next);
        surface.registerHandler("lessons", "session/previous", this::previous);
        surface.registerHandler("lessons", "session/close", this::close);
        surface.registerHandler("lessons", "session/verify", this::verify);
        surface.registerHandler("lessons", "session/practiceGuide", this::practiceGuide);
    }

    public void closeActiveSession() {
        sessionService.closeActive();
    }

    private WebShellEnvelope catalog(WebShellEnvelope request) {
        if (catalog == null) {
            return request.error(new WebShellError("LESSONS_CATALOG_UNAVAILABLE",
                    catalogError == null ? "O catálogo de aulas está indisponível" : catalogError, true));
        }
        return request.response(catalogPayload(catalog, contentService));
    }

    static Map<String, Object> catalogPayload(LearningCatalog catalog) {
        return catalogPayload(catalog, new LessonContentService());
    }

    static Map<String, Object> catalogPayload(LearningCatalog catalog, LessonContentService contentService) {
        var challenges = new WebShellChallengeCatalog();
        List<Map<String, Object>> categories = catalog.categories().stream()
                .map(category -> categoryPayload(catalog, contentService, challenges, category))
                .toList();
        return Map.of("categories", categories);
    }

    private static Map<String, Object> categoryPayload(LearningCatalog catalog, LessonContentService contentService,
                                                       WebShellChallengeCatalog challenges, LearningCategory category) {
        Map<String, Object> payload = basePayload(category.id(), category.title(), category.description());
        payload.put("topics", catalog.topicsForCategory(category.id()).stream()
                .map(topic -> topicPayload(catalog, contentService, challenges, topic))
                .toList());
        return payload;
    }

    private static Map<String, Object> topicPayload(LearningCatalog catalog, LessonContentService contentService,
                                                    WebShellChallengeCatalog challenges, LearningTopic topic) {
        Map<String, Object> payload = basePayload(topic.id(), topic.title(), topic.description());
        payload.put("categoryId", topic.categoryId());
        payload.put("roadmapSections", topic.roadmapSections().stream()
                .map(WebShellLessonsController::roadmapSectionPayload)
                .toList());
        payload.put("lessons", catalog.lessonsForTopic(topic.id()).stream()
                .map(lesson -> lessonPayload(contentService, lesson))
                .toList());
        var topicChallenges = challenges.challengesForLearningTopic(topic.id());
        if (!topicChallenges.isEmpty()) payload.put("challenges", topicChallenges);
        return payload;
    }

    private static Map<String, Object> roadmapSectionPayload(LearningRoadmapSection section) {
        Map<String, Object> payload = basePayload(section.id(), section.title(), "");
        payload.put("items", section.items().stream().map(WebShellLessonsController::roadmapItemPayload).toList());
        return payload;
    }

    private static Map<String, Object> roadmapItemPayload(LearningRoadmapItem item) {
        return basePayload(item.id(), item.title(), item.description());
    }

    private static Map<String, Object> lessonPayload(LessonContentService contentService, LessonDescriptor lesson) {
        Map<String, Object> payload = basePayload(lesson.id(), lesson.title(), lesson.description());
        payload.put("categoryId", lesson.categoryId());
        payload.put("topicId", lesson.topicId());
        payload.put("difficulty", lesson.difficulty().name());
        payload.put("kind", lesson.kind().name());
        payload.put("estimatedMinutes", lesson.estimatedMinutes());
        payload.put("concepts", lesson.concepts());
        if (!lesson.documentationReferences().isEmpty()) {
            payload.put("documentationReferences", lesson.documentationReferences().stream()
                    .map(reference -> reference.id().isBlank()
                            ? Map.of("title", reference.title(), "url", reference.url())
                            : Map.of("title", reference.title(), "id", reference.id()))
                    .toList());
        }
        payload.put("executable", contentService.hasContent(lesson.id()));
        if (lesson.kind().name().equals("PRACTICE") && contentService.hasContent(lesson.id())) {
            var workspace = contentService.load(lesson.id()).workspace();
            if (workspace != null) payload.put("practiceFiles", workspace.files().stream().map(WebShellLessonsController::filePayload).toList());
        }
        return payload;
    }

    private static Map<String, Object> filePayload(LessonFile file) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("id", file.id());
        payload.put("name", file.name());
        payload.put("language", file.language());
        payload.put("starterCode", file.starterCode());
        payload.put("readOnly", file.readOnly());
        if (file.editableRange() != null) payload.put("editableRange", rangePayload(file.editableRange()));
        return payload;
    }

    private WebShellEnvelope start(WebShellEnvelope request) {
        return request.response(sessionPayload(sessionService.start(text(request, "lessonId"))));
    }

    private WebShellEnvelope next(WebShellEnvelope request) {
        return request.response(sessionPayload(sessionService.next(text(request, "sessionId"))));
    }

    private WebShellEnvelope previous(WebShellEnvelope request) {
        return request.response(sessionPayload(sessionService.previous(text(request, "sessionId"))));
    }

    private WebShellEnvelope close(WebShellEnvelope request) {
        return request.response(sessionPayload(sessionService.close(text(request, "sessionId"))));
    }

    private WebShellEnvelope verify(WebShellEnvelope request) {
        try {
            var verification = sessionService.verifyPractice(text(request, "sessionId"), text(request, "practiceId"), practice -> {
                if (practice.expectedOutput() == null) return practiceValidator.verify(practice, source(request));
                LessonRunResult run = matchingRun(request);
                if (run != null && (run.exitCode() != 0 || run.stopped())) {
                    return new PracticeVerificationResult(PracticeVerificationStatus.RUN_FAILED,
                            "Confira o erro em Problemas ou em Saída, ajuste o código e execute de novo.");
                }
                return practiceValidator.verifyOutput(practice, run == null ? null : run.stdout());
            });
            return request.response(verificationPayload(verification));
        } catch (IllegalArgumentException | IllegalStateException exception) {
            return request.error(new WebShellError("LESSON_PRACTICE_INVALID", exception.getMessage(), true));
        }
    }

    private WebShellEnvelope practiceGuide(WebShellEnvelope request) {
        try {
            String practiceId = text(request, "practiceId");
            var practice = sessionService.activePractice(text(request, "sessionId"), practiceId);
            LessonRunResult run = practice.expectedOutput() == null ? null : matchingRun(request);
            String stdout = run != null && run.exitCode() == 0 && !run.stopped() ? run.stdout() : null;
            int completed = practiceValidator.completedGuideSteps(practice, source(request), stdout);
            return request.response(Map.of("practiceId", practiceId, "completedSteps", completed));
        } catch (IllegalArgumentException | IllegalStateException exception) {
            return request.error(new WebShellError("LESSON_PRACTICE_INVALID", exception.getMessage(), true));
        }
    }

    private LessonRunResult matchingRun(WebShellEnvelope request) {
        return request.payload().containsKey("lessonWorkspace")
                ? finishedLessonRun.apply(WebShellExecutionController.lessonRunRequest(request)) : null;
    }

    static Map<String, Object> verifyPayload(LessonSessionService sessionService, PracticeValidator validator,
                                             String sessionId, String practiceId, String source) {
        return verificationPayload(sessionService.verifyPractice(sessionId, practiceId, source, validator));
    }

    private static Map<String, Object> verificationPayload(LessonPracticeVerification verification) {
        return Map.of("verification", Map.of("status", verification.verification().status().name(),
                        "message", verification.verification().message()),
                "session", sessionPayload(verification.session()));
    }

    static Map<String, Object> sessionPayload(LessonSessionSnapshot snapshot) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("sessionId", snapshot.sessionId());
        payload.put("lessonId", snapshot.lessonId());
        payload.put("kind", snapshot.kind().name());
        payload.put("currentStep", snapshot.currentStepIndex());
        payload.put("totalSteps", snapshot.totalSteps());
        payload.put("currentPresentation", snapshot.currentPresentationIndex());
        payload.put("totalPresentations", snapshot.step().presentations().size());
        payload.put("presentationId", snapshot.presentation().id());
        if (!snapshot.presentation().guide().isEmpty()) payload.put("presentationGuide", snapshot.presentation().guide());
        if (snapshot.presentation().canonicalCode() != null) payload.put("canonicalCode", snapshot.presentation().canonicalCode());
        if (snapshot.presentation().runnable()) payload.put("canRunExample", true);
        if (snapshot.transitionProgram() != null) payload.put("presentationProgram",
                programPayload(snapshot.transitionProgram()));
        payload.put("navigationDirection", snapshot.navigationDirection().name());
        payload.put("state", snapshot.state().name());
        payload.put("phase", snapshot.phase().name());
        payload.put("practiceCompleted", snapshot.practiceCompleted());
        if (snapshot.workspace() != null) payload.put("workspace", Map.of(
                "files", snapshot.workspace().files().stream().map(WebShellLessonsController::filePayload).toList(),
                "entryFileId", snapshot.workspace().entryFileId(), "mainClass", snapshot.workspace().mainClass()));
        if (snapshot.practice() != null) {
            var practice = snapshot.practice();
            Map<String, Object> practicePayload = new LinkedHashMap<>();
            practicePayload.put("id", practice.id());
            practicePayload.put("guideSteps", PracticeValidator.guideSteps(practice));
            practicePayload.put("instruction", inlinePayload(practice.instruction()));
            if (practice.instructionMarkdown() != null) practicePayload.put("instructionMarkdown", practice.instructionMarkdown());
            practicePayload.put("files", practice.files().stream().map(WebShellLessonsController::filePayload).toList());
            practicePayload.put("entryFileId", practice.entryFileId());
            practicePayload.put("mainClass", practice.mainClass());
            if (practice.continueFromPracticeId() != null) practicePayload.put("continueFromPracticeId", practice.continueFromPracticeId());
            if (practice.expectedOutput() != null) practicePayload.put("checksOutput", true);
            payload.put("practice", practicePayload);
        }
        payload.put("title", snapshot.step().title());
        payload.put("message", snapshot.step().message());
        payload.put("canPrevious", snapshot.canPrevious());
        payload.put("canNext", snapshot.canNext());
        payload.put("contentBlocks", snapshot.step().contentBlocks().stream().map(WebShellLessonsController::blockPayload).toList());
        if (snapshot.presentation().annotation() != null) {
            payload.put("annotation", Map.of("title", snapshot.presentation().annotation().title(),
                    "message", snapshot.presentation().annotation().message(), "range", rangePayload(snapshot.presentation().annotation().range())));
        }
        payload.put("commands", snapshot.presentation().commands().stream().map(WebShellLessonsController::commandPayload).toList());
        return payload;
    }

    private static Map<String, Object> programPayload(PresentationProgram program) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("sourceCode", program.sourceCode());
        payload.put("targetCode", program.targetCode());
        payload.put("operations", program.operations().stream().map(WebShellLessonsController::operationPayload).toList());
        return payload;
    }

    private static Map<String, Object> operationPayload(PresentationOperation operation) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("type", operation.type().name());
        payload.put("startOffset", operation.startOffset());
        payload.put("endOffset", operation.endOffset());
        payload.put("prefix", operation.prefix());
        payload.put("text", operation.text());
        payload.put("suffix", operation.suffix());
        return payload;
    }

    private static Map<String, Object> commandPayload(LessonEditorCommand command) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("type", command.type().name());
        if (command.range() != null) payload.put("range", rangePayload(command.range()));
        if (command.fileId() != null) payload.put("fileId", command.fileId());
        return payload;
    }

    private static Map<String, Object> blockPayload(LessonContentBlock block) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("type", block.type().name());
        if (block.text() != null) payload.put("text", block.text());
        if (block.title() != null) payload.put("title", block.title());
        if (block.language() != null) payload.put("language", block.language());
        if (block.code() != null) payload.put("code", block.code());
        if (!block.items().isEmpty()) payload.put("items", block.items());
        if (!block.inlineContent().isEmpty()) payload.put("inlineContent", inlinePayload(block.inlineContent()));
        if (block.ordered()) payload.put("ordered", true);
        return payload;
    }

    private static List<Map<String, Object>> inlinePayload(List<LessonInlineContent> content) {
        return content.stream()
                .map(inline -> inline.url() == null ? Map.<String, Object>of("type", inline.type().name(), "text", inline.text())
                        : Map.<String, Object>of("type", inline.type().name(), "text", inline.text(), "url", inline.url()))
                .toList();
    }

    private static Map<String, Object> rangePayload(LessonEditorRange range) {
        return Map.of("startLineNumber", range.startLineNumber(), "startColumn", range.startColumn(),
                "endLineNumber", range.endLineNumber(), "endColumn", range.endColumn());
    }

    private static String text(WebShellEnvelope request, String name) {
        Object value = request.payload().get(name);
        if (value instanceof String text && !text.isBlank()) return text;
        throw new IllegalArgumentException("Campo obrigatório ausente: " + name);
    }

    private static String source(WebShellEnvelope request) {
        Object value = request.payload().get("source");
        if (value instanceof String source) return source;
        throw new IllegalArgumentException("Campo obrigatório ausente: source");
    }

    private static Map<String, Object> basePayload(String id, String title, String description) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("id", id);
        payload.put("title", title);
        payload.put("description", description);
        return payload;
    }
}
