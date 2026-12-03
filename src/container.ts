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
import { ExpressCourseController } from './course/infrastructure/controller/express-course-controller';
import { CoursePrismaRepository } from './course/infrastructure/repository/course-prisma-repository';
import { EnrollmentPrismaRepository } from './course/infrastructure/repository/enrollment-prisma-repository';

import { CreateProblemUseCase } from './problems/application/use-cases/create-problem.use-case';
import { GetProblemByIdUseCase } from './problems/application/use-cases/get-problem-by-id.use-case';
import { GetProblemBySlugUseCase } from './problems/application/use-cases/get-problem-by-slug.use-case';
import { GetProblemsUseCase } from './problems/application/use-cases/get-problems.use-case';
import { GetStatsUseCase } from './problems/application/use-cases/get-stats.use-case';
import { GetTagsUseCase } from './problems/application/use-cases/get-tags.use-case';
import { UpdateProblemUseCase } from './problems/application/use-cases/update-problem.use-case';
import { ProblemsController } from './problems/infrastructure/controllers/problems.controller';
import { PrismaProblemRepository } from './problems/infrastructure/persistence/prisma-problem.repository';

import { GetExploreMetadataUseCase } from './explore/application/use-cases/get-explore-metadata.use-case';
import { GetTopicByIdUseCase } from './explore/application/use-cases/get-topic-by-id.use-case';
import { GetTopicsUseCase } from './explore/application/use-cases/get-topics.use-case';
import { UpdateTopicProgressUseCase } from './explore/application/use-cases/update-topic-progress.use-case';
import { ExploreController } from './explore/infrastructure/controllers/explore.controller';
import { PrismaTopicRepository } from './explore/infrastructure/persistence/prisma-topic.repository';

import { CreateSubmissionUseCase } from './submissions/application/use-cases/create-submission.use-case';
import { GetSubmissionByIdUseCase } from './submissions/application/use-cases/get-submission-by-id.use-case';
import { GetSubmissionsByUserUseCase } from './submissions/application/use-cases/get-submissions-by-user.use-case';
import { SubmissionsController } from './submissions/infrastructure/controllers/submissions.controller';
import { PrismaSubmissionRepository } from './submissions/infrastructure/persistence/prisma-submission.repository';
import { DefaultExecutionWorker } from './submissions/infrastructure/services/default-execution-worker';

import { GetQuestionsUseCase } from './tests/application/get-questions/GetQuestionsUseCase';
import { GetTestByIdUseCase } from './tests/application/get-test-by-id/GetTestByIdUseCase';
import { GetTestsUseCase } from './tests/application/get-tests/GetTestsUseCase';
import { StartTestUseCase } from './tests/application/start-test/StartTestUseCase';
import { SubmitTestUseCase } from './tests/application/submit-test/SubmitTestUseCase';
import { TestController } from './tests/infraestructure/controller/TestController';
import { TestPrismaRepository } from './tests/infraestructure/repository/TestPrismaRepository';

export interface Controllers {
  auth: ExpressAuthController;
  course: ExpressCourseController;
  tests: TestController;
  contests: ContestsController;
  problems: ProblemsController;
  submissions: SubmissionsController;
  explore: ExploreController;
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
  const contestRepository = new PrismaContestRepository(prisma);
  const problemRepository = new PrismaProblemRepository(prisma);
  const submissionRepository = new PrismaSubmissionRepository(prisma);
  const topicRepository = new PrismaTopicRepository(prisma);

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
      new CourseGetByUser(enrollmentRepository, courseRepository)
    ),
    tests: new TestController(
      new GetTestsUseCase(testRepository),
      new GetTestByIdUseCase(testRepository),
      new StartTestUseCase(testRepository),
      new GetQuestionsUseCase(testRepository),
      new SubmitTestUseCase(testRepository)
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
      problemRepository
    ),
    submissions: new SubmissionsController(
      new CreateSubmissionUseCase(
        submissionRepository,
        new DefaultExecutionWorker()
      ),
      new GetSubmissionByIdUseCase(submissionRepository),
      new GetSubmissionsByUserUseCase(submissionRepository)
    ),
    explore: new ExploreController(
      new GetTopicsUseCase(topicRepository),
      new GetTopicByIdUseCase(topicRepository),
      new GetExploreMetadataUseCase(topicRepository),
      new UpdateTopicProgressUseCase(topicRepository)
    ),
  };
};
