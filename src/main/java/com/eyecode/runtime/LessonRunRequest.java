package com.eyecode.runtime;

import java.util.List;

public record LessonRunRequest(List<SourceFile> files, String mainClass, String sessionId, String practiceId) {
    public record SourceFile(String name, String source, String uri) {
        public SourceFile {
            if (name == null || name.isBlank() || source == null) throw new IllegalArgumentException("Lesson source is required");
            uri = uri == null ? "" : uri;
        }

        public SourceFile(String name, String source) {
            this(name, source, "");
        }
    }

    public LessonRunRequest(List<SourceFile> files, String mainClass) {
        this(files, mainClass, "", "");
    }

    public LessonRunRequest {
        files = files == null ? List.of() : List.copyOf(files);
        if (files.isEmpty() || mainClass == null || mainClass.isBlank()) {
            throw new IllegalArgumentException("Lesson workspace and main class are required");
        }
        sessionId = sessionId == null ? "" : sessionId;
        practiceId = practiceId == null ? "" : practiceId;
    }
}
