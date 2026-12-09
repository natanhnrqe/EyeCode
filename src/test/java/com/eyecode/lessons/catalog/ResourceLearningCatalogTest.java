package com.eyecode.lessons.catalog;

import com.eyecode.documentation.content.DocumentationContentRepository;
import com.eyecode.lessons.content.LessonKind;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ResourceLearningCatalogTest {
    @Test void loadsTheDeclaredCatalog() {
        LearningCatalog catalog = new ResourceLearningCatalog();
        assertEquals(java.util.List.of("java", "algorithms", "data-structures", "spring"),
                catalog.categories().stream().map(LearningCategory::id).toList());
        assertEquals("Strings", catalog.topic("java.strings").orElseThrow().title());
    }

    @Test void exposesRequiredLessonMetadata() {
        LessonDescriptor lesson = new ResourceLearningCatalog().lesson("java.deep-dive.process-builder").orElseThrow();
        assertEquals(LessonDifficulty.ADVANCED, lesson.difficulty());
        assertEquals(30, lesson.estimatedMinutes());
        assertTrue(lesson.concepts().contains("ProcessBuilder"));
    }

    @Test void exposesExplicitKindsForTheExecutableFundamentalsLessons() {
        ResourceLearningCatalog catalog = new ResourceLearningCatalog();
        assertEquals(LessonKind.PRACTICE, catalog.lesson("java.fundamentals.how-java-works").orElseThrow().kind());
        assertEquals(LessonKind.PRACTICE, catalog.lesson("java.fundamentals.first-program").orElseThrow().kind());
        assertEquals(LessonKind.PRACTICE, catalog.lesson("java.fundamentals.variables.int").orElseThrow().kind());
        assertTrue(catalog.lesson("java.fundamentals.variables").isPresent());
        assertTrue(catalog.lesson("java.fundamentals.strings").isPresent());
        assertTrue(catalog.lesson("java.fundamentals.arithmetic").isPresent());
        assertTrue(catalog.lesson("java.fundamentals.assignment").isPresent());
        assertTrue(catalog.lesson("java.fundamentals.comparison").isPresent());
        assertEquals(java.util.List.of("Como Java roda", "Seu primeiro programa Java"),
                catalog.lessonsForTopic("java.fundamentals").stream().limit(2).map(LessonDescriptor::title).toList());
    }

    @Test void keepsTheExistingPrimitiveTypesLessonAsTheSingleRoadmapEntry() {
        ResourceLearningCatalog catalog = new ResourceLearningCatalog();
        LearningTopic fundamentals = catalog.topic("java.fundamentals").orElseThrow();
        assertEquals(java.util.List.of("Primeiros passos", "Variáveis e tipos", "Operadores"),
                fundamentals.roadmapSections().stream().map(LearningRoadmapSection::title).toList());
        assertEquals(1, fundamentals.roadmapSections().stream().flatMap(section -> section.items().stream())
                .filter(item -> "Tipos Primitivos".equals(item.title())).count());
        assertTrue(catalog.lesson("java.fundamentals.variables.int").isPresent());
    }

    @Test void recommendsRealEyeCodeArticlesAndUsesExternalSourcesForUncoveredDetails() {
        var catalog = new ResourceLearningCatalog();
        var documentation = new DocumentationContentRepository();
        var publishedIds = documentation.catalogIdentifiers();
        for (String topic : List.of("java.fundamentals", "java.strings", "java.arrays", "java.object-oriented-programming")) {
            for (var lesson : catalog.lessonsForTopic(topic)) {
                assertFalse(lesson.documentationReferences().isEmpty(), lesson.id());
                for (var reference : lesson.documentationReferences()) {
                    if (reference.id().isBlank()) continue;
                    assertTrue(publishedIds.contains(reference.id()), reference.id());
                    assertFalse(documentation.load(reference.id()).isBlank(), reference.id());
                }
            }
        }
        var encoding = catalog.lesson("java.strings.encoding").orElseThrow().documentationReferences();
        assertEquals(List.of(new LessonDocumentationReference("String", "java/jdk/java.lang/string", "")), encoding);
        var regex = catalog.lesson("java.strings.regex").orElseThrow().documentationReferences();
        assertEquals("java/jdk/java.util/regex", regex.getFirst().id());
        var unicode = catalog.lesson("java.strings.unicode").orElseThrow().documentationReferences();
        assertEquals("java/jdk/java.lang/string", unicode.getFirst().id());
        assertTrue(unicode.stream().anyMatch(reference -> reference.url().endsWith("/Normalizer.html")));
        var arrays = catalog.lesson("java.arrays.creation").orElseThrow().documentationReferences();
        assertEquals("java/jdk/fundamentos/arrays", arrays.getFirst().id());
        var architecture = catalog.lesson("java.object-oriented-programming.dependency-rule").orElseThrow().documentationReferences();
        assertEquals("java/jdk/fundamentos/dependency-rule", architecture.getFirst().id());
    }

    @Test void rejectsDuplicateCategoryIds() {
        assertThrows(IllegalArgumentException.class, () -> new ResourceLearningCatalog(catalog("[" + category("java") + "," + category("java") + "]", "[]", "[]")));
    }

    @Test void rejectsDuplicateTopicIdsAndUnknownLessonReferences() {
        String topics = "[{\"id\":\"topic\",\"categoryId\":\"java\",\"title\":\"Topic\",\"description\":\"\",\"roadmapSections\":[]},"
                + "{\"id\":\"topic\",\"categoryId\":\"java\",\"title\":\"Topic\",\"description\":\"\",\"roadmapSections\":[]}]";
        assertThrows(IllegalArgumentException.class, () -> new ResourceLearningCatalog(catalog("[" + category("java") + "]", topics, "[]")));
        assertThrows(IllegalArgumentException.class, () -> new ResourceLearningCatalog(catalog("[]", "[]", "[" + lesson("missing", "missing") + "]")));
    }

    @Test void rejectsInvalidDifficultyAndDuration() {
        String category = "[" + category("java") + "]";
        String topic = "[{\"id\":\"topic\",\"categoryId\":\"java\",\"title\":\"Topic\",\"description\":\"\",\"roadmapSections\":[]}]";
        assertThrows(IllegalArgumentException.class, () -> new ResourceLearningCatalog(catalog(category, topic,
                "[" + lesson("java", "topic").replace("BEGINNER", "EXPERT") + "]")));
        assertThrows(IllegalArgumentException.class, () -> new ResourceLearningCatalog(catalog(category, topic,
                "[" + lesson("java", "topic").replace("\"estimatedMinutes\":1", "\"estimatedMinutes\":-1") + "]")));
    }

    private static String catalog(String categories, String topics, String lessons) {
        return "{\"categories\":" + categories + ",\"topics\":" + topics + ",\"lessons\":" + lessons + "}";
    }
    private static String category(String id) { return "{\"id\":\"" + id + "\",\"title\":\"Java\",\"description\":\"\"}"; }
    private static String lesson(String categoryId, String topicId) {
        return "{\"id\":\"lesson\",\"title\":\"Lesson\",\"description\":\"Description\",\"categoryId\":\"" + categoryId + "\",\"topicId\":\"" + topicId + "\",\"difficulty\":\"BEGINNER\",\"estimatedMinutes\":1,\"concepts\":[\"concept\"]}";
    }
}
