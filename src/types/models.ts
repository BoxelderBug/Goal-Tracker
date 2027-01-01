/**
 * Entity models for the Goal Tracker rewrite.
 *
 * Shapes are ported from the legacy normalizers in legacy/app.js
 * (loadTrackers ~15181, loadEntries ~15269, normalizeGoalsPlusConfig ~16167,
 * normalizeGoalsPlusEntryData ~16275, goal-form submit ~2032). Term and
 * input-output config (termDeadline, ioConfig, …) is included even though the
 * legacy loader dropped it on reload — that was a data-loss bug, not intent.
 *
 * All dates are YYYY-MM-DD strings ("date keys"); timestamps are ISO strings.
 */

export type DateKey = string; // YYYY-MM-DD
export type IsoTimestamp = string;

// ---------------------------------------------------------------------------
// Goals
// ---------------------------------------------------------------------------

export type GoalType =
  | "quantity"
  | "yesno"
  | "bucket"
  | "floating"
  | "term"
  | "week-term"
  | "month-term"
  | "input-output";

export type GoalsPlusMode =
  | "standard"
  | "goalsplus-running"
  | "goalsplus-golf"
  | "goalsplus-weight"
  | "goalsplus-reading";

export type RunningWorkout =
  | "easy"
  | "tempo"
  | "long"
  | "norwegian4x4"
  | "intervals"
  | "hill-repeats"
  | "fartlek"
  | "recovery"
  | "progression"
  | "threshold"
  | "custom";

export type GolfType = "golf" | "disc-golf";
export type WeightUnit = "lbs" | "kg";

/** What a running goal's tracked amount measures. */
export type RunningPrimaryMetric = "distance" | "runs" | "type-runs";

export interface GoalsPlusStandardConfig {
  mode: "standard";
}

export interface GoalsPlusRunningConfig {
  mode: "goalsplus-running";
  runningWorkout: RunningWorkout;
  /** what the tracked amount measures; absent on early goals = "distance" */
  primaryMetric?: RunningPrimaryMetric;
  /** run type counted when primaryMetric is "type-runs" */
  primaryRunType?: RunningWorkout;
  /** race goal: cover this distance (mi)… (0/absent = no race goal) */
  raceDistance?: number;
  /** …in this many minutes */
  raceTargetMinutes?: number;
  /** mph, Norwegian 4x4 only */
  workSpeed: number;
  /** mph, Norwegian 4x4 only */
  recoverySpeed: number;
}

export interface GoalsPlusGolfConfig {
  mode: "goalsplus-golf";
  golfType: GolfType;
}

export interface GoalsPlusWeightConfig {
  mode: "goalsplus-weight";
  startingWeight: number;
  targetWeight: number;
  weightUnit: WeightUnit;
}

export interface GoalsPlusReadingConfig {
  mode: "goalsplus-reading";
}

export type GoalsPlusConfig =
  | GoalsPlusStandardConfig
  | GoalsPlusRunningConfig
  | GoalsPlusGolfConfig
  | GoalsPlusWeightConfig
  | GoalsPlusReadingConfig;

export interface ProgressMetric {
  id: string;
  name: string;
  unit: string;
  weeklyTarget: number;
  monthlyTarget: number;
  yearlyTarget: number;
}

export interface Headwind {
  id: string;
  name: string;
  description: string;
  preventions: string[];
  recoveries: string[];
}

export interface TailwindFactor {
  id: string;
  name: string;
  description: string;
  howHelpsList: string[];
  howBuildList: string[];
}

export interface IoInput {
  id: string;
  name: string;
  unit: string;
  target: number;
}

export interface IoConfig {
  outputName: string;
  outputUnit: string;
  outputTarget: number;
  inputs: IoInput[];
}

export type AccountabilityStatus = "none" | "pending" | "approved" | "rejected";

