import { GetTestSessionUseCase } from './tests/application/get-test-session/GetTestSessionUseCase';
import { SaveTestAnswersUseCase } from './tests/application/save-test-answers/SaveTestAnswersUseCase';
import { GetTestResultUseCase } from './tests/application/get-test-result/GetTestResultUseCase';
import { GetTestHistoryUseCase } from './tests/application/get-test-history/GetTestHistoryUseCase';
import type { PrismaClient } from '@prisma/client';

import { AuthGetMe } from './auth/application/auth-get-me/auth-get-me';
import { AuthLogin } from './auth/application/auth-login/auth-login';
import { AuthLogout } from './auth/application/auth-logout/auth-logout';
import { AuthRefreshToken } from './auth/application/auth-refresh-token/auth-refresh-token';
import { AuthSignup } from './auth/application/auth-signup/auth-signup';
import { ExpressAuthController } from './auth/infrastructure/controller/express-auth-controller';
import { AuthPrismaRepository } from './auth/infrastructure/repository/auth-prisma-repository';
import { RefreshTokenPrismaRepository } from './auth/infrastructure/repository/refresh-token-prisma-repository';

import { CreateContestUseCase } from './contests/application/use-cases/create-contest.use-case';
import { GetContestByIdUseCase } from './contests/application/use-cases/get-contest-by-id.use-case';
import { GetContestStatsUseCase } from './contests/application/use-cases/get-contest-stats.use-case';
import { GetContestsUseCase } from './contests/application/use-cases/get-contests.use-case';
import { RegisterForContestUseCase } from './contests/application/use-cases/register-for-contest.use-case';
import { ContestsController } from './contests/infrastructure/controllers/contests.controller';
import { PrismaContestRepository } from './contests/infrastructure/persistence/prisma-contest.repository';

import { CourseEnroll } from './course/application/course-enroll/course-enroll';
import { CourseGetAll } from './course/application/course-get-all/course-get-all';
import { CourseGetById } from './course/application/course-get-by-id/course-get-by-id';
import { CourseGetByUser } from './course/application/course-get-by-user/course-get-by-user';
import { CourseGetLessons } from './course/application/course-get-lessons/course-get-lessons';
import { CourseCompleteLesson } from './course/application/course-complete-lesson/course-complete-lesson';
import { ExpressCourseController } from './course/infrastructure/controller/express-course-controller';
import { CoursePrismaRepository } from './course/infrastructure/repository/course-prisma-repository';
import { EnrollmentPrismaRepository } from './course/infrastructure/repository/enrollment-prisma-repository';
import { LessonPrismaRepository } from './course/infrastructure/repository/lesson-prisma-repository';

import { CreateProblemUseCase } from './problems/application/use-cases/create-problem.use-case';
import { DeleteProblemUseCase } from './problems/application/use-cases/delete-problem.use-case';
import { GetProblemByIdUseCase } from './problems/application/use-cases/get-problem-by-id.use-case';
import { GetProblemBySlugUseCase } from './problems/application/use-cases/get-problem-by-slug.use-case';
import { GetProblemsUseCase } from './problems/application/use-cases/get-problems.use-case';
import { GetStatsUseCase } from './problems/application/use-cases/get-stats.use-case';
import { GetTagsUseCase } from './problems/application/use-cases/get-tags.use-case';
import { UpdateProblemUseCase } from './problems/application/use-cases/update-problem.use-case';
import { ProblemsController } from './problems/infrastructure/controllers/problems.controller';
import { PrismaProblemRepository } from './problems/infrastructure/persistence/prisma-problem.repository';

import { config } from '@config';
import { QueueSubmission } from './submissions/application/queue-submission';
import { QueuedSubmissionsController } from './submissions/infrastructure/controllers/queued-submissions.controller';
import { PrismaQueuedSubmissionStore } from './submissions/infrastructure/persistence/prisma-queued-submission.store';

