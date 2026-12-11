import type { PrismaClient } from '@prisma/client';

import { AuthGetMe } from './auth/application/auth-get-me/auth-get-me';
import { AuthLogin } from './auth/application/auth-login/auth-login';
import { AuthLogout } from './auth/application/auth-logout/auth-logout';
import { AuthRefreshToken } from './auth/application/auth-refresh-token/auth-refresh-token';
import { AuthSignup } from './auth/application/auth-signup/auth-signup';
import { ExpressAuthController } from './auth/infrastructure/controller/express-auth-controller';
import { AuthPrismaRepository } from './auth/infrastructure/repository/auth-prisma-repository';
import { RefreshTokenPrismaRepository } from './auth/infrastructure/repository/refresh-token-prisma-repository';

import { ManageCompanies } from './admin/application/manage-companies';
import { ManageCourses } from './admin/application/manage-courses';
import { ManageQuestions } from './admin/application/manage-questions';
import { ManageTags } from './admin/application/manage-tags';
import { ManageTestCases } from './admin/application/manage-test-cases';
import { ManageTests } from './admin/application/manage-tests';
import { AdminController } from './admin/infrastructure/controllers/admin.controller';
import { PrismaCompanyAdminRepository } from './admin/infrastructure/persistence/prisma-company-admin.repository';
import { PrismaCourseAdminRepository } from './admin/infrastructure/persistence/prisma-course-admin.repository';
import { PrismaQuestionAdminRepository } from './admin/infrastructure/persistence/prisma-question-admin.repository';
import { PrismaTagAdminRepository } from './admin/infrastructure/persistence/prisma-tag-admin.repository';
import { PrismaTestCaseAdminRepository } from './admin/infrastructure/persistence/prisma-test-case-admin.repository';
import { PrismaTestAdminRepository } from './admin/infrastructure/persistence/prisma-test-admin.repository';

import { CreateContestUseCase } from './contests/application/use-cases/create-contest.use-case';
import { GetContestByIdUseCase } from './contests/application/use-cases/get-contest-by-id.use-case';
import { GetContestStatsUseCase } from './contests/application/use-cases/get-contest-stats.use-case';
import { GetContestsUseCase } from './contests/application/use-cases/get-contests.use-case';
import { RegisterForContestUseCase } from './contests/application/use-cases/register-for-contest.use-case';
import { UnregisterFromContestUseCase } from './contests/application/use-cases/unregister-from-contest.use-case';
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

import { GetExploreMetadataUseCase } from './explore/application/use-cases/get-explore-metadata.use-case';
import { GetTopicByIdUseCase } from './explore/application/use-cases/get-topic-by-id.use-case';
import { GetTopicsUseCase } from './explore/application/use-cases/get-topics.use-case';
import { UpdateTopicProgressUseCase } from './explore/application/use-cases/update-topic-progress.use-case';
import { ExploreController } from './explore/infrastructure/controllers/explore.controller';
import { PrismaTopicRepository } from './explore/infrastructure/persistence/prisma-topic.repository';

import { GetQuestionsUseCase } from './tests/application/get-questions/GetQuestionsUseCase';
import { GetTestByIdUseCase } from './tests/application/get-test-by-id/GetTestByIdUseCase';
import { GetTestHistoryUseCase } from './tests/application/get-test-history/GetTestHistoryUseCase';
import { GetTestResultUseCase } from './tests/application/get-test-result/GetTestResultUseCase';
import { GetTestSessionUseCase } from './tests/application/get-test-session/GetTestSessionUseCase';
import { GetTestsUseCase } from './tests/application/get-tests/GetTestsUseCase';
import { SaveTestAnswersUseCase } from './tests/application/save-test-answers/SaveTestAnswersUseCase';
import { StartTestUseCase } from './tests/application/start-test/StartTestUseCase';
import { SubmitTestUseCase } from './tests/application/submit-test/SubmitTestUseCase';
import { TestController } from './tests/infraestructure/controller/TestController';
import { TestPrismaRepository } from './tests/infraestructure/repository/TestPrismaRepository';
import type { RefreshTokenRepository } from './auth/domain/repository/refresh-token-repository';

export interface Controllers {
  auth: ExpressAuthController;
  course: ExpressCourseController;
  tests: TestController;
  contests: ContestsController;
  problems: ProblemsController;
  submissions: QueuedSubmissionsController;

  explore: ExploreController;
  admin: AdminController;
  refreshTokenRepository: RefreshTokenRepository;
}

/**
 * Composition root: creates every repository, use case and controller once.
 * This is the only place that knows about Prisma.
 */
export const createContainer = (prisma: PrismaClient): Controllers => {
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
  const topicRepository = new PrismaTopicRepository(prisma);
  const adminCompanyRepository = new PrismaCompanyAdminRepository(prisma);
  const adminTestRepository = new PrismaTestAdminRepository(prisma);

  return {
    refreshTokenRepository,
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
      new SubmitTestUseCase(testRepository),
      new GetTestSessionUseCase(testRepository),
      new SaveTestAnswersUseCase(testRepository),
      new GetTestResultUseCase(testRepository),
      new GetTestHistoryUseCase(testRepository)
    ),
    contests: new ContestsController(
      new GetContestsUseCase(contestRepository),
      new GetContestByIdUseCase(contestRepository),
      new CreateContestUseCase(contestRepository),
      new RegisterForContestUseCase(contestRepository),
      new GetContestStatsUseCase(contestRepository),
      new UnregisterFromContestUseCase(contestRepository)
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
    explore: new ExploreController(
      new GetTopicsUseCase(topicRepository),
      new GetTopicByIdUseCase(topicRepository),
      new GetExploreMetadataUseCase(topicRepository),
      new UpdateTopicProgressUseCase(topicRepository)
    ),
    admin: new AdminController({
      tags: new ManageTags(new PrismaTagAdminRepository(prisma)),
      companies: new ManageCompanies(adminCompanyRepository),
      courses: new ManageCourses(new PrismaCourseAdminRepository(prisma)),
      tests: new ManageTests(adminTestRepository, adminCompanyRepository),
      questions: new ManageQuestions(
        adminTestRepository,
        new PrismaQuestionAdminRepository(prisma)
      ),
      testCases: new ManageTestCases(new PrismaTestCaseAdminRepository(prisma)),
    }),
  };
};