export interface Goal {
  id: string;
  name: string;
  goalType: GoalType;
  archived: boolean;
  priority: number;
  tags: string[];
  unit: string;
  progressMetrics: ProgressMetric[];
  weeklyGoal: number;
  monthlyGoal: number;
  yearlyGoal: number;
  goalsPlus: GoalsPlusConfig;
  customWeeklyEnabled: boolean;
  /** 52 slots, W1–W52 */
  customWeeklyTargets: number[];
  customMonthlyEnabled: boolean;
  /** 12 slots, Jan–Dec */
  customMonthlyTargets: number[];
  goalPointsWeekly: number;
  goalPointsMonthly: number;
  goalPointsYearly: number;
  /** term / week-term / month-term goals */
  termDeadline: DateKey | "";
  termTarget: number;
  termCarryover: boolean;
  termToYear: boolean;
  /** input-output goals */
  ioConfig: IoConfig | null;
  accountabilityPartnerEmail: string;
  accountabilityPartnerName: string;
  accountabilityPartnerId: string;
  accountabilityShareId: string;
  accountabilityStatus: AccountabilityStatus;
  headwinds: Headwind[];
  tailwinds: TailwindFactor[];
  createdAt: IsoTimestamp;
}

// ---------------------------------------------------------------------------
// Challenges
// ---------------------------------------------------------------------------

/**
 * A time-boxed push on one goal, sitting alongside that goal's own weekly /
 * monthly / yearly targets: reach `target` (in the goal's unit) between
 * startDate and dueDate. `kind` is the extension point — "amount" is the only
 * type today, so every stored challenge carries it.
 */
export interface Challenge {
  id: string;
  /** the goal whose entries count toward this challenge */
  goalId: string;
  name: string;
  description: string;
  kind: "amount";
  /** amount to reach over the window, in the goal's unit */
  target: number;
  startDate: DateKey;
  dueDate: DateKey;
  createdAt: IsoTimestamp;
}

// ---------------------------------------------------------------------------
// Entries
// ---------------------------------------------------------------------------

export interface RunningSplit {
  distance: number;
  durationMinutes: number;
  paceMinutesPerMile: number;
}

export interface GoalsPlusRunningEntry {
  mode: "goalsplus-running";
  runningWorkout: RunningWorkout;
  distance: number;
  durationMinutes: number;
  paceMinutesPerMile: number;
  estimatedVo2: number;
  /** average incline %, 0 = flat or not recorded (absent on early entries) */
  avgInclinePct?: number;
  splits: RunningSplit[];
  workSpeed: number;
  recoverySpeed: number;
  customExerciseName: string;
  customReps: number;
  customWeight: number;
}

export interface GoalsPlusGolfEntry {
  mode: "goalsplus-golf";
  golfType: GolfType;
  score: number;
}

/** One completed book. Amount is always 1 (the goal counts books). */
export interface GoalsPlusReadingEntry {
  mode: "goalsplus-reading";
  bookTitle: string;
  author: string;
  /** 0 = unknown */
  pages: number;
  /** 1–5 stars, 0 = unrated */
  rating: number;
  /** "year": finished sometime this year — entry sits on Jan 1, shown year-only */
  dateResolution: "day" | "year";
}

export type GoalsPlusEntryData = GoalsPlusRunningEntry | GoalsPlusGolfEntry | GoalsPlusReadingEntry;

export interface Entry {
  id: string;
  trackerId: string;
  date: DateKey;
  amount: number;
  notApplicable: boolean;
  goalsPlus: GoalsPlusEntryData | null;
  /** progressMetric id -> value */
  metricValues: Record<string, number>;
  /** free-form labels for cross-goal stats; absent on pre-tagging entries */
  tags?: string[];
  notes: string;
  createdAt: IsoTimestamp;
  /** uid of the writer; differs from the owner for accountability-partner writes */
  createdBy?: string;
  /** present only on accountability-partner writes */
  shareId?: string;
}

// ---------------------------------------------------------------------------
// Self-grading
// ---------------------------------------------------------------------------

/** A user-defined criterion to grade themself on (e.g. "Discipline"). */
export interface GradeCriterion {
  id: string;
  name: string;
  createdAt: IsoTimestamp;
}

/** One letter grade for one criterion on one day (doc id = `${date}_${criterionId}`). */
export interface GradeEntry {
  id: string;
  date: DateKey;
  criterionId: string;
  grade: string; // GradeLetter, validated by lib/domain/grades
  score: number; // GPA-style numeric mirror for stats
  /** optional comment alongside the grade (absent on early entries) */
  notes?: string;
  createdAt: IsoTimestamp;
}

