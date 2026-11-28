package com.eyecode.language.java.lsp;

import com.eyecode.language.completion.CompletionRequest;
import com.eyecode.language.completion.CompletionResult;
import com.eyecode.language.LanguageFeatureRequest;
import com.eyecode.language.hover.HoverResult;
import com.eyecode.language.navigation.JdtLsNavigationService;
import com.eyecode.language.navigation.NavigationService;
import com.eyecode.language.refactor.PrepareRenameResult;
import com.eyecode.language.refactor.RenamePlan;
import com.eyecode.language.signature.SignatureHelpResult;
import com.eyecode.project.ProjectLifecycleService;
import com.eyecode.project.model.ProjectModel;

import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public final class JdtLsProjectService implements AutoCloseable, ProjectLifecycleService.Listener {
    private static final Duration INITIALIZE_TIMEOUT = Duration.ofSeconds(60);
    private static final Duration COMPLETION_TIMEOUT = Duration.ofMillis(2500);
    private static final Duration FEATURE_TIMEOUT = Duration.ofSeconds(5);
    private final ProjectLifecycleService projects;
    private final ExecutorService lifecycle = Executors.newSingleThreadExecutor(runnable -> {
        Thread thread = new Thread(runnable, "eyecode-jdtls-project");
        thread.setDaemon(true);
        return thread;
    });
    private volatile JdtLsSession session;
    private volatile JdtLsProjectCompletion completion;
    private volatile NavigationService navigation;
    private volatile JdtLsProjectDiagnostics diagnostics;
    private JdtLsProjectDiagnostics.Listener jdtDiagnosticsListener;
    private Future<?> startupTask;
    private long projectGeneration;
    private boolean disposed;

    public JdtLsProjectService(ProjectLifecycleService projects) {
        this.projects = projects;
        projects.addListener(this);
        if (projects.currentProject() != null) onProjectChanged(projects.currentProject());
    }

    @Override
    public synchronized void onProjectChanged(ProjectModel project) {
        if (disposed) return;
        retireSession();
        if (project == null) return;
        Path workspace = project.getRootDir().toAbsolutePath().normalize();
        long generation = projectGeneration;
        startupTask = lifecycle.submit(() -> start(workspace, generation));
    }

    private static Optional<Path> resolveInstallation() {
        String configured = System.getProperty("eyecode.jdtls.home", "").trim();
        if (!configured.isEmpty()) return Optional.of(Path.of(configured));
        String environment = System.getenv("JDTLS_HOME");
        if (environment != null && !environment.isBlank()) {
            Path candidate = Path.of(environment.trim());
            if (isJdtLsInstallation(candidate)) return Optional.of(candidate);
        }
        Path userHome = Path.of(System.getProperty("user.home", "."));
        Path standard = userHome.resolve(".eyecode").resolve("jdtls");
        if (isJdtLsInstallation(standard)) return Optional.of(standard);
        Path vscodeExtensions = userHome.resolve(".vscode").resolve("extensions");
        if (java.nio.file.Files.isDirectory(vscodeExtensions)) {
            try (java.util.stream.Stream<Path> stream = java.nio.file.Files.list(vscodeExtensions)) {
                Optional<Path> server = stream
                        .filter(path -> path.getFileName().toString().startsWith("redhat.java-"))
                        .map(path -> path.resolve("server"))
                        .filter(JdtLsProjectService::isJdtLsInstallation)
                        .max(java.util.Comparator.comparing(path -> path.getParent().getFileName().toString()));
                if (server.isPresent()) return server;
            } catch (java.io.IOException ignored) {
                return Optional.empty();
            }
        }
        return Optional.empty();
    }

    private static boolean isJdtLsInstallation(Path root) {
        Path plugins = root.resolve("plugins");
        if (!java.nio.file.Files.isDirectory(plugins)) return false;
        try (java.nio.file.DirectoryStream<Path> stream = java.nio.file.Files.newDirectoryStream(
                plugins, "org.eclipse.equinox.launcher_*.jar")) {
            return stream.iterator().hasNext();
        } catch (java.io.IOException ignored) {
            return false;
        }
    }

    public Optional<CompletionResult> complete(CompletionRequest request) {
        JdtLsProjectCompletion current = completion;
        if (current == null || !eligible(request)) return Optional.empty();
        return current.complete(request, COMPLETION_TIMEOUT);
    }

    public void synchronizeDocument(Path file, String source, long version) {
        JdtLsProjectCompletion current = completion;
        if (current == null || file == null || source == null) return;
        if (!eligible(file, uriOf(file))) return;
        try {
            current.synchronize(file, source, version);
        } catch (RuntimeException ignored) {
        }
    }

    public Optional<HoverResult> hover(LanguageFeatureRequest request) {
        JdtLsProjectCompletion current = completion;
        if (current == null || !eligible(request.document().sourceFile(), request.document().uri())) return Optional.empty();
        return current.hover(request, FEATURE_TIMEOUT);
    }

    public Optional<SignatureHelpResult> signatureHelp(LanguageFeatureRequest request) {
        JdtLsProjectCompletion current = completion;
        if (current == null || !eligible(request.document().sourceFile(), request.document().uri())) return Optional.empty();
        return current.signatureHelp(request, FEATURE_TIMEOUT);
    }

    public Optional<NavigationService> navigation() {
        return Optional.ofNullable(navigation);
    }

    public JdtLsProjectDiagnostics diagnostics() {
        return diagnostics;
    }

    public synchronized void onJdtDiagnostics(JdtLsProjectDiagnostics.Listener listener) {
        this.jdtDiagnosticsListener = listener;
        JdtLsProjectDiagnostics current = diagnostics;
        if (current != null) current.setListener(listener);
    }

    public Optional<JdtLsCompletionResolveResult> resolveCompletion(com.eyecode.language.completion.CompletionCandidate candidate) {
        JdtLsProjectCompletion current = completion;
        if (current == null || candidate == null || candidate.resolveId().isEmpty()) return Optional.empty();
        try {
            return Optional.ofNullable(current.resolveCandidate(candidate, FEATURE_TIMEOUT));
        } catch (RuntimeException exception) {
            return Optional.empty();
        }
    }

    public void closeDocument(Path file) {
        JdtLsProjectCompletion current = completion;
        if (current != null) current.close(file);
    }

    public synchronized JdtLsLifecycleState state() {
        JdtLsSession current = session;
        if (current == null) return JdtLsLifecycleState.STOPPED;
        JdtLsLifecycleState state = current.state();
        return state == JdtLsLifecycleState.READY && completion == null ? JdtLsLifecycleState.INITIALIZING : state;
    }

    private void start(Path workspace, long generation) {
        JdtLsSession created;
        try {
            Optional<Path> installation = resolveInstallation();
            if (installation.isEmpty()) return;
            Path data = Path.of(System.getProperty("java.io.tmpdir"), "eyecode-jdtls", identity(workspace));
            created = new JdtLsSession(JdtLsProcessConfiguration.fromInstallation(
                    JdtLsToolingJava.currentRuntime(Duration.ofSeconds(5)), installation.get(), data, workspace));
        } catch (RuntimeException ignored) {
            return;
        }
        if (!registerStartingSession(created, generation)) {
            created.close();
            return;
        }
        try {
            created.start();
            created.initialize(INITIALIZE_TIMEOUT);
            onSessionReady(created);
        } catch (RuntimeException ignored) {
            synchronized (this) {
                if (session != created) return;
                detachSession();
            }
            created.close();
        }
    }

    private synchronized boolean registerStartingSession(JdtLsSession created, long generation) {
        if (projectGeneration != generation) return false;
        session = created;
        return true;
    }

    private boolean eligible(CompletionRequest request) {
        return eligible(request.document().sourceFile(), request.document().uri());
    }

    private boolean eligible(Path file, String uri) {
        if (uri.startsWith("lesson://") || file == null) return false;
        ProjectModel project = projects.currentProject();
        return project != null && file.toAbsolutePath().normalize().startsWith(project.getRootDir());
    }

    private void retireSession() {
        projectGeneration++;
        JdtLsSession previous = detachSession();
        if (startupTask != null) {
            startupTask.cancel(true);
            startupTask = null;
        }
        if (previous != null) lifecycle.execute(previous::close);
    }

    private synchronized void onSessionReady(JdtLsSession current) {
        if (session != current || current.state() != JdtLsLifecycleState.READY) return;
        JdtLsDocumentSync documents = new JdtLsDocumentSync();
        JdtLsProjectDiagnostics projectDiagnostics = new JdtLsProjectDiagnostics(documents);
        projectDiagnostics.attach(current);
        projectDiagnostics.setListener(jdtDiagnosticsListener);
        diagnostics = projectDiagnostics;
        navigation = new JdtLsNavigationService(current, documents);
        completion = new JdtLsProjectCompletion(current, documents);
    }

    private JdtLsSession detachSession() {
        JdtLsSession previous = session;
        session = null;
        completion = null;
        navigation = null;
        JdtLsProjectDiagnostics previousDiagnostics = diagnostics;
        diagnostics = null;
        if (previousDiagnostics != null) {
            previousDiagnostics.setListener(null);
            previousDiagnostics.detach();
        }
        return previous;
    }

    private static String identity(Path workspace) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(workspace.toString().getBytes(StandardCharsets.UTF_8));
            return java.util.HexFormat.of().formatHex(hash, 0, 12);
        } catch (java.security.NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }

    public Optional<PrepareRenameResult> prepareRename(Path file, String source, long version, int caretOffset) {
        JdtLsSession current = session;
        if (current == null || current.state() != JdtLsLifecycleState.READY || file == null
                || !eligible(file, uriOf(file))) return Optional.empty();
        synchronized (current) {
            if (session != current || current.state() != JdtLsLifecycleState.READY) return Optional.empty();
            return new JdtLsProjectRefactor(current, projectRoot())
                    .prepareRename(file, source, version, caretOffset, FEATURE_TIMEOUT);
        }
    }

    public Optional<RenamePlan> rename(Path file, String source, long version, int caretOffset, String newName) {
        JdtLsSession current = session;
        if (current == null || current.state() != JdtLsLifecycleState.READY || file == null
                || !eligible(file, uriOf(file))) return Optional.empty();
        synchronized (current) {
            if (session != current || current.state() != JdtLsLifecycleState.READY) return Optional.empty();
            return new JdtLsProjectRefactor(current, projectRoot())
                    .rename(file, source, version, caretOffset, newName, FEATURE_TIMEOUT);
        }
    }

    private Path projectRoot() {
        var project = projects.currentProject();
        return project == null ? null : project.getRootDir();
    }

    private static String uriOf(Path file) {
        return file == null ? "" : file.toAbsolutePath().normalize().toUri().toString();
    }

    @Override
    public void close() {
        synchronized (this) {
            if (disposed) return;
            disposed = true;
            projects.removeListener(this);
            retireSession();
        }
        lifecycle.close();
    }
}
