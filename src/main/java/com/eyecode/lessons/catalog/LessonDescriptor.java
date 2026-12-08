package com.eyecode.lessons.catalog;

import com.eyecode.lessons.content.LessonKind;

import java.util.List;

public record LessonDescriptor(String id, String title, String description, String categoryId,
                               String topicId, LessonDifficulty difficulty, int estimatedMinutes,
                               LessonKind kind, List<String> concepts,
                               List<LessonDocumentationReference> documentationReferences) {
    public LessonDescriptor(String id, String title, String description, String categoryId,
                            String topicId, LessonDifficulty difficulty, int estimatedMinutes,
                            LessonKind kind, List<String> concepts) {
        this(id, title, description, categoryId, topicId, difficulty, estimatedMinutes, kind, concepts, List.of());
    }

    public LessonDescriptor {
        concepts = List.copyOf(concepts);
        documentationReferences = List.copyOf(documentationReferences);
    }
}
