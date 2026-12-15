import { sequelize } from '../config/database.js';
import { PlatformCrmAccount, PlatformCrmContact } from './PlatformCrm.js';
import { CrmCycle, CrmProspect, CrmApplication, CrmStageEvent, CrmFollowup, CrmDraft, CrmConsent, CrmPrivacyCase } from './Crm.js';
import { Institution } from './Institution.js';
import { EmailVerification, GuardianConsent, Role, User } from './User.js';
import { UserSession } from './UserSession.js';
import { Course, CourseTeacher, Enrollment } from './Course.js';
import { Module, Topic, TopicPrerequisite, Lesson, LessonProgress } from './Content.js';
import { Assessment, Question, QuestionOption, AssessmentAttempt, AttemptAnswer, AttemptExit, AssessmentExitExemption } from './Assessment.js';
import { TopicMastery, LearningRecommendation, AiThread, AiMessage, AuditLog } from './Learning.js';
import {
  ClassSession, SessionAttendance, ClassGuest, ClassChatMessage, Announcement, Material, LessonComment, Assignment, AssignmentSubmission,
  MaterialPermission, MaterialComment,
} from './Classroom.js';
import {
  FeatureFlag, SupportTicket, SupportTicketMessage, AuditFinding, AcademicPeriod, StudentGroup, StudentGroupMember,
  FocusSession, LearnerGoal, PersonalNote,
} from './Operations.js';
import {
  OnboardingState, LearnerProfile, LearnerDiagnostic, LearnerDiagnosticItem, LearnerSkill,
  LearningRoute, LearningRouteStep, FlashcardDeck, Flashcard, PersonalDocument, LearnerProject,
} from './Learner.js';
import { LessonPlan, Rubric } from './Teaching.js';
import {
  CourseRagCorpus, KnowledgeSource, SourceVersion, AiMessageSource, InstitutionDriveFolder, CourseDriveLink, AiUsageEvent,
} from './Knowledge.js';
import { PasswordReset } from './PasswordReset.js';
import { EmailChange } from './EmailChange.js';
import { ConsentRecord, DataDeletionRequest } from './Governance.js';
import { AgentRun, AiResponseCache } from './AgentRun.js';
import { ExchangeRate, IntegrationRun, ReminderDelivery } from './Integration.js';
import { NotificationOutbox, NotificationUnsubscribeToken } from './Notification.js';
import { AttendanceJustification, AttendanceRecord } from './Attendance.js';
import { LearningActivityDaily, LessonActivityDaily } from './Activity.js';
import {
  ClassFeedback, ClassFeedbackAuthor, ForumModerator, ForumPost, ForumReaction, ForumRoom, ForumSanction, ForumTopic, SafetyAlert,
} from './Community.js';
import { Campus, CampusBuilding, Classroom } from './Campus.js';
import { CatalogAiSearch, CatalogListing, CatalogSearchCache, CatalogSearchMiss } from './Catalog.js';
import { Payment, PaymentEvent, RefundRequest } from './Payment.js';
import { CourseDiagnostic, DiagnosticOption, DiagnosticQuestion, DiagnosticResponse, LessonAdaptation } from './Diagnostic.js';
import { LibraryBook, LibraryCourseReading, LibraryReadingDaily, LibraryReadingProgress } from './Library.js';
import {
  CourseGradePolicy, ClassWorkItem, ClassWorkGrade, QuickQuiz, QuickQuizQuestion, QuickQuizOption, QuizPlay, QuizPlayAnswer,
  DailyPractice, DailyPracticeAnswer, CourseStreak, GradeBonusEvent, MemoryGame,
} from './Gamification.js';
import { UserPreference, TopicReview, TopicReviewLog, StudyPlan, StudyPlanItem } from './Personalization.js';