// ---------------------------------------------------------------------------
// Check-ins
// ---------------------------------------------------------------------------

export type CheckInCadence = "weekly" | "monthly" | "yearly";

export interface CheckIn {
  id: string;
  name: string;
  cadence: CheckInCadence;
}

export interface CheckInEntry {
  id: string;
  checkInId: string;
  date: DateKey;
  completed: boolean;
  notes: string;
  createdAt: IsoTimestamp;
}

// ---------------------------------------------------------------------------
// Settings / profile
// ---------------------------------------------------------------------------

export type WeekStart = "monday" | "sunday";
export type ProjectionAverageSource = "period" | "year";
export type PerformanceMode = "standard" | "light";
export type MilestoneStep = 10 | 20 | 25;

export interface Settings {
  weekStart: WeekStart;
  compareToLastDefault: boolean;
  projectionAverageSource: ProjectionAverageSource;
  rewardPointsEnabled: boolean;
  pointStoreRewardsEnabled: boolean;
  bucketListEnabled: boolean;
  quartersEnabled: boolean;
  /** crop the hours you're asleep from the calendar grids */
  hideSleepHours: boolean;
  smartRemindersEnabled: boolean;
  missedEntryDays: number;
  milestoneNotificationsEnabled: boolean;
  milestoneStep: MilestoneStep;
  mobileQuickActionsEnabled: boolean;
  onboardingEnabled: boolean;
  /** set once the first-run welcome tour has been finished or dismissed */
  onboardingCompleted: boolean;
  performanceMode: PerformanceMode;
  /** capture surfaces — each can be switched off to hide it everywhere */
  questionsEnabled: boolean;
  questionsWeeklyGoal: number;
  questionsMonthlyGoal: number;
  questionsYearlyGoal: number;
  ideasEnabled: boolean;
  ideasWeeklyGoal: number;
  ideasMonthlyGoal: number;
  ideasYearlyGoal: number;
  experimentsEnabled: boolean;
  experimentsWeeklyGoal: number;
  experimentsMonthlyGoal: number;
  experimentsYearlyGoal: number;
  theme: string;
}

export interface UserProfile {
  firstName: string;
  lastName: string;
  email: string;
  username: string;
  usernameKey: string;
  createdAt: IsoTimestamp;
}

export interface MigrationState {
  blobVersion: number;
  blobMigratedAt: IsoTimestamp;
  sourceUpdatedAt: IsoTimestamp | null;
}

/** The users/{uid} document. */
export interface UserDoc {
  profile: UserProfile;
  settings: Settings;
  migration?: MigrationState;
  createdAt: IsoTimestamp;
}

// ---------------------------------------------------------------------------
// Journal / ideas / schedules
// ---------------------------------------------------------------------------

export interface JournalEntry {
  id: string;
  date: DateKey;
  trackerId: string;
  goalName: string;
  title: string;
  content: string;
  createdAt: IsoTimestamp;
}

export type IdeaType = "idea" | "question";

export interface IdeaEntry {
  id: string;
  date: DateKey;
  type: IdeaType;
  /** question / title line (absent on entries created before Q/I split) */
  title?: string;
  /** answer / details body; may contain "- " bullet lines */
  content: string;
  createdAt: IsoTimestamp;
}

export type ExperimentStatus = "running" | "concluded";

/**
 * A thing you're deliberately trying, recorded like a question or an idea:
 * what you're doing (`content`) and, once it's over, what happened (`result`).
 * Counted against the experiment capture targets in the period views.
 */
export interface ExperimentEntry {
  id: string;
  /** the day the experiment was started */
  date: DateKey;
  title: string;
  /** what you're doing */
  content: string;
  status: ExperimentStatus;
  /** what came of it; filled in when concluded */
  result: string;
  createdAt: IsoTimestamp;
}

export interface ScheduleBlock {
  id: string;
  trackerId: string;
  date: DateKey;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  notes: string;
  /** absent on blocks made before the schedule had categories */
  categories?: BlockCategory[];
  /** nice to have: skipping it doesn't count against follow-through */
  optional?: boolean;
  createdAt: IsoTimestamp;
}

// ---------------------------------------------------------------------------
// Planning
// ---------------------------------------------------------------------------