import { GetQuestionsUseCase } from './tests/application/get-questions/GetQuestionsUseCase';
import { GetTestByIdUseCase } from './tests/application/get-test-by-id/GetTestByIdUseCase';
import { GetTestsUseCase } from './tests/application/get-tests/GetTestsUseCase';
import { StartTestUseCase } from './tests/application/start-test/StartTestUseCase';
import { SubmitTestUseCase } from './tests/application/submit-test/SubmitTestUseCase';
import { TestController } from './tests/infraestructure/controller/TestController';
import { TestPrismaRepository } from './tests/infraestructure/repository/TestPrismaRepository';
import { CodeRunnerProgrammingGrader } from './tests/infraestructure/grading/CodeRunnerProgrammingGrader';
import { PistonCodeRunner } from './infrastructure/code-runner/piston-code-runner';
import type { CodeRunner } from './domain/code-runner/code-runner.interface';

export interface Controllers {
  auth: ExpressAuthController;
  course: ExpressCourseController;
  tests: TestController;
  contests: ContestsController;
  problems: ProblemsController;
  submissions: QueuedSubmissionsController;
}

export const createTestSubmissionUseCase = (
  prisma: PrismaClient,
  runner: CodeRunner = new PistonCodeRunner({ maxRetries: 0 })
) =>
  new SubmitTestUseCase(
    new TestPrismaRepository(prisma),
    new CodeRunnerProgrammingGrader(runner)
  );

/**
 * Composition root: creates every repository, use case and controller once.
 * This is the only place that knows about Prisma.
 */
export const createContainer = (
  prisma: PrismaClient,
  options: { testRunner?: CodeRunner } = {}
): Controllers => {
  const authRepository = new AuthPrismaRepository(prisma);
  const refreshTokenRepository = new RefreshTokenPrismaRepository(prisma);
  const testRepository = new TestPrismaRepository(prisma);
  const courseRepository = new CoursePrismaRepository(prisma);
  const enrollmentRepository = new EnrollmentPrismaRepository(prisma);
  const lessonRepository = new LessonPrismaRepository(prisma);
  const contestRepository = new PrismaContestRepository(prisma);
  const problemRepository = new PrismaProblemRepository(prisma);
  const submissionStore = new PrismaQueuedSubmissionStore(
    prisma,
    config.execution.queueEnabled
  );

  return {
    auth: new ExpressAuthController(
      new AuthSignup(authRepository),
      new AuthLogin(authRepository, refreshTokenRepository),
      new AuthGetMe(authRepository),
      new AuthRefreshToken(authRepository, refreshTokenRepository),
      new AuthLogout(refreshTokenRepository)
    ),
    course: new ExpressCourseController(
      new CourseGetAll(courseRepository),
      new CourseGetById(courseRepository),
      new CourseEnroll(enrollmentRepository),
      new CourseGetByUser(
        enrollmentRepository,
        courseRepository,
        lessonRepository
      ),
      new CourseGetLessons(
        courseRepository,
        enrollmentRepository,
        lessonRepository
      ),
      new CourseCompleteLesson(
        courseRepository,
        enrollmentRepository,
        lessonRepository
      )
    ),
    tests: new TestController(
      new GetTestsUseCase(testRepository),
      new GetTestByIdUseCase(testRepository),
      new StartTestUseCase(testRepository),
      new GetQuestionsUseCase(testRepository),
      createTestSubmissionUseCase(prisma, options.testRunner),
      new GetTestSessionUseCase(testRepository),
      new SaveTestAnswersUseCase(testRepository),
      new GetTestResultUseCase(testRepository),
      new GetTestHistoryUseCase(testRepository)
    ),
    contests: new ContestsController(
      new GetContestsUseCase(contestRepository),
      new GetContestByIdUseCase(contestRepository),
      new CreateContestUseCase(contestRepository),
      new RegisterForContestUseCase(contestRepository, prisma),
      new GetContestStatsUseCase(contestRepository)
    ),
    problems: new ProblemsController(
      new GetProblemsUseCase(problemRepository),
      new GetProblemByIdUseCase(problemRepository),
      new GetProblemBySlugUseCase(problemRepository),
      new GetTagsUseCase(problemRepository),
      new GetStatsUseCase(problemRepository),
      new CreateProblemUseCase(problemRepository),
      new UpdateProblemUseCase(problemRepository),
      new DeleteProblemUseCase(problemRepository)
    ),
    submissions: new QueuedSubmissionsController(
      new QueueSubmission(submissionStore),
      submissionStore
    ),
  };
};