// Define las relaciones entre los modelos.
Institution.hasOne(PlatformCrmAccount, { foreignKey: 'institutionId', as: 'platformCrmAccount' });
PlatformCrmAccount.belongsTo(Institution, { foreignKey: 'institutionId', as: 'institution' });
PlatformCrmAccount.hasMany(PlatformCrmContact, { foreignKey: 'accountId', as: 'contacts' });
CrmApplication.belongsTo(CrmProspect, { foreignKey: 'prospectId', as: 'prospect' });
CrmApplication.belongsTo(CrmCycle, { foreignKey: 'cycleId', as: 'cycle' });
CrmApplication.belongsTo(User, { foreignKey: 'responsibleId', as: 'responsible' });
CrmApplication.hasMany(CrmStageEvent, { foreignKey: 'applicationId', as: 'events' });
CrmApplication.hasMany(CrmFollowup, { foreignKey: 'applicationId', as: 'followups' });
CrmApplication.hasMany(CrmDraft, { foreignKey: 'applicationId', as: 'drafts' });
CrmCycle.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
Institution.hasMany(User, { foreignKey: 'institutionId', as: 'users' });
User.belongsTo(Institution, { foreignKey: 'institutionId', as: 'institution' });
User.hasMany(UserSession, { foreignKey: 'userId', as: 'sessions' });
UserSession.belongsTo(User, { foreignKey: 'userId', as: 'user' });

Institution.hasMany(Course, { foreignKey: 'institutionId', as: 'courses' });
Course.belongsTo(Institution, { foreignKey: 'institutionId', as: 'institution' });
Course.belongsToMany(User, { through: CourseTeacher, foreignKey: 'courseId', otherKey: 'userId', as: 'teachers' });
User.belongsToMany(Course, { through: CourseTeacher, foreignKey: 'userId', otherKey: 'courseId', as: 'taughtCourses' });
Course.hasMany(Enrollment, { foreignKey: 'courseId', as: 'enrollments' });
Enrollment.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
Enrollment.belongsTo(User, { foreignKey: 'studentId', as: 'student' });

Course.hasMany(Module, { foreignKey: 'courseId', as: 'modules' });
Module.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
Module.hasMany(Topic, { foreignKey: 'moduleId', as: 'topics' });
Topic.belongsTo(Module, { foreignKey: 'moduleId', as: 'module' });
Topic.hasMany(Lesson, { foreignKey: 'topicId', as: 'lessons' });
Lesson.belongsTo(Topic, { foreignKey: 'topicId', as: 'topic' });
Topic.belongsToMany(Topic, { through: TopicPrerequisite, foreignKey: 'topicId', otherKey: 'prerequisiteTopicId', as: 'prerequisites' });
TopicPrerequisite.belongsTo(Topic, { foreignKey: 'topicId', as: 'topic' });
Lesson.hasMany(LessonProgress, { foreignKey: 'lessonId', as: 'progress' });
LessonProgress.belongsTo(Lesson, { foreignKey: 'lessonId', as: 'lesson' });

Course.hasMany(Assessment, { foreignKey: 'courseId', as: 'assessments' });
Assessment.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
Assessment.belongsTo(Topic, { foreignKey: 'topicId', as: 'topic' });
Assessment.hasMany(Question, { foreignKey: 'assessmentId', as: 'questions' });
Question.belongsTo(Assessment, { foreignKey: 'assessmentId', as: 'assessment' });
Question.hasMany(QuestionOption, { foreignKey: 'questionId', as: 'options' });
Question.belongsTo(Topic, { foreignKey: 'topicId', as: 'topic' });
Assessment.hasMany(AssessmentAttempt, { foreignKey: 'assessmentId', as: 'attempts' });
AssessmentAttempt.belongsTo(Assessment, { foreignKey: 'assessmentId', as: 'assessment' });
AssessmentAttempt.belongsTo(User, { foreignKey: 'studentId', as: 'student' });
AssessmentAttempt.hasMany(AttemptAnswer, { foreignKey: 'attemptId', as: 'answers' });

TopicMastery.belongsTo(Topic, { foreignKey: 'topicId', as: 'topic' });
LearningRecommendation.belongsTo(Topic, { foreignKey: 'topicId', as: 'topic' });
LearningRecommendation.belongsTo(Topic, { foreignKey: 'nextTopicId', as: 'nextTopic' });
AiThread.hasMany(AiMessage, { foreignKey: 'threadId', as: 'messages' });
AiMessage.belongsTo(AiThread, { foreignKey: 'threadId', as: 'thread' });
AuditLog.belongsTo(User, { foreignKey: 'actorId', as: 'actor' });

