import { FacultyMember, Student, UserRole } from '../types';
import { getFacultyScopedStudents } from './demoAccess';

export type RollCallStatus = 'present' | 'absent' | 'late';

export interface RollCallMark {
  studentId: string;
  status: RollCallStatus;
}

export interface FinalizedRollCall {
  id: string;
  facultyId: string;
  section: string;
  date: string;
  finalizedAt: string;
  records: RollCallMark[];
}

export interface AttendanceSummary {
  classesHeld: number;
  classesAttended: number;
  percent: number;
  tier: 'red' | 'amber' | 'healthy';
}

export type FinalizeRollCallResult =
  | { success: true; session: FinalizedRollCall; message: string }
  | { success: false; message: string };

export function finalizeRollCall(input: {
  authenticated: boolean;
  role: UserRole;
  faculty: FacultyMember;
  students: Student[];
  section: string;
  date: string;
  isWorkingDay: boolean;
  records: RollCallMark[];
  existingSessions: FinalizedRollCall[];
  finalizedAt?: string;
}): FinalizeRollCallResult {
  const {
    authenticated,
    role,
    faculty,
    students,
    section,
    date,
    isWorkingDay,
    records,
    existingSessions,
    finalizedAt = new Date().toISOString(),
  } = input;

  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  if (!authenticated || role !== 'faculty') {
    return { success: false, message: 'Only an authenticated faculty member can finalize roll-call.' };
  }
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date ||
    !isWorkingDay
  ) {
    return { success: false, message: 'Roll-call can only be finalized on a configured working day.' };
  }
  if (!section) {
    return { success: false, message: 'Choose a section before finalizing roll-call.' };
  }

  const key = `${faculty.id}:${section}:${date}`;
  if (existingSessions.some((session) => `${session.facultyId}:${session.section}:${session.date}` === key)) {
    return { success: false, message: 'Roll-call for this section and date is already finalized.' };
  }

  const roster = getFacultyScopedStudents('faculty', faculty, students)
    .filter((student) => student.section === section);
  if (roster.length === 0) {
    return { success: false, message: 'No assigned mentees are available for this section.' };
  }

  const rosterIds = new Set(roster.map((student) => student.id));
  const recordIds = new Set(records.map((record) => record.studentId));
  const hasInvalidStatus = records.some(
    (record) => !['present', 'absent', 'late'].includes(record.status),
  );
  if (
    hasInvalidStatus ||
    recordIds.size !== records.length ||
    records.length !== roster.length ||
    records.some((record) => !rosterIds.has(record.studentId))
  ) {
    return { success: false, message: 'Roll-call must include each assigned student exactly once.' };
  }

  const session: FinalizedRollCall = {
    id: key,
    facultyId: faculty.id,
    section,
    date,
    finalizedAt,
    records: records.map((record) => ({ ...record })),
  };
  return { success: true, session, message: `Finalized roll-call for ${roster.length} students.` };
}

export function calculateAttendanceSummary(
  student: Student,
  sessions: FinalizedRollCall[],
): AttendanceSummary {
  const legacyHeld = Math.max(0, student.totalClassesHeld ?? 0);
  const legacyAttended = Math.min(legacyHeld, Math.max(0, student.totalClassesAttended ?? 0));
  const studentSessions = sessions.filter((session) =>
    session.records.some((record) => record.studentId === student.id),
  );
  const classesHeld = legacyHeld + studentSessions.length;
  const classesAttended =
    legacyAttended +
    studentSessions.reduce(
      (count, session) =>
        count +
        (session.records.find((record) => record.studentId === student.id)?.status === 'absent' ? 0 : 1),
      0,
    );
  const percent = classesHeld === 0 ? 0 : (classesAttended / classesHeld) * 100;

  return {
    classesHeld,
    classesAttended,
    percent: Math.round(percent * 10) / 10,
    tier: percent < 75 ? 'red' : percent < 80 ? 'amber' : 'healthy',
  };
}
