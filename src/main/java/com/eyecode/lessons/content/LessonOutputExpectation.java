package com.eyecode.lessons.content;

import java.util.List;

public record LessonOutputExpectation(List<String> requiredLines, int additionalLines) {
    public LessonOutputExpectation {
        requiredLines = List.copyOf(requiredLines);
        if (requiredLines.isEmpty() || requiredLines.stream().anyMatch(String::isBlank) || additionalLines < 0) {
            throw new IllegalArgumentException("Saída esperada da prática inválida");
        }
    }
}