export interface PlanItem {
  id: string;
  text: string;
  done: boolean;
}

/** What one year, quarter or month is for. */
export interface PeriodPlan {
  focus: string;
  notes: string;
  items: PlanItem[];
}

/**
 * PeriodPlan as stored. Fields are merge-written one at a time, so any may be
 * absent; items are keyed by id so quick or cross-device edits never overwrite
 * each other.
 */
export interface StoredPeriodPlan {
  focus?: string;
  notes?: string;
  items?: Record<string, Partial<Omit<PlanItem, "id">>>;
}

/** "year", "q1"–"q4" or "m01"–"m12" */
export type PlanPeriodKey = string;

/** One planned year (doc id = the year, e.g. "2027"). */
export interface YearPlan {
  id: string;
  periods?: Record<PlanPeriodKey, StoredPeriodPlan>;
}

/**
 * A goal drafted for a coming year. It becomes a real Goal, with the same id,
 * once the user starts tracking it.
 */
export interface PlannedGoal {
  id: string;
  year: number;
  name: string;
  unit: string;
  yearlyGoal: number;
  monthlyGoal: number;
  weeklyGoal: number;
  /** why it matters, or how to go about it */
  notes: string;
  createdAt: IsoTimestamp;
}

export type BlockCategory =
  | "work"
  | "health"
  | "family"
  | "house"
  | "fun"
  | "learning"
  | "personal"
  | "rest"
  | "other";

/** One block of the standing ideal week; not tied to any date. */
export interface IdealWeekBlock {
  id: string;
  /** 0 = Sunday … 6 = Saturday, as Date.getDay() */
  day: number;
  startTime: string; // HH:MM
  /** HH:MM; "00:00" means midnight at the end of the day */
  endTime: string;
  title: string;
  /** first of `categories`; the only one on blocks made before there could be several */
  category: BlockCategory;
  /** read through blockCategories(), which covers older blocks */
  categories?: BlockCategory[];
  /** nice to have rather than part of the plan */
  optional?: boolean;
  /** linked goal, "" = none */
  trackerId: string;
  createdAt: IsoTimestamp;
}

/** A standing note on one weekday of the ideal week (doc id = day number, 0 = Sunday). */
export interface IdealDayNote {
  id: string;
  text: string;
}

export interface RoutineStep {
  id: string;
  text: string;
  /** 0 = no set length */
  minutes: number;
}

export type RoutineId = "morning" | "evening";

/** The standing morning or evening routine. */
export interface Routine {
  id: RoutineId;
  startTime: string; // HH:MM
  steps: RoutineStep[];
}

/** Something the user wants in one wheel-of-life category in a given year. */
export interface WheelItem {
  id: string;
  year: number;
  /** a WHEEL_CATEGORIES id */
  categoryId: string;
  title: string;
  description: string;
  createdAt: IsoTimestamp;
}

/** Part of who the user is, or is becoming, that they want to focus on. */
export interface IdentityItem {
  id: string;
  name: string;
  description: string;
  /** what sits under this "I am"; absent on items made before there were any */
  points?: { id: string; text: string }[];
  createdAt: IsoTimestamp;
}

// ---------------------------------------------------------------------------
// Period snapshots (close-outs)
// ---------------------------------------------------------------------------

export type PeriodKind = "week" | "month" | "quarter" | "year";

export interface SnapshotFilters {
  type: string;
  status: string;
  tag: string;
}

export interface SnapshotSummary {
  completion: number;
  onPaceLabel: string;
  totalProgress: number;
  totalTarget: number;
  goalsCount: number;
  checkInsCount: number;
  completedGoalsCount: number;
  goalPointsEarned: number;
}

export interface SnapshotGoal {
  trackerId: string;
  name: string;
  unit: string;
  progress: number;
  target: number;
  hit: boolean;
  pointsEarned: number;
}

export interface SnapshotCheckIn {
  checkInId: string;
  name: string;
  completed: boolean;
}

export interface PeriodSnapshot {
  id: string;
  period: PeriodKind;
  rangeStart: DateKey;
  rangeEnd: DateKey;
  closedAt: IsoTimestamp;
  filters: SnapshotFilters;
  summary: SnapshotSummary;
  goals: SnapshotGoal[];
  checkIns: SnapshotCheckIn[];
}