ClassSession.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
ClassSession.hasMany(SessionAttendance, { foreignKey: 'sessionId', as: 'attendance' });
SessionAttendance.belongsTo(User, { foreignKey: 'studentId', as: 'student' });
Announcement.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
Announcement.belongsTo(User, { foreignKey: 'authorId', as: 'author' });
Material.belongsTo(Lesson, { foreignKey: 'lessonId', as: 'lesson' });
LessonComment.belongsTo(User, { foreignKey: 'authorId', as: 'author' });
MaterialPermission.belongsTo(User, { foreignKey: 'userId', as: 'user' });
MaterialComment.belongsTo(User, { foreignKey: 'authorId', as: 'author' });
SupportTicket.belongsTo(User, { foreignKey: 'requesterId', as: 'requester' });
SupportTicket.belongsTo(User, { foreignKey: 'assigneeId', as: 'assignee' });
SupportTicket.belongsTo(Institution, { foreignKey: 'institutionId', as: 'institution' });
SupportTicketMessage.belongsTo(User, { foreignKey: 'authorId', as: 'author' });
AuditFinding.belongsTo(User, { foreignKey: 'auditorId', as: 'auditor' });
StudentGroup.belongsTo(AcademicPeriod, { foreignKey: 'periodId', as: 'period' });
StudentGroupMember.belongsTo(User, { foreignKey: 'userId', as: 'user' });
for (const modelo of [FocusSession, LearnerGoal, PersonalNote]) modelo.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
PersonalNote.belongsTo(ClassSession, { foreignKey: 'sessionId', as: 'session' });
// Fase 5a: diagnóstico con sus preguntas, rutas con sus pasos y mazos con sus tarjetas.
LearnerDiagnostic.hasMany(LearnerDiagnosticItem, { foreignKey: 'diagnosticId', as: 'items' });
LearningRoute.hasMany(LearningRouteStep, { foreignKey: 'routeId', as: 'steps' });
LearningRouteStep.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
FlashcardDeck.hasMany(Flashcard, { foreignKey: 'deckId', as: 'cards' });
// Fase 5b: planes de clase y rúbricas.
LessonPlan.belongsTo(Topic, { foreignKey: 'topicId', as: 'topic' });
Rubric.belongsTo(Assignment, { foreignKey: 'assignmentId', as: 'assignment' });
Assignment.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
Assignment.hasMany(AssignmentSubmission, { foreignKey: 'assignmentId', as: 'submissions' });
AssignmentSubmission.belongsTo(Assignment, { foreignKey: 'assignmentId', as: 'assignment' });
AssignmentSubmission.belongsTo(User, { foreignKey: 'studentId', as: 'student' });

// Fuentes del tutor, versiones, Drive y consumo.
Course.hasOne(CourseRagCorpus, { foreignKey: 'courseId', as: 'ragCorpus' });
KnowledgeSource.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
KnowledgeSource.belongsTo(Lesson, { foreignKey: 'lessonId', as: 'lesson' });
KnowledgeSource.belongsTo(Material, { foreignKey: 'materialId', as: 'material' });
KnowledgeSource.belongsTo(CourseDriveLink, { foreignKey: 'driveLinkId', as: 'driveLink' });
KnowledgeSource.hasMany(SourceVersion, { foreignKey: 'sourceId', as: 'versions' });
KnowledgeSource.belongsTo(SourceVersion, { foreignKey: 'activeVersionId', as: 'activeVersion', constraints: false });
SourceVersion.belongsTo(KnowledgeSource, { foreignKey: 'sourceId', as: 'source' });
AiMessageSource.belongsTo(SourceVersion, { foreignKey: 'sourceVersionId', as: 'version' });
AiMessageSource.belongsTo(KnowledgeSource, { foreignKey: 'sourceId', as: 'source' });
AiMessage.hasMany(AiMessageSource, { foreignKey: 'messageId', as: 'sourceLinks' });
CourseDriveLink.belongsTo(InstitutionDriveFolder, { foreignKey: 'driveFolderId', as: 'folder' });
CourseDriveLink.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
Material.hasOne(KnowledgeSource, { foreignKey: 'materialId', as: 'knowledgeSource' });

