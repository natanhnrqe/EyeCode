package com.eyecode.ui.web;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

final class WebShellChallengeCatalog {
    private final Map<String, Object> catalog = read("catalog.json");
    private final Map<String, Object> statements = read("statements.json");
    private final Map<String, Map<String, Object>> challenges = loadChallenges(catalog);

    Map<String, Object> overview() {
        return catalog;
    }

    Map<String, Object> challenge(String id) {
        Map<String, Object> challenge = challenges.get(id);
        if (challenge == null) throw new IllegalArgumentException("Desafio desconhecido: " + id);
        return challenge;
    }

    List<String> ids() {
        return List.copyOf(challenges.keySet());
    }

    List<Map<String, Object>> challengesForLearningTopic(String topicId) {
        return objects(catalog.get("challenges")).stream()
                .filter(entry -> topicId.equals(entry.get("learningTopicId")))
                .map(entry -> Map.of("id", entry.get("id"), "title", entry.get("title"),
                        "summary", entry.get("summary"), "estimatedMinutes", entry.get("estimatedMinutes")))
                .toList();
    }

    Map<String, Object> step(String challengeId, String method) {
        Object steps = object(statements.get(challengeId)).get("steps");
        return steps instanceof Map<?, ?> values && values.get(method) instanceof Map<?, ?> entry
                ? object(entry) : Map.of();
    }

    private Map<String, Map<String, Object>> loadChallenges(Map<String, Object> catalog) {
        List<Map<String, Object>> tracks = objects(catalog.get("tracks"));
        Map<String, Map<String, Object>> result = new LinkedHashMap<>();
        for (Map<String, Object> entry : objects(catalog.get("challenges"))) {
            String id = (String) entry.get("id");
            Map<String, Object> track = tracks.stream()
                    .filter(candidate -> Objects.equals(candidate.get("id"), entry.get("trackId")))
                    .findFirst().orElseThrow();
            Map<String, Object> topic = objects(track.get("topics")).stream()
                    .filter(candidate -> Objects.equals(candidate.get("id"), entry.get("topicId")))
                    .findFirst().orElseThrow();
            Map<String, Object> content = object(statements.get(id));
            Map<String, Object> metadata = new LinkedHashMap<>();
            metadata.put("track", track.get("title"));
            metadata.put("topic", topic.get("title"));
            metadata.put("difficulty", entry.get("difficulty"));
            metadata.put("documentationReferences", entry.get("documentationReferences"));
            metadata.put("estimatedMinutes", entry.get("estimatedMinutes"));
            result.put(id, Map.of("id", id, "title", entry.get("title"), "summary", entry.get("summary"),
                    "descriptionMarkdown", content.get("descriptionMarkdown"), "statement", content.get("statement"),
                    "metadata", metadata));
        }
        return result;
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> objects(Object value) {
        return (List<Map<String, Object>>) value;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> object(Object value) {
        return (Map<String, Object>) value;
    }

    private static Map<String, Object> read(String name) {
        String path = "/challenges/" + name;
        try (var stream = WebShellChallengeCatalog.class.getResourceAsStream(path)) {
            if (stream == null) throw new IllegalStateException("Missing challenge resource " + path);
            return WebShellProtocolCodec.decodeObject(new String(stream.readAllBytes(), StandardCharsets.UTF_8));
        } catch (IOException exception) {
            throw new IllegalStateException("Could not read challenge resource " + path, exception);
        }
    }
}