// ---------------------------------------------------------------------------
// Social
// ---------------------------------------------------------------------------

export interface Friend {
  id: string;
  name: string;
  email: string;
  createdAt: IsoTimestamp;
}

export interface Squad {
  id: string;
  name: string;
  notes: string;
  weeklyGoal: number;
  memberEmails: string[];
  goalIds: string[];
  createdAt: IsoTimestamp;
}

export type GoalShareStatus = "pending" | "approved" | "rejected" | "removed";

/** Top-level goalTrackerGoalShares/{id} document. */
export interface GoalShare {
  id: string;
  ownerUid: string;
  ownerGoalId: string;
  ownerUsername: string;
  ownerEmail: string;
  partnerUid: string;
  partnerEmail: string;
  partnerName: string;
  goalName: string;
  goalUnit: string;
  status: GoalShareStatus;
  /** denormalized by the owner's client for the partner UI */
  goalSummary?: {
    period: PeriodKind;
    rangeStart: DateKey;
    rangeEnd: DateKey;
    progress: number;
    target: number;
    updatedAt: IsoTimestamp;
  };
  createdAt: IsoTimestamp;
  approvedAt: IsoTimestamp | null;
  updatedAt: IsoTimestamp;
}

// ---------------------------------------------------------------------------
// Gamification
// ---------------------------------------------------------------------------

export interface Reward {
  id: string;
  name: string;
  cost: number;
  notes: string;
  createdAt: IsoTimestamp;
}

export type RewardPurchaseStatus = "active" | "closed" | "refunded";

export interface RewardPurchase {
  id: string;
  rewardId: string;
  rewardName: string;
  cost: number;
  notes: string;
  status: RewardPurchaseStatus;
  purchasedAt: IsoTimestamp;
  closedAt: IsoTimestamp | null;
  refundedAt: IsoTimestamp | null;
}

export type PointTransactionType =
  | "earn-closeout"
  | "spend-reward"
  | "refund-reward"
  | "adjustment";

export interface PointTransaction {
  id: string;
  type: PointTransactionType;
  amount: number;
  createdAt: IsoTimestamp;
  note: string;
  /** dedupe key for close-out earnings */
  refKey: string;
  rewardId: string;
}

// ---------------------------------------------------------------------------
// Trash
// ---------------------------------------------------------------------------

export type TrashItemType = "goal" | "checkin" | "entry" | "friend" | "squad";

export interface TrashItem {
  id: string;
  itemType: TrashItemType;
  payload: Record<string, unknown>;
  label: string;
  deletedAt: IsoTimestamp;
}

// ---------------------------------------------------------------------------
// Period adjustments
// ---------------------------------------------------------------------------

export interface Vacation {
  id: string;
  name: string;
  startDate: DateKey;
  endDate: DateKey;
  pausedGoalIds: string[];
  adjustTargets: boolean;
}

export interface TempPeriodGoal {
  id: string;
  name: string;
  unit: string;
  target: number;
  periodKey: string;
  periodName: string;
  periodStart: DateKey;
  periodEnd: DateKey;
}

/** meta/periodGoalOverrides + meta/stretchGoals docs: keyed scalar maps. */
export interface KeyedValueMapDoc {
  values: Record<string, number>;
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export type NotificationType =
  | "friend-added"
  | "goal-share-invite"
  | "goal-share-approved"
  | "goal-share-rejected"
  | "goal-share-entry-update"
  | "goal-hit"
  | "goal-milestone"
  | "period-close-ready"
  | "smart-reminder";

/** Top-level goalTrackerNotifications/{id} document. */
export interface AppNotification {
  id: string;
  type: NotificationType;
  recipientId: string;
  actorId: string;
  actorUsername: string;
  actorEmail: string;
  shareId: string;
  goalName: string;
  goalUnit: string;
  period: string;
  rangeStart: DateKey | "";
  rangeEnd: DateKey | "";
  progress: number;
  target: number;
  hitKey: string;
  entryAmount: number;
  entryDate: DateKey | "";
  friendLabel: string;
  milestonePercent: number;
  reminderDays: number;
  read: boolean;
  actioned: boolean;
  createdAt: IsoTimestamp;
}
