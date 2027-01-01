import type {
  Challenge,
  CheckIn,
  CheckInEntry,
  Entry,
  ExperimentEntry,
  Friend,
  Goal,
  GradeCriterion,
  GradeEntry,
  IdealDayNote,
  IdealWeekBlock,
  IdeaEntry,
  IdentityItem,
  JournalEntry,
  PeriodSnapshot,
  PlannedGoal,
  PointTransaction,
  Reward,
  RewardPurchase,
  Routine,
  ScheduleBlock,
  Squad,
  TempPeriodGoal,
  TrashItem,
  Vacation,
  WheelItem,
  YearPlan,
} from "@/types/models";
import { CollectionRepo } from "./collection";

/**
 * One repo per subcollection under users/{uid}. Collection names here are the
 * migration write targets (see lib/migration/fromBlob.ts SPECS).
 */
export const goalsRepo = new CollectionRepo<Goal>("goals");
export const entriesRepo = new CollectionRepo<Entry>("entries");
export const challengesRepo = new CollectionRepo<Challenge>("challenges");
export const checkInsRepo = new CollectionRepo<CheckIn>("checkIns");
export const checkInEntriesRepo = new CollectionRepo<CheckInEntry>("checkInEntries");
export const journalRepo = new CollectionRepo<JournalEntry>("journal");
export const ideasRepo = new CollectionRepo<IdeaEntry>("ideas");
export const experimentsRepo = new CollectionRepo<ExperimentEntry>("experiments");
export const schedulesRepo = new CollectionRepo<ScheduleBlock>("schedules");
export const yearPlansRepo = new CollectionRepo<YearPlan>("yearPlans");
export const plannedGoalsRepo = new CollectionRepo<PlannedGoal>("plannedGoals");
export const idealWeekRepo = new CollectionRepo<IdealWeekBlock>("idealWeek");
export const idealDayNotesRepo = new CollectionRepo<IdealDayNote>("idealDayNotes");
export const routinesRepo = new CollectionRepo<Routine>("routines");
export const wheelItemsRepo = new CollectionRepo<WheelItem>("wheelItems");
export const identityRepo = new CollectionRepo<IdentityItem>("identity");
export const snapshotsRepo = new CollectionRepo<PeriodSnapshot>("snapshots");
export const friendsRepo = new CollectionRepo<Friend>("friends");
export const squadsRepo = new CollectionRepo<Squad>("squads");
export const trashRepo = new CollectionRepo<TrashItem>("trash");
export const rewardsRepo = new CollectionRepo<Reward>("rewards");
export const rewardPurchasesRepo = new CollectionRepo<RewardPurchase>("rewardPurchases");
export const pointTransactionsRepo = new CollectionRepo<PointTransaction>("pointTransactions");
export const vacationsRepo = new CollectionRepo<Vacation>("vacations");
export const tempPeriodGoalsRepo = new CollectionRepo<TempPeriodGoal>("tempPeriodGoals");
export const gradeCriteriaRepo = new CollectionRepo<GradeCriterion>("gradeCriteria");
export const gradeEntriesRepo = new CollectionRepo<GradeEntry>("gradeEntries");