// Quizzes rápidos, racha y bono de nota.
Course.hasOne(CourseGradePolicy, { foreignKey: 'courseId', as: 'gradePolicy' });
ClassWorkItem.hasMany(ClassWorkGrade, { foreignKey: 'itemId', as: 'grades' });
DataDeletionRequest.belongsTo(User, { foreignKey: 'userId', as: 'user' });
User.belongsTo(Role, { foreignKey: 'role', targetKey: 'code', as: 'roleInfo', constraints: false });
QuickQuiz.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
QuickQuiz.hasMany(QuickQuizQuestion, { foreignKey: 'quizId', as: 'questions' });
QuickQuizQuestion.belongsTo(QuickQuiz, { foreignKey: 'quizId', as: 'quiz' });
QuickQuizQuestion.hasMany(QuickQuizOption, { foreignKey: 'questionId', as: 'options' });
QuickQuiz.hasMany(QuizPlay, { foreignKey: 'quizId', as: 'plays' });
QuizPlay.belongsTo(QuickQuiz, { foreignKey: 'quizId', as: 'quiz' });
QuizPlay.belongsTo(User, { foreignKey: 'studentId', as: 'student' });
QuizPlay.hasMany(QuizPlayAnswer, { foreignKey: 'playId', as: 'answers' });
DailyPractice.hasMany(DailyPracticeAnswer, { foreignKey: 'practiceId', as: 'answers' });
MemoryGame.belongsTo(Module, { foreignKey: 'moduleId', as: 'module' });

// Personalización: preferencias, repaso espaciado y planes de estudio.
User.hasOne(UserPreference, { foreignKey: 'userId', as: 'preferences' });
TopicReview.belongsTo(Topic, { foreignKey: 'topicId', as: 'topic' });
TopicReview.hasMany(TopicReviewLog, { foreignKey: 'reviewId', as: 'logs' });
TopicReviewLog.belongsTo(TopicReview, { foreignKey: 'reviewId', as: 'review' });
StudyPlan.hasMany(StudyPlanItem, { foreignKey: 'studyPlanId', as: 'items' });
StudyPlanItem.belongsTo(StudyPlan, { foreignKey: 'studyPlanId', as: 'plan' });
StudyPlanItem.belongsTo(Topic, { foreignKey: 'topicId', as: 'topic' });

// Asistencia (Parte I).
AttendanceRecord.hasMany(AttendanceJustification, { foreignKey: 'recordId', as: 'justifications' });
AttendanceJustification.belongsTo(AttendanceRecord, { foreignKey: 'recordId', as: 'record' });
AttendanceRecord.belongsTo(User, { foreignKey: 'studentId', as: 'student' });
AttendanceRecord.belongsTo(ClassSession, { foreignKey: 'sessionId', as: 'session' });
AttendanceJustification.belongsTo(User, { foreignKey: 'reviewedBy', as: 'reviewer' });
AttendanceJustification.belongsTo(User, { foreignKey: 'studentId', as: 'student' });

// Retroalimentación y foros (Parte C).
ForumTopic.belongsTo(ForumRoom, { foreignKey: 'roomId', as: 'room' });
ForumTopic.belongsTo(User, { foreignKey: 'authorId', as: 'author' });
ForumTopic.hasMany(ForumPost, { foreignKey: 'topicId', as: 'posts' });
ForumPost.belongsTo(ForumTopic, { foreignKey: 'topicId', as: 'topic' });
ForumPost.belongsTo(User, { foreignKey: 'authorId', as: 'author' });
ForumPost.hasMany(ForumReaction, { foreignKey: 'postId', as: 'reactions' });
ForumModerator.belongsTo(User, { foreignKey: 'userId', as: 'user' });
// Parte E: sedes, edificios, aulas y la clase presencial.
Campus.hasMany(CampusBuilding, { foreignKey: 'campusId', as: 'buildings' });
CatalogListing.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
CatalogListing.belongsTo(Institution, { foreignKey: 'institutionId', as: 'institution' });
CatalogListing.belongsTo(Campus, { foreignKey: 'campusId', as: 'campus' });
Course.hasOne(CatalogListing, { foreignKey: 'courseId', as: 'listing' });
Payment.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
Payment.belongsTo(Institution, { foreignKey: 'institutionId', as: 'institution' });
Payment.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Payment.hasMany(RefundRequest, { foreignKey: 'paymentId', as: 'refundRequests' });
RefundRequest.belongsTo(Payment, { foreignKey: 'paymentId', as: 'payment' });
DiagnosticQuestion.hasMany(DiagnosticOption, { foreignKey: 'questionId', as: 'options' });
DiagnosticResponse.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Campus.hasMany(Classroom, { foreignKey: 'campusId', as: 'classrooms' });
CampusBuilding.belongsTo(Campus, { foreignKey: 'campusId', as: 'campus' });
Classroom.belongsTo(Campus, { foreignKey: 'campusId', as: 'campus' });
Classroom.belongsTo(CampusBuilding, { foreignKey: 'buildingId', as: 'building' });
ClassSession.belongsTo(Classroom, { foreignKey: 'classroomId', as: 'classroom' });
// Parte H: salidas de pestaña de cada intento y excepciones por estudiante.
AssessmentAttempt.hasMany(AttemptExit, { foreignKey: 'attemptId', as: 'exits' });
AttemptExit.belongsTo(AssessmentAttempt, { foreignKey: 'attemptId', as: 'attempt' });
AssessmentExitExemption.belongsTo(User, { foreignKey: 'studentId', as: 'student' });
// Parte G: biblioteca virtual y lecturas de cada curso.
LibraryBook.hasMany(LibraryCourseReading, { foreignKey: 'bookId', as: 'readings' });
LibraryCourseReading.belongsTo(LibraryBook, { foreignKey: 'bookId', as: 'book' });
LibraryCourseReading.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
LibraryBook.belongsTo(User, { foreignKey: 'submittedBy', as: 'submitter' });

