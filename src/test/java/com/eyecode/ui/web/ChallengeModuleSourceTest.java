package com.eyecode.ui.web;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ChallengeModuleSourceTest {
    @Test
    void challengeUiSourcesExistAndArePopulated() throws IOException {
        String[] sources = {
                "src/main/web/src/challenge/ChallengeRightPanel.tsx",
                "src/main/web/src/learning/Markdown.tsx",
                "src/main/web/src/challenge/ChallengeLobby.tsx",
                "src/main/web/src/challenge/ChallengeArena.tsx",
                "src/main/web/src/challenge/useChallenge.tsx",
                "src/main/web/src/challenge/catalog.ts"
        };
        for (String source : sources) {
            Path path = Path.of(source);
            assertTrue(Files.exists(path), () -> "missing " + source);
            assertFalse(Files.readString(path).isBlank(), () -> "blank " + source);
        }
        assertFalse(Files.exists(Path.of("src/main/web/src/challenge/ChallengeExplorer.tsx")),
                "the simplified challenge explorer must stay discarded");
        assertFalse(Files.exists(Path.of("src/main/web/src/challenge/ChallengePanelContainer.tsx")),
                "the challenge container must stay replaced by the fixed right panel");
        assertFalse(Files.exists(Path.of("src/main/web/src/challenge/ChallengeStatementPane.tsx")),
                "statement must live inside the fixed right panel, not as a loose dock pane");
        assertFalse(Files.exists(Path.of("src/main/web/src/challenge/ChallengeTestsPane.tsx")),
                "tests must live inside the fixed right panel, not as a loose dock pane");
    }

    @Test
    void appRouterOwnsTheChallengeLobbyAndArenaRoutes() throws IOException {
        String app = Files.readString(Path.of("src/main/web/src/App.tsx"));

        assertTrue(app.contains("ChallengeLobby"));
        assertTrue(app.contains("ChallengeArena"));
        assertTrue(app.contains("challenge-lobby"));
        assertTrue(app.contains("challenge-arena"));
        assertTrue(app.contains("onOpenChallenges"));
    }

    @Test
    void arenaDelegatesRenderingToTheStandardWorkspace() throws IOException {
        String arena = Files.readString(Path.of("src/main/web/src/challenge/ChallengeArena.tsx"));

        assertTrue(arena.contains("<Workspace key={challengeId} challenge={context} onOpenChallenges={onBack} />"),
                "ChallengeArena must delegate the layout to the standard Workspace with a fresh instance per challenge");
        assertTrue(arena.contains("<Workspace key={challengeId} challenge={null} onOpenChallenges={onBack} onReturnToWelcome={onWelcome} />"),
                "leaving the challenge must keep the same Workspace instance with the challenge context cleared");
        assertTrue(arena.contains("onLeave: () => setLeft(true)"),
                "the challenge context must expose onLeave so openProject/createProject can clear it");
        assertTrue(arena.contains("...environment"),
                "the arena must pass the Java workspace data through to Workspace");
        assertTrue(arena.contains("challenge-spinner"),
                "the arena loading gate must render an isolated spinner");
        assertFalse(arena.contains("ChallengeExplorer"));
        assertFalse(arena.contains("BottomPanel"));
    }

    @Test
    void challengePanelLivesInTheLessonDockSlotOnlyInChallengeMode() throws IOException {
        String workspace = Files.readString(Path.of("src/main/web/src/workspace/Workspace.tsx"));
        String pane = Files.readString(Path.of("src/main/web/src/workspace/WorkspacePane.ts"));
        String panel = Files.readString(Path.of("src/main/web/src/challenge/ChallengeRightPanel.tsx"));
        String welcome = Files.readString(Path.of("src/main/web/src/workspace/WelcomeScreen.tsx"));

        assertTrue(workspace.contains("if (paneId === 'lesson')"),
                "the challenge panel must plug into the lesson slot reused from Learn mode");
        assertTrue(workspace.contains("challenge && layoutKind === 'CHALLENGE'"),
                "challenge content must only render when the challenge layout is explicitly active");
        assertTrue(workspace.contains("challengePanelCollapsed"));
        assertTrue(workspace.contains("is-challenge-panel-collapsed"),
                "collapse must drive the dock layout class, not global CSS columns");
        assertTrue(workspace.contains("ChallengeRightPanel"));
        assertTrue(workspace.contains("useChallenge(challenge, () => service.saveWorkspaceDocuments())"));
        assertTrue(workspace.contains("learnMode ? 'LEARN' : challenge ? 'CHALLENGE'"),
                "Learn mode must take precedence over the challenge layout");
        assertTrue(workspace.contains("if (challenge && (!workspace.project || !isSameProjectPath"),
                "the challenge gate must hold the shell until the project loads and the mode leaves WELCOME");
        assertTrue(workspace.contains("await exitChallenge('welcome');"));
        assertTrue(workspace.indexOf("bridge.request('workspace', 'closeProject', { path: challenge.path })")
                        < workspace.indexOf("challenge.onWelcome();"),
                "the arena workspace must be closed before routing to Welcome");
        assertTrue(workspace.contains("challenge.mainFilePath : undefined"),
                "the Workspace must ask Java to reveal the challenge main file");
        assertFalse(workspace.contains("' is-challenge'"),
                "the global shell grid must stay untouched by challenge styling");
        assertFalse(workspace.contains("ChallengeStatementPane"));
        assertFalse(workspace.contains("ChallengeTestsPane"));
        assertFalse(pane.contains("challenge-statement"));
        assertFalse(pane.contains("challenge-tests"));
        assertTrue(pane.contains("challengeDockRules"));
        assertTrue(pane.contains("challengeDockTree"));
        assertTrue(panel.contains("challenge-collapse-button"),
                "the panel must offer a collapse action anchored in the tab bar");
        assertTrue(panel.contains("challenge-tabs"),
                "the panel must own the statement/tests tabs");
        assertTrue(panel.contains("challenge-statement-meta"),
                "the title and action buttons must scroll with the statement content");
        assertTrue(welcome.contains("onChallenges"));
    }

    @Test
    void editorTabsSupportSplitViewGroups() throws IOException {
        String workspace = Files.readString(Path.of("src/main/web/src/workspace/Workspace.tsx"));
        String tabs = Files.readString(Path.of("src/main/web/src/workspace/EditorTabs.tsx"));
        String groupPane = Files.readString(Path.of("src/main/web/src/workspace/EditorGroupPane.tsx"));
        String groups = Files.readString(Path.of("src/main/web/src/workspace/editorGroups.ts"));
        String dnd = Files.readString(Path.of("src/main/web/src/workspace/editorSplitDnd.ts"));
        String service = Files.readString(Path.of("src/main/web/src/monaco/MonacoWorkspaceService.ts"));

        assertTrue(tabs.contains("onSplitRight"));
        assertTrue(tabs.contains("onSplitDown"));
        assertTrue(tabs.contains("onContextMenu"));
        assertTrue(tabs.contains("Dividir à direita"));
        assertTrue(tabs.contains("Dividir para baixo"));
        assertTrue(tabs.contains("editor-context-menu"));
        assertTrue(tabs.contains("onTabSplitDrop"));
        assertTrue(tabs.contains("editor-tab-drag-ghost"));
        assertTrue(tabs.contains("editor-tab-drop-preview"));
        assertTrue(tabs.contains("is-editor-tab-dragging"));
        assertTrue(tabs.contains("[data-editor-group-id]"),
                "tab drop zones must be resolved from group rects, like the dock leaf hit-test");
        assertFalse(tabs.contains("elementFromPoint"),
                "elementFromPoint is blind to the persistent editor surface overlay; rect iteration is the dock pattern");
        int pointerUpStart = tabs.indexOf("const onPointerUp");
        int listenersStart = tabs.indexOf("window.addEventListener('pointermove'", pointerUpStart);
        assertTrue(pointerUpStart > 0 && listenersStart > pointerUpStart);
        String pointerUpBlock = tabs.substring(pointerUpStart, listenersStart);
        assertFalse(pointerUpBlock.contains("removeEventListener"),
                "window drag listeners are added once at mount; pointerup may only reset drag state, "
                        + "otherwise every earlier click permanently disables tab dragging");
        int lastAddKey = tabs.lastIndexOf("window.addEventListener('keydown', onKeyDown);");
        assertTrue(lastAddKey > 0 && tabs.substring(lastAddKey).contains("removeEventListener('pointermove', onPointerMove);"),
                "drag listeners must be removed only in the effect cleanup on unmount");
        assertTrue(workspace.contains("splitEditorTab"));
        assertTrue(workspace.contains("handleTabSplitDrop"));
        assertTrue(workspace.contains("closeEditorGroup"));
        assertTrue(workspace.contains("editor-group-split"));
        assertTrue(workspace.contains("EditorGroupPane"));
        assertTrue(workspace.contains("insertEditorGroup"));
        assertTrue(workspace.contains("pruneEditorGroups"));
        assertTrue(groupPane.contains("attachGroupEditor"),
                "secondary groups must be real editable Monaco editors sharing the model");
        assertTrue(groupPane.contains("data-editor-group-id"));
        assertTrue(groups.contains("PRIMARY_EDITOR_GROUP_ID"));
        assertTrue(groups.contains("insertEditorGroup"));
        assertTrue(groups.contains("removeEditorGroup"));
        assertTrue(groups.contains("setEditorGroupUri"));
        assertTrue(dnd.contains("resolveGroupDropTarget"));
        assertTrue(dnd.contains("zonePreviewRect"));
        assertTrue(dnd.contains("'CENTER'"),
                "the VS Code five-zone drop model must include CENTER (open into the group)");
        assertTrue(service.contains("attachGroupEditor"));
        assertTrue(service.contains("attachModelContentListener"),
                "content sync must live on the MODEL (JDT rule), not on the editor widget");
        assertTrue(service.contains("onDidChangeContent"));
        assertFalse(service.contains("createSplitEditor"),
                "read-only mirrors are gone; groups are real editors");
        assertFalse(service.contains("this.editor.onDidChangeModelContent"),
                "the widget-level content listener is forbidden once sync is model-level (single sync channel)");
    }

    @Test
    void challengePersistenceIsBackedByTheChallengeWorkspaceContract() throws IOException {
        String hook = Files.readString(Path.of("src/main/web/src/challenge/useChallenge.tsx"));
        String controller = Files.readString(Path.of("src/main/java/com/eyecode/ui/web/WebShellChallengesController.java"));
        String projectService = Files.readString(Path.of("src/main/java/com/eyecode/project/ProjectService.java"));

        assertTrue(hook.contains("'challenges', 'run'"));
        assertTrue(hook.contains("'challenges', 'stop'"));
        assertTrue(hook.contains("'challenges', 'reset'"));
        assertTrue(hook.contains("window.location.reload()"));
        assertTrue(controller.contains("mainFilePath"));
        assertTrue(controller.contains("register(\"ensure\", this::ensure)"));
        assertTrue(controller.contains("register(\"state\", this::state)"));
        assertTrue(controller.contains("register(\"reset\", this::reset)"));
        assertTrue(projectService.contains("isChallengeWorkspace"),
                "recent projects must filter challenge workspaces out");
    }

    @Test
    void challengeStylesArePresent() throws IOException {
        String styles = WebShellStyles.all();

        assertTrue(styles.contains(".challenge-panel {"));
        assertTrue(styles.contains(".dock-layout.is-challenge-panel-collapsed"),
                "collapse must be driven by the dock layout manager pattern");
        assertTrue(styles.contains(".challenge-rail"));
        assertTrue(styles.contains(".challenge-lobby"));
        assertTrue(styles.contains(".challenge-arena-gate"));
        assertTrue(styles.contains(".challenge-spinner"));
        assertTrue(styles.contains(".challenge-statement-meta"),
                "statement meta must live inside the scrollable statement flow");
        assertFalse(styles.contains(".challenge-header {"),
                "the fixed statement header must not exist; the header scrolls away with the content");
        assertTrue(styles.contains(".editor-groups"));
        assertTrue(styles.contains(".editor-group-split"));
        assertTrue(styles.contains(".editor-group-pane"));
        assertTrue(styles.contains(".editor-groups > .editor-region { flex: 1 1 0;"),
                "the editor region must stretch inside the groups tree or the Monaco surface measures zero and hides");
        assertTrue(styles.contains(".editor-context-menu"));
        assertFalse(styles.contains(".editor-split-root"),
                "the linear split layout is replaced by the editor group tree");
        assertFalse(styles.contains(".shell-workspace.is-challenge"),
                "the global shell grid must not carry challenge columns");
        assertFalse(styles.contains(".challenge-statement-pane"),
                "the loose dock pane styles must not linger");
        assertFalse(styles.contains(".challenge-tests-pane"));
        assertFalse(styles.contains(".challenge-pane-heading"));
        assertFalse(styles.contains(".challenge-explorer"));
    }
}
