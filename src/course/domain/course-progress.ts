export interface CourseProgress {
  completedLessons: number;
  totalLessons: number;
  percentage: number;
}

export const calculateProgress = (
  completedLessons: number,
  totalLessons: number
): CourseProgress => {
  const total = Math.max(0, totalLessons);
  const completed = Math.min(Math.max(0, completedLessons), total);

  return {
    completedLessons: completed,
    totalLessons: total,
    percentage: total === 0 ? 0 : Math.round((completed / total) * 100),
  };
};
