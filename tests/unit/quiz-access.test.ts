import { describe, expect, it } from "vitest";
import {
  canUserAccessCourse,
  canUserAccessQuiz,
  computeQuizScore,
  evaluateAnswerReveal,
} from "@/lib/quiz-access";

const teacher = { role: "TEACHER", classGroupId: null, classGroup: null };
const student12A = {
  role: "STUDENT",
  classGroupId: "cls_12a",
  classGroup: { gradeLevel: "12" },
};
const student9A = {
  role: "STUDENT",
  classGroupId: "cls_9a",
  classGroup: { gradeLevel: "9" },
};
const studentUnassigned = {
  role: "STUDENT",
  classGroupId: null,
  classGroup: null,
};

describe("TC-CLS / TC-QUIZ: quiz-access RBAC & scope isolation", () => {
  it("allows TEACHER access to every course and quiz including isGameOnly", () => {
    expect(
      canUserAccessCourse(teacher, { isPublic: false, targetGrade: "12", classGroupId: "cls_12a" })
    ).toBe(true);
    expect(
      canUserAccessQuiz(teacher, {
        isGameOnly: true,
        targetGrade: "12",
        classGroupId: "cls_12a",
      })
    ).toBe(true);
  });

  it("blocks STUDENT from isGameOnly quizzes even in matching class", () => {
    expect(
      canUserAccessQuiz(student12A, {
        isGameOnly: true,
        targetGrade: "12",
        classGroupId: "cls_12a",
      })
    ).toBe(false);
  });

  it("enforces classGroupId and targetGrade isolation (prevents null === null bypass)", () => {
    const course12A = { isPublic: false, targetGrade: "12", classGroupId: "cls_12a" };
    const courseGrade12 = { isPublic: false, targetGrade: "12", classGroupId: null };
    const coursePublic = { isPublic: true, targetGrade: "12", classGroupId: "cls_12a" };

    expect(canUserAccessCourse(student12A, course12A)).toBe(true);
    expect(canUserAccessCourse(student9A, course12A)).toBe(false);
    expect(canUserAccessCourse(studentUnassigned, course12A)).toBe(false);
    expect(canUserAccessCourse(student12A, courseGrade12)).toBe(true);
    expect(canUserAccessCourse(student9A, courseGrade12)).toBe(false);
    expect(canUserAccessCourse(studentUnassigned, courseGrade12)).toBe(false);
    expect(canUserAccessCourse(student9A, coursePublic)).toBe(true);
  });

  it("checks both quiz scope and parent course scope in canUserAccessQuiz", () => {
    const quizUnder12ACourse = {
      isGameOnly: false,
      targetGrade: "",
      classGroupId: null,
      course: { isPublic: false, targetGrade: "12", classGroupId: "cls_12a" },
    };
    expect(canUserAccessQuiz(student12A, quizUnder12ACourse)).toBe(true);
    expect(canUserAccessQuiz(student9A, quizUnder12ACourse)).toBe(false);
  });
});

