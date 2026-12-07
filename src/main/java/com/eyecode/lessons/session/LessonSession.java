package com.eyecode.lessons.session;

import com.eyecode.lessons.content.LessonContent;
import com.eyecode.lessons.content.LessonStep;
import com.eyecode.lessons.content.LessonStepType;

import java.util.UUID;

public final class LessonSession {
    private final String sessionId = UUID.randomUUID().toString();
    private final LessonContent content;
    private int currentStepIndex;
    private int currentPresentationIndex;
    private LessonSessionPhase phase;
    private LessonNavigationDirection navigationDirection = LessonNavigationDirection.NONE;
    private boolean practiceCompleted;
    private LessonSessionState state = LessonSessionState.ACTIVE;

    LessonSession(LessonContent content) {
        this.content = content;
        phase = entryPhase(content.steps().getFirst());
    }
    public String sessionId() { return sessionId; }
    public LessonContent content() { return content; }
    public int currentStepIndex() { return currentStepIndex; }
    public int currentPresentationIndex() { return currentPresentationIndex; }
    public LessonSessionState state() { return state; }
    public LessonSessionPhase phase() { return phase; }
    public LessonNavigationDirection navigationDirection() { return navigationDirection; }
    public boolean practiceCompleted() { return practiceCompleted; }
    boolean canReturnToPresentation() {
        return phase == LessonSessionPhase.PRACTICE && content.steps().get(currentStepIndex).type() == LessonStepType.DEMO;
    }
    void next() {
        int previousStep = currentStepIndex;
        int previousPresentation = currentPresentationIndex;
        LessonSessionPhase previousPhase = phase;
        if (currentPresentationIndex < content.steps().get(currentStepIndex).presentations().size() - 1) {
            currentPresentationIndex++;
        } else if (content.steps().get(currentStepIndex).practice() != null && phase == LessonSessionPhase.PRESENTATION) {
            phase = LessonSessionPhase.PRACTICE;
        } else if (phase == LessonSessionPhase.PRACTICE && !practiceCompleted) {
            return;
        } else if (currentStepIndex < content.steps().size() - 1) {
            currentStepIndex++;
            currentPresentationIndex = 0;
            practiceCompleted = false;
            phase = entryPhase(content.steps().get(currentStepIndex));
        }
        navigationDirection = previousStep != currentStepIndex || previousPresentation != currentPresentationIndex || previousPhase != phase
                ? LessonNavigationDirection.FORWARD : LessonNavigationDirection.NONE;
    }
    void previous() {
        int previousStep = currentStepIndex;
        int previousPresentation = currentPresentationIndex;
        LessonSessionPhase previousPhase = phase;
        if (canReturnToPresentation()) {
            phase = LessonSessionPhase.PRESENTATION;
            practiceCompleted = false;
        } else if (currentPresentationIndex > 0) {
            currentPresentationIndex--;
        } else if (currentStepIndex > 0) {
            currentStepIndex--;
            LessonStep step = content.steps().get(currentStepIndex);
            currentPresentationIndex = step.presentations().size() - 1;
            phase = entryPhase(step);
            practiceCompleted = false;
        }
        navigationDirection = previousStep != currentStepIndex || previousPresentation != currentPresentationIndex || previousPhase != phase
                ? LessonNavigationDirection.BACKWARD : LessonNavigationDirection.NONE;
    }
    void completePractice() { recordPracticeVerification(true); }
    void recordPracticeVerification(boolean successful) {
        if (phase != LessonSessionPhase.PRACTICE) throw new IllegalStateException("Prática não está ativa");
        practiceCompleted = successful;
        navigationDirection = LessonNavigationDirection.NONE;
    }

    private static LessonSessionPhase entryPhase(LessonStep step) {
        return step.type() == LessonStepType.PRACTICE ? LessonSessionPhase.PRACTICE : LessonSessionPhase.PRESENTATION;
    }
    void close() { state = LessonSessionState.CLOSED; }
}
