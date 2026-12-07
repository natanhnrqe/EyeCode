package com.eyecode.lessons.content;

import com.eyecode.lessons.presentation.PresentationProgram;

import java.util.List;

public record LessonPresentation(String id, List<LessonEditorCommand> commands, LessonAnnotation annotation, String canonicalCode,
                                 LessonPresentationTransition transition, PresentationProgram program,
                                 PresentationProgram reverseProgram, boolean runnable) {
    public LessonPresentation(String id, List<LessonEditorCommand> commands, LessonAnnotation annotation, String canonicalCode) {
        this(id, commands, annotation, canonicalCode, LessonPresentationTransition.AUTO, null, null, false);
    }

    public LessonPresentation(String id, List<LessonEditorCommand> commands, LessonAnnotation annotation) {
        this(id, commands, annotation, null);
    }

    public LessonPresentation {
        if (id == null || id.isBlank() || commands == null) throw new IllegalArgumentException("Apresentação de aula inválida");
        commands = List.copyOf(commands);
        transition = transition == null ? LessonPresentationTransition.AUTO : transition;
        if (runnable && (canonicalCode == null || canonicalCode.isBlank())) {
            throw new IllegalArgumentException("Exemplo executável precisa de código-fonte");
        }
    }

    public LessonPresentation withProgram(PresentationProgram compiledProgram) {
        return new LessonPresentation(id, commands, annotation, canonicalCode, transition, compiledProgram, null, runnable);
    }

    public LessonPresentation withPrograms(PresentationProgram compiledProgram, PresentationProgram compiledReverseProgram) {
        return new LessonPresentation(id, commands, annotation, canonicalCode, transition, compiledProgram, compiledReverseProgram, runnable);
    }
}