export {
  PlatformCrmAccount, PlatformCrmContact,
  CrmCycle, CrmProspect, CrmApplication, CrmStageEvent, CrmFollowup, CrmDraft, CrmConsent, CrmPrivacyCase,
  UserPreference, TopicReview, TopicReviewLog, StudyPlan, StudyPlanItem,
  CourseRagCorpus, KnowledgeSource, SourceVersion, AiMessageSource, InstitutionDriveFolder, CourseDriveLink, AiUsageEvent,
  ClassSession, SessionAttendance, ClassGuest, ClassChatMessage, Announcement, Material, LessonComment, Assignment, AssignmentSubmission,
  MaterialPermission, MaterialComment,
  FeatureFlag, SupportTicket, SupportTicketMessage, AuditFinding, AcademicPeriod, StudentGroup, StudentGroupMember, FocusSession, LearnerGoal, PersonalNote,
  OnboardingState, LearnerProfile, LearnerDiagnostic, LearnerDiagnosticItem, LearnerSkill,
  LearningRoute, LearningRouteStep, FlashcardDeck, Flashcard, PersonalDocument, LearnerProject, LessonPlan, Rubric,
  sequelize, Institution, User, UserSession, Course, CourseTeacher, Enrollment,
  Module, Topic, TopicPrerequisite, Lesson, LessonProgress,
  Assessment, Question, QuestionOption, AssessmentAttempt, AttemptAnswer,
  TopicMastery, LearningRecommendation, AiThread, AiMessage, AuditLog,
  CourseGradePolicy, ClassWorkItem, ClassWorkGrade, QuickQuiz, QuickQuizQuestion, QuickQuizOption, QuizPlay, QuizPlayAnswer,
  DailyPractice, DailyPracticeAnswer, CourseStreak, GradeBonusEvent, MemoryGame, PasswordReset, EmailChange,
  ConsentRecord, DataDeletionRequest, AgentRun, AiResponseCache, ExchangeRate, IntegrationRun, ReminderDelivery, Role,
  NotificationOutbox, NotificationUnsubscribeToken, AttendanceRecord, AttendanceJustification,
  LearningActivityDaily, LessonActivityDaily,
  ClassFeedback, ClassFeedbackAuthor, ForumModerator, ForumPost, ForumReaction, ForumRoom, ForumSanction, ForumTopic, SafetyAlert,
  Campus, CampusBuilding, Classroom, AttemptExit, AssessmentExitExemption,
  LibraryBook, LibraryCourseReading, LibraryReadingDaily, LibraryReadingProgress, EmailVerification, GuardianConsent, CatalogListing, Payment, PaymentEvent, RefundRequest, CatalogAiSearch, CatalogSearchCache, CatalogSearchMiss,
  CourseDiagnostic, DiagnosticQuestion, DiagnosticOption, DiagnosticResponse, LessonAdaptation,
};
