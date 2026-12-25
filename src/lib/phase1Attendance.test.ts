import { describe, expect, it } from 'vitest';
import { User, Student, FacultyMember } from '../types';
import { authenticateDemoAccount } from './demoAuth';
import { calculateAttendanceSummary, finalizeRollCall } from './phase1Attendance';

const faculty: FacultyMember = {
  id: 'faculty-a',
  name: 'Dr. Asha Rao',
  designation: 'Faculty Mentor',
  department: 'BCA',
  email: 'asha@bcafly.edu',
  office: 'Room 101',
  assignedStudentsCount: 2,
  specialization: 'Systems',
  courses: [],
};
const otherFaculty = { ...faculty, id: 'faculty-b', name: 'Dr. Ben Shah' };
const mentee = (id: string, assignedFacultyId = faculty.id): Student => ({
  id,
  studentId: `BCA-${id}`,
  name: id,
  initials: id.slice(0, 2),
  course: 'BCA',
  semester: 2,
  section: 'A',
  email: `${id}@bcafly.edu`,
  phone: '555-0100',
  attendanceRate: 75,
  mentoringStatus: 'Regular',
  cgpa: 8,
  assignedFaculty: assignedFacultyId === faculty.id ? faculty.name : otherFaculty.name,
  assignedFacultyId,
  totalClassesHeld: 4,
  totalClassesAttended: 3,
  mentoringNotes: [],
  subjectGrades: [],
  weeklyAttendance: [],
});
const assignedStudents = [mentee('student-1'), mentee('student-2')];
const facultyUser: User = {
  id: faculty.id,
  name: faculty.name,
  email: faculty.email,
  role: 'faculty',
  phone: '',
  departmentId: 'dept-bca',
  isActive: true,
  createdAt: '2026-01-01',
};

describe('demo login boundaries', () => {
  const accounts = [{
    user: facultyUser,
    aliases: ['faculty1', faculty.email],
    passwords: ['student123'],
  }];

  it('accepts a known active faculty demo account with the selected role', () => {
    expect(authenticateDemoAccount('FACULTY1', 'student123', 'faculty', accounts)).toEqual(facultyUser);
  });

  it('rejects unknown identities, incorrect passwords, and role mismatch', () => {
    expect(authenticateDemoAccount('faculty1', 'wrong-pass', 'faculty', accounts)).toBeNull();
    expect(authenticateDemoAccount('faculty1-extra', 'student123', 'faculty', accounts)).toBeNull();
    expect(authenticateDemoAccount('faculty1', 'student123', 'admin', accounts)).toBeNull();
  });

  it('rejects inactive accounts', () => {
    const inactive = [{ ...accounts[0], user: { ...facultyUser, isActive: false } }];
    expect(authenticateDemoAccount('faculty1', 'student123', 'faculty', inactive)).toBeNull();
  });
});

describe('section roll-call finalization', () => {
  const baseInput = {
    authenticated: true,
    role: 'faculty' as const,
    faculty,
    students: assignedStudents,
    section: 'A',
    date: '2026-09-04',
    isWorkingDay: true,
    records: [
      { studentId: 'student-1', status: 'present' as const },
      { studentId: 'student-2', status: 'late' as const },
    ],
    existingSessions: [],
    finalizedAt: '2026-09-04T10:00:00.000Z',
  };

  it('finalizes the complete assigned section once and keeps the record immutable by date', () => {
    const result = finalizeRollCall(baseInput);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.session.records).toHaveLength(2);
    expect(finalizeRollCall({ ...baseInput, existingSessions: [result.session] })).toEqual({
      success: false,
      message: 'Roll-call for this section and date is already finalized.',
    });
  });

  it('blocks unauthorized roles, holidays, incomplete rosters, duplicates, and another faculty roster', () => {
    expect(finalizeRollCall({ ...baseInput, role: 'admin' })).toMatchObject({ success: false });
    expect(finalizeRollCall({ ...baseInput, authenticated: false })).toMatchObject({ success: false });
    expect(finalizeRollCall({ ...baseInput, isWorkingDay: false })).toMatchObject({ success: false });
    expect(finalizeRollCall({ ...baseInput, records: baseInput.records.slice(0, 1) })).toMatchObject({ success: false });
    expect(finalizeRollCall({
      ...baseInput,
      records: [...baseInput.records, baseInput.records[0]],
    })).toMatchObject({ success: false });
    expect(finalizeRollCall({
      ...baseInput,
      records: [
        baseInput.records[0],
        { studentId: 'foreign-student', status: 'present' },
      ],
    })).toMatchObject({ success: false });
  });
});

describe('attendance threshold calculation', () => {
  it('counts late as attended and applies the 75% cutoff without rounding across it', () => {
    const student = { ...assignedStudents[0], totalClassesHeld: 3, totalClassesAttended: 2 };
    const lateSession = {
      id: 'session-late',
      facultyId: faculty.id,
      section: 'A',
      date: '2026-09-04',
      finalizedAt: '2026-09-04T10:00:00.000Z',
      records: [{ studentId: student.id, status: 'late' as const }],
    };
    const absentSession = {
      ...lateSession,
      id: 'session-absent',
      date: '2026-09-05',
      records: [{ studentId: student.id, status: 'absent' as const }],
    };

    expect(calculateAttendanceSummary(student, [lateSession])).toMatchObject({
      classesHeld: 4,
      classesAttended: 3,
      percent: 75,
      tier: 'amber',
    });
    expect(calculateAttendanceSummary(student, [lateSession, absentSession])).toMatchObject({
      classesHeld: 5,
      classesAttended: 3,
      percent: 60,
      tier: 'red',
    });
  });
});