describe("TC-QUIZ-11: evaluateAnswerReveal 4 modes", () => {
  const now = new Date("2026-12-17T10:00:00Z");
  const futureClose = new Date("2026-12-18T10:00:00Z");
  const pastClose = new Date("2026-12-16T10:00:00Z");

  it("always allows TEACHER to view answers", () => {
    expect(
      evaluateAnswerReveal({
        userRole: "TEACHER",
        mode: "AFTER_CLOSE",
        gradingStatus: "PENDING_REVIEW",
        hasEssay: true,
        closeAt: futureClose,
        submittedCount: 1,
        maxAttempts: 3,
        now,
      }).canReveal
    ).toBe(true);
  });

  it("AUTO hides answers when essay is PENDING_REVIEW, before closeAt, or attempts remain", () => {
    expect(
      evaluateAnswerReveal({
        userRole: "STUDENT",
        mode: "AUTO",
        gradingStatus: "PENDING_REVIEW",
        hasEssay: true,
        closeAt: null,
        submittedCount: 1,
        maxAttempts: 1,
        now,
      }).canReveal
    ).toBe(false);

    expect(
      evaluateAnswerReveal({
        userRole: "STUDENT",
        mode: "AUTO",
        gradingStatus: "AUTO_GRADED",
        hasEssay: false,
        closeAt: futureClose,
        submittedCount: 1,
        maxAttempts: 1,
        now,
      }).canReveal
    ).toBe(false);

    expect(
      evaluateAnswerReveal({
        userRole: "STUDENT",
        mode: "AUTO",
        gradingStatus: "AUTO_GRADED",
        hasEssay: false,
        closeAt: pastClose,
        submittedCount: 1,
        maxAttempts: 3,
        now,
      }).canReveal
    ).toBe(false);

    expect(
      evaluateAnswerReveal({
        userRole: "STUDENT",
        mode: "AUTO",
        gradingStatus: "AUTO_GRADED",
        hasEssay: false,
        closeAt: pastClose,
        submittedCount: 3,
        maxAttempts: 3,
        now,
      }).canReveal
    ).toBe(true);
  });

  it("handles AFTER_SUBMIT, AFTER_GRADED, and AFTER_CLOSE accurately", () => {
    expect(
      evaluateAnswerReveal({
        userRole: "STUDENT",
        mode: "AFTER_SUBMIT",
        gradingStatus: "PENDING_REVIEW",
        hasEssay: true,
        closeAt: futureClose,
        submittedCount: 1,
        maxAttempts: 3,
        now,
      }).canReveal
    ).toBe(true);

    expect(
      evaluateAnswerReveal({
        userRole: "STUDENT",
        mode: "AFTER_GRADED",
        gradingStatus: "PENDING_REVIEW",
        hasEssay: true,
        closeAt: null,
        submittedCount: 1,
        maxAttempts: 1,
        now,
      }).canReveal
    ).toBe(false);

    expect(
      evaluateAnswerReveal({
        userRole: "STUDENT",
        mode: "AFTER_GRADED",
        gradingStatus: "GRADED",
        hasEssay: true,
        closeAt: futureClose,
        submittedCount: 1,
        maxAttempts: 3,
        now,
      }).canReveal
    ).toBe(true);

    expect(
      evaluateAnswerReveal({
        userRole: "STUDENT",
        mode: "AFTER_CLOSE",
        gradingStatus: "GRADED",
        hasEssay: true,
        closeAt: futureClose,
        submittedCount: 1,
        maxAttempts: 3,
        now,
      }).canReveal
    ).toBe(false);

    expect(
      evaluateAnswerReveal({
        userRole: "STUDENT",
        mode: "AFTER_CLOSE",
        gradingStatus: "GRADED",
        hasEssay: true,
        closeAt: pastClose,
        submittedCount: 1,
        maxAttempts: 3,
        now,
      }).canReveal
    ).toBe(true);
  });
});

describe("TC-QUIZ-04: computeQuizScore smart scaling", () => {
  it("keeps raw score for essay/mixed quizzes with totalMax <= 10 (including 0.25 steps)", () => {
    expect(computeQuizScore({ earned: 2.75, totalMax: 4, hasEssay: true })).toEqual({
      score: 2.75,
      scaleMax: 4,
    });
  });

  it("scales pure MCQ or totalMax > 10 quizzes to 10-point scale", () => {
    expect(computeQuizScore({ earned: 3, totalMax: 4, hasEssay: false })).toEqual({
      score: 7.5,
      scaleMax: 10,
    });
    expect(computeQuizScore({ earned: 12, totalMax: 15, hasEssay: true })).toEqual({
      score: 8,
      scaleMax: 10,
    });
    expect(computeQuizScore({ earned: 0, totalMax: 0, hasEssay: false })).toEqual({
      score: 0,
      scaleMax: 10,
    });
  });
});
