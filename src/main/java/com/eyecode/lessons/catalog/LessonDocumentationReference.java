package com.eyecode.lessons.catalog;

import java.net.URI;

public record LessonDocumentationReference(String title, String id, String url) {
    public LessonDocumentationReference {
        if (title == null || title.isBlank() || id == null || url == null || id.isBlank() == url.isBlank()) {
            throw new IllegalArgumentException("Referência de documentação inválida");
        }
        if (!id.isBlank() && (!id.matches("[a-z0-9][a-z0-9/._-]*") || id.contains(".."))) {
            throw new IllegalArgumentException("Identificador de documentação inválido: " + id);
        }
        if (!url.isBlank()) {
            URI target = URI.create(url);
            if (target.getHost() == null || !("https".equalsIgnoreCase(target.getScheme())
                    || "http".equalsIgnoreCase(target.getScheme()))) {
                throw new IllegalArgumentException("URL de documentação inválida: " + url);
            }
        }
    }
}
