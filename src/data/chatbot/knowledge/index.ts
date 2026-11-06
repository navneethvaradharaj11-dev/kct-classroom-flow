import type { KnowledgeItem } from "./types";
import { conversationalGreetingsKnowledge } from "./00-conversational-greetings";
import { platformOverviewKnowledge } from "./01-platform-overview";
import { kctPulseFeaturesKnowledge } from "./02-kct-pulse-features";
import { studentWorkflowsKnowledge } from "./03-student-workflows";
import { facultyDashboardKnowledge } from "./04-faculty-dashboard";
import { sessionManagementKnowledge } from "./05-session-management";
import { sessionCodesJoiningKnowledge } from "./06-session-codes-joining";
import { questionsPollsQuizzesKnowledge } from "./07-questions-polls-quizzes";
import { responsesParticipationKnowledge } from "./08-responses-participation";
import { classroomIntelligenceKnowledge } from "./09-classroom-intelligence";
import { engagementAnalyticsKnowledge } from "./10-engagement-analytics";
import { reportsAnalyticsKnowledge } from "./11-reports-analytics";
import { developerPortalKnowledge } from "./12-developer-portal";
import { loginAuthenticationKnowledge } from "./13-login-authentication";
import { troubleshootingKnowledge } from "./14-troubleshooting";
import { faqsKnowledge } from "./15-faqs";
import { privacySecurityKnowledge } from "./16-privacy-security";
import { departmentCurriculaKnowledge } from "./17-department-curricula";
import { aiEngineProvidersKnowledge } from "./18-ai-engine-providers";
import { kctCampusLifeKnowledge } from "./19-kct-campus-life";

export * from "./types";

/**
 * Complete, in-repository structured knowledge base for KCT PULSE.
 * Maintained locally with 0 external API dependencies.
 */
export const ALL_KNOWLEDGE_ITEMS: KnowledgeItem[] = [
  ...conversationalGreetingsKnowledge,
  ...platformOverviewKnowledge,
  ...kctPulseFeaturesKnowledge,
  ...studentWorkflowsKnowledge,
  ...facultyDashboardKnowledge,
  ...sessionManagementKnowledge,
  ...sessionCodesJoiningKnowledge,
  ...questionsPollsQuizzesKnowledge,
  ...responsesParticipationKnowledge,
  ...classroomIntelligenceKnowledge,
  ...engagementAnalyticsKnowledge,
  ...reportsAnalyticsKnowledge,
  ...developerPortalKnowledge,
  ...loginAuthenticationKnowledge,
  ...troubleshootingKnowledge,
  ...faqsKnowledge,
  ...privacySecurityKnowledge,
  ...departmentCurriculaKnowledge,
  ...aiEngineProvidersKnowledge,
  ...kctCampusLifeKnowledge,
];

/**
 * Quick access lookup map by ID
 */
export const KNOWLEDGE_BY_ID = new Map<string, KnowledgeItem>(
  ALL_KNOWLEDGE_ITEMS.map((item) => [item.id, item]),
);

