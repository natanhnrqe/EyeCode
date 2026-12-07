package com.eyecode.lessons.content;

import java.util.List;
import java.util.Objects;

public record LessonPractice(String id, List<LessonInlineContent> instruction, List<LessonFile> files, String entryFileId,
                             String mainClass, PracticeFeedback feedback, String continueFromPracticeId,
                             LessonOutputExpectation expectedOutput, String instructionMarkdown) {
    public LessonPractice(String id, List<LessonInlineContent> instruction, List<LessonFile> files, String entryFileId,
                          String mainClass, PracticeFeedback feedback) {
        this(id, instruction, files, entryFileId, mainClass, feedback, null, null, null);
    }
    public LessonPractice(String id, List<LessonInlineContent> instruction, List<LessonFile> files, String entryFileId) {
        this(id, instruction, files, entryFileId, null, null);
    }
    public LessonPractice {
        instruction = instruction == null ? List.of() : List.copyOf(instruction);
        files = files == null ? List.of() : List.copyOf(files);
        if (id == null || id.isBlank() || (instruction.isEmpty() && (instructionMarkdown == null || instructionMarkdown.isBlank()))
                || files.isEmpty()
                || files.stream().anyMatch(Objects::isNull)
                || files.stream().map(LessonFile::id).distinct().count() != files.size()
                || files.stream().noneMatch(file -> file.id().equals(entryFileId))) {
            throw new IllegalArgumentException("Prática de aula inválida");
        }
        mainClass = mainClass == null || mainClass.isBlank()
                ? files.stream().filter(file -> file.id().equals(entryFileId)).findFirst().orElseThrow().name()
                .replace('\\', '/').replaceAll("\\.java$", "").replace('/', '.') : mainClass;
    }

    public LessonPractice(String id, List<LessonInlineContent> instruction, LessonFile file) {
        this(id, instruction, List.of(Objects.requireNonNull(file)), file.id(), null, null);
    }

    public LessonPractice(String id, List<LessonInlineContent> instruction, String starterCode) {
        this(id, instruction, new LessonFile("main", "Main.java", "java", starterCode, false));
    }

    public String starterCode() {
        return file().starterCode();
    }

    public LessonFile file() {
        return files.stream().filter(file -> file.id().equals(entryFileId)).findFirst().orElseThrow();
    }
}
