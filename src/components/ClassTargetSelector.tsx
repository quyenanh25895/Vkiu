"use client";

import { useEffect, useRef, useState } from "react";
import { GRADE_LEVELS } from "@/lib/utils";

export interface ClassGroupOption {
  id: string;
  name: string;
  gradeLevel: string;
  classCode: string;
}

export interface CourseTargetOption {
  id: string;
  title: string;
  targetGrade: string;
  classGroupId: string | null;
  classGroupGrade?: string;
}

interface ClassTargetSelectorProps {
  classGroups: ClassGroupOption[];
  courses?: CourseTargetOption[];
  defaultGrade?: string;
  defaultClassGroupId?: string;
  defaultCourseId?: string;
  onChangeTarget?: (target: {
    targetGrade: string;
    classGroupId: string;
    courseId: string;
  }) => void;
  compact?: boolean;
}

function courseMatchesFilter(
  course: CourseTargetOption,
  selectedGrade: string,
  selectedClassGroupId: string
): boolean {
  const effectiveCourseGrade = course.targetGrade || course.classGroupGrade || "";

  // Nếu đã chọn mã lớp cụ thể: chỉ hiện chuyên đề của đúng mã lớp đó, hoặc chuyên đề chung của cả khối đó, hoặc chuyên đề chung tất cả khối
  if (selectedClassGroupId) {
    if (course.classGroupId) {
      return course.classGroupId === selectedClassGroupId;
    }
    if (effectiveCourseGrade && selectedGrade) {
      return effectiveCourseGrade === selectedGrade;
    }
    return effectiveCourseGrade === "";
  }

  // Nếu chọn Khối (VD: Khối 9) nhưng để "Tất cả mã lớp": chỉ hiện chuyên đề thuộc Khối 9 hoặc chuyên đề chung tất cả các khối (không hiện Khối 12)
  if (selectedGrade) {
    if (effectiveCourseGrade) {
      return effectiveCourseGrade === selectedGrade;
    }
    return true;
  }

  // Nếu để "Tất cả các khối": hiện toàn bộ
  return true;
}

export function ClassTargetSelector({
  classGroups,
  courses,
  defaultGrade = "",
  defaultClassGroupId = "",
  defaultCourseId = "",
  onChangeTarget,
  compact = false,
}: ClassTargetSelectorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [grade, setGrade] = useState(defaultGrade);
  const [classGroupId, setClassGroupId] = useState(defaultClassGroupId);
  const [courseId, setCourseId] = useState(defaultCourseId);

  // Đồng bộ lại state controlled khi form cha gọi form.reset() sau khi tạo mới thành công
  useEffect(() => {
    const form = containerRef.current?.closest("form");
    if (!form) return;
    const handleReset = () => {
      setGrade(defaultGrade);
      setClassGroupId(defaultClassGroupId);
      setCourseId(defaultCourseId);
      onChangeTarget?.({
        targetGrade: defaultGrade,
        classGroupId: defaultClassGroupId,
        courseId: defaultCourseId,
      });
    };
    form.addEventListener("reset", handleReset);
    return () => form.removeEventListener("reset", handleReset);
  }, [defaultGrade, defaultClassGroupId, defaultCourseId, onChangeTarget]);

  const filteredClasses = grade
    ? classGroups.filter((cg) => !cg.gradeLevel || cg.gradeLevel === grade)
    : classGroups;

  const filteredCourses = courses
    ? courses.filter((c) => courseMatchesFilter(c, grade, classGroupId))
    : [];

  function handleGradeChange(nextGrade: string) {
    setGrade(nextGrade);
    let nextClassId = classGroupId;
    if (nextGrade && classGroupId) {
      const found = classGroups.find((c) => c.id === classGroupId);
      if (found && found.gradeLevel && found.gradeLevel !== nextGrade) {
        nextClassId = "";
        setClassGroupId("");
      }
    }

    let nextCourseId = courseId;
    if (courses && courseId) {
      const currentCourse = courses.find((c) => c.id === courseId);
      if (currentCourse && !courseMatchesFilter(currentCourse, nextGrade, nextClassId)) {
        nextCourseId = "";
        setCourseId("");
      }
    }

    onChangeTarget?.({
      targetGrade: nextGrade,
      classGroupId: nextClassId,
      courseId: nextCourseId,
    });
  }

  function handleClassChange(nextClassId: string) {
    setClassGroupId(nextClassId);
    let nextGrade = grade;
    if (nextClassId) {
      const found = classGroups.find((c) => c.id === nextClassId);
      if (found?.gradeLevel) {
        nextGrade = found.gradeLevel;
        setGrade(nextGrade);
      }
    }

    let nextCourseId = courseId;
    if (courses && courseId) {
      const currentCourse = courses.find((c) => c.id === courseId);
      if (currentCourse && !courseMatchesFilter(currentCourse, nextGrade, nextClassId)) {
        nextCourseId = "";
        setCourseId("");
      }
    }

    onChangeTarget?.({
      targetGrade: nextGrade,
      classGroupId: nextClassId,
      courseId: nextCourseId,
    });
  }

  function handleCourseChange(nextCourseId: string) {
    setCourseId(nextCourseId);
    onChangeTarget?.({
      targetGrade: grade,
      classGroupId,
      courseId: nextCourseId,
    });
  }

  const selectCls = compact
    ? "w-full min-w-0 rounded-lg border border-[#D8CEC0] bg-white px-2.5 py-1.5 text-xs"
    : "w-full min-w-0 rounded-xl border border-[#D8CEC0] bg-white px-3 py-2 text-sm font-medium text-[#1F2421]";

  const gridCols = courses
    ? "grid gap-2.5 sm:grid-cols-3"
    : "grid gap-2.5 sm:grid-cols-2";

  return (
    <div ref={containerRef} className={gridCols}>
      <div className="min-w-0">
        {!compact && (
          <label className="mb-1 block text-xs font-semibold text-[#544C44]">
            1. Khối lớp
          </label>
        )}
        <select
          name="targetGrade"
          value={grade}
          onChange={(e) => handleGradeChange(e.target.value)}
          className={selectCls}
        >
          <option value="">Tất cả các khối</option>
          {GRADE_LEVELS.map((g) => (
            <option key={g} value={g}>
              Khối {g}
            </option>
          ))}
        </select>
      </div>

      <div className="min-w-0">
        {!compact && (
          <label className="mb-1 block text-xs font-semibold text-[#544C44]">
            2. Mã lớp cụ thể
          </label>
        )}
        <select
          name="classGroupId"
          value={classGroupId}
          onChange={(e) => handleClassChange(e.target.value)}
          className={selectCls}
        >
          <option value="">
            {grade ? `Tất cả mã lớp Khối ${grade}` : "Tất cả mã lớp"}
          </option>
          {filteredClasses.map((cg) => (
            <option key={cg.id} value={cg.id}>
              {cg.classCode ? `Lớp ${cg.classCode} — ${cg.name}` : cg.name}
            </option>
          ))}
        </select>
      </div>

      {courses && (
        <div className="min-w-0">
          {!compact && (
            <label className="mb-1 block text-xs font-semibold text-[#544C44]">
              3. Chuyên đề {grade ? `(Khối ${grade})` : ""}
            </label>
          )}
          <select
            name="courseId"
            value={courseId}
            onChange={(e) => handleCourseChange(e.target.value)}
            className={selectCls}
          >
            <option value="">-- Đề độc lập (không gắn chuyên đề) --</option>
            {filteredCourses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
