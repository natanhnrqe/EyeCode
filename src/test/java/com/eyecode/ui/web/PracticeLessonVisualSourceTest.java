package com.eyecode.ui.web;

import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PracticeLessonVisualSourceTest {
    @Test
    void practiceUsesItsOwnCompactGuideWithoutReplacingTheoryStructure() throws Exception {
        String panel = Files.readString(Path.of("src/main/web/src/lessons/LessonPanel.tsx"));
        String styles = WebShellStyles.all();

        assertTrue(panel.contains("const practiceLesson = session.kind === 'PRACTICE';"));
        assertTrue(panel.contains("const practiceActive = practiceLesson && session.phase === 'PRACTICE' && session.practice !== undefined;"));
        String learningPanel = Files.readString(Path.of("src/main/web/src/lessons/LearningPanel.tsx"));
        assertTrue(learningPanel.contains("is-practice${phaseClass}"));
        assertTrue(panel.contains("is-presentation"));
        assertTrue(panel.contains("is-practice-active"));
        assertTrue(panel.contains("is-completed"));
        assertTrue(panel.contains("is-practice-completed"));
        assertTrue(panel.contains("lesson-practice-header"));
        assertTrue(panel.contains("lesson-practice-title"));
        assertTrue(panel.contains("lesson-practice-lead\">{parseInline(session.message)}</p>"));
        assertTrue(panel.contains("practiceActive ? <PracticeSupport blocks={session.contentBlocks} />"));
        assertTrue(panel.contains("{theory && <header className=\"lesson-chapter-header\""));
        assertFalse(panel.contains("{practice && <header className=\"lesson-chapter-header\""));
        assertTrue(styles.contains(".lesson-panel.is-practice .lesson-reading-article"));
        assertTrue(styles.contains(".lesson-panel.is-theory .lesson-reading-article"));
        assertTrue(styles.contains(".lesson-panel.is-practice .lesson-heading"));
        assertTrue(styles.contains("font: 700 19px/1.35 var(--eyecode-font-ui);"));
        assertTrue(styles.contains(".lesson-practice-header"));
        assertTrue(block(styles, ".lesson-panel.is-practice .lesson-heading").contains("border: 0;"));
        assertTrue(block(styles, ".lesson-practice-header").contains("padding-bottom: 0;"));
    }

    @Test
    void educationCodeBlocksReuseTheSharedTokenStyling() throws Exception {
        String styles = WebShellStyles.all();
        String panel = Files.readString(Path.of("src/main/web/src/diagnostics/ProblemsPanel.tsx"));
        String context = Files.readString(Path.of("src/main/web/src/lessons/LearnContextPanel.tsx"));
        String markdown = Files.readString(Path.of("src/main/web/src/learning/Markdown.tsx"));

        for (String token : List.of("comment", "keyword", "string", "number", "type")) {
            for (String container : List.of(".learn-problem-pattern", ".learn-problem-example",
                    ".learn-diagnostic-understanding")) {
                assertTrue(styles.contains(container + " code .learning-token-" + token),
                        "the education containers must reuse the shared token rule for " + token);
            }
        }
        assertTrue(panel.contains("<HighlightedCode source={education.correctedPattern} language=\"java\" />"),
                "correctedPattern must render through the shared highlighter");
        assertTrue(panel.contains("<HighlightedCode source={education.pattern} language=\"java\" />"),
                "pattern must render through the shared highlighter");
        assertTrue(context.contains("<HighlightedCode source={education.pattern} language=\"java\" />"),
                "the understand tab must render through the shared highlighter");
        assertTrue(markdown.contains("useMemo(() => java ? highlightLearningJavaSource(source)"),
                "highlighting must not recompute on every render");
    }

    @Test
    void annotationKeepsItsAnchorAndRendersTheBackendContent() throws Exception {
        String annotation = Files.readString(Path.of("src/main/web/src/lessons/LessonAnnotation.tsx"));

        assertTrue(annotation.contains("service.lessonAnnotationAnchor(lessonUri, range)"));
        assertTrue(annotation.contains("service.subscribeViewport(update)"));
        assertTrue(annotation.contains("const title = diagnostic?.title ?? annotation?.title ?? '';"),
                "the backend annotation must remain the fallback content");
        assertTrue(annotation.contains("const message = diagnostic ? (diagnostic.tip || diagnostic.summary) : annotation?.message;"),
                "the backend annotation message must remain the fallback content");
        assertTrue(annotation.contains("if (!range || !position || !message) return null;"));
        assertTrue(annotation.contains("' is-diagnostic'"),
                "error annotations must stay visually identifiable as errors");
    }

    @Test
    void practiceKeepsTheSharedCodeHighlighterAndCalloutSurface() throws Exception {
        String panel = Files.readString(Path.of("src/main/web/src/lessons/LessonPanel.tsx"));
        String styles = WebShellStyles.all();

        assertTrue(panel.contains("<HighlightedCode source={block.code ?? ''} language={block.language} />"));
        assertTrue(panel.contains("return <aside className=\"lesson-callout\""));
        assertTrue(styles.contains(".lesson-callout {"));
        assertTrue(styles.contains("background: color-mix(in srgb, var(--eyecode-accent-soft) 28%, transparent);"));
    }

    @Test
    void practiceHighlightIsOwnedByTheLessonEditorAcrossPracticeLifecycle() throws Exception {
        String controller = Files.readString(Path.of("src/main/web/src/lessons/LessonEditorController.ts"));
        String panel = Files.readString(Path.of("src/main/web/src/lessons/LearningPanel.tsx"));

        assertTrue(controller.contains("this.enterPractice(session, session.practice);"));
        assertTrue(controller.contains("this.documentsByUri.forEach(document => this.service.clearEphemeralDecorations(document.uri));"));
        assertTrue(controller.contains("!document.file.readOnly && document.file.editableRange"));
        assertTrue(controller.contains("document.file.editableRange"));
        assertFalse(controller.contains("editableFileRange(document.file.starterCode)"));
        assertFalse(controller.contains("function editableFileRange(source: string)"));
        String monaco = Files.readString(Path.of("src/main/web/src/monaco/MonacoWorkspaceService.ts"));
        assertTrue(monaco.contains("isWholeLine: true, className: 'lesson-highlight'"));
        assertTrue(controller.contains("this.service.setLessonPracticeIntelligence(document.uri, false);"));
        assertFalse(panel.contains("setEphemeralDecorations"));
        assertFalse(panel.contains("clearEphemeralDecorations"));
    }

    @Test
    void practiceGuidanceIsDeclaredByTheLessonFileAndIsNotAWholeDocumentRange() throws Exception {
        String firstProgram = Files.readString(Path.of("src/main/resources/learning/lessons/content/java.fundamentals.first-program.json"));
        String comparison = Files.readString(Path.of("src/main/resources/learning/lessons/content/java.fundamentals.comparison.json"));
        String controller = Files.readString(Path.of("src/main/web/src/lessons/LessonEditorController.ts"));

        assertTrue(firstProgram.contains("\"editableRange\": {"));
        assertTrue(firstProgram.contains("\"startLineNumber\": 3"));
        assertTrue(firstProgram.contains("\"endLineNumber\": 3"));
        assertTrue(comparison.contains("\"editableRange\": {"));
        assertTrue(comparison.contains("\"startLineNumber\": 6"));
        assertTrue(controller.contains("!document.file.readOnly && document.file.editableRange"));
        assertFalse(controller.contains("startLineNumber: 1,\n    startColumn: 1"));
    }

    @Test
    void exerciseHelpUsesOnlyRealCalloutsAndKeepsStateLocalToTheCurrentPractice() throws Exception {
        String panel = Files.readString(Path.of("src/main/web/src/lessons/LearningPanel.tsx"));
        String workspace = Files.readString(Path.of("src/main/web/src/workspace/Workspace.tsx"));

        assertTrue(panel.contains("block.type === 'CALLOUT' && block.title?.trim().toLocaleLowerCase() === 'dica'"));
        assertTrue(panel.contains("hints.slice(0, revealedHints)"));
        assertTrue(panel.contains("hidden={activeTab !== 'exercise'}"));
        assertTrue(panel.contains("id={panelIdFor(LEARNING_PANEL_LIST_ID, 'exercise')}"));
        assertTrue(panel.contains("key={stepKey} session={session}"));
        assertTrue(panel.contains("onShowQuestions={() => setActiveTab('faq')}"));
        assertTrue(panel.contains("O que devo fazer?"));
        assertTrue(panel.contains("Por onde começo?"));
        assertTrue(panel.contains("Meu código não funciona"));
        assertTrue(panel.contains("Ver problemas"));
        assertTrue(workspace.contains("onShowProblems={() => selectLearnContextTab('problems')}"));
        assertFalse(workspace.contains("LearnHelpEventBus"));
    }

    private static String block(String styles, String selector) {
        int start = styles.indexOf(selector);
        return styles.substring(start, styles.indexOf('}', start));
    }
}
