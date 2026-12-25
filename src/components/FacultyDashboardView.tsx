import React, { useState, useMemo, useEffect } from 'react';
import { useDemoStore } from '../context/DemoContext';
import { Student, DepartmentNotice } from '../types';
import { SixSemesterReportsModal } from './SixSemesterReportsModal';
import { CourseAcademicWorkspace } from './CourseAcademicWorkspace';
import {
  Users,
  LayoutDashboard,
  BookOpen,
  Search,
  Filter,
  CheckCircle,
  Clock,
  Send,
  ChevronRight,
  FileSpreadsheet,
  ShieldCheck,
  HeartHandshake,
  UserCheck,
  X,
  Bell,
  Bot,
  Sparkles
} from 'lucide-react';

interface FacultyDashboardViewProps {
  onSelectStudent: (student: Student) => void;
  onOpenNotice?: (notice: DepartmentNotice) => void;
  onOpenAudit: () => void;
  onOpenReports: () => void;
}

interface QuickTask {
  id: string;
  title: string;
  dueTime: string;
  tag: string;
  completed: boolean;
}

export const FacultyDashboardView: React.FC<FacultyDashboardViewProps> = ({
  onSelectStudent,
  onOpenNotice,
  onOpenAudit,
}) => {
  const {
    activeFaculty,
    currentUser,
    getScopedStudentsForActiveFaculty,
    workingDays,
    counselingReferrals,
    addMentoringSession,
    createCounselingReferral,
    finalizeRollCall,
    rollCallSessions,
    courses
  } = useDemoStore();

  const notices: DepartmentNotice[] = [];

  // Scoped students assigned strictly to activeFaculty (e.g. 42 for Dr. Sarah Jenkins)
  const scopedStudents = getScopedStudentsForActiveFaculty() || [];
  const assignedCount = scopedStudents.length;
  const sectionOptions = [...new Set(scopedStudents.map((student) => student.section).filter((section): section is string => Boolean(section)))];
  const [selectedSection, setSelectedSection] = useState(sectionOptions[0] || '');
  const activeSection = sectionOptions.includes(selectedSection) ? selectedSection : sectionOptions[0] || '';
  const sectionStudents = scopedStudents.filter((student) => student.section === activeSection);

  // Primary Active Tab: 'courses' (Course & Semester Management), 'students' (Assigned Students (42)) or 'workspace' (Smart Workspace)
  const [activeTab, setActiveTab] = useState<'courses' | 'students' | 'workspace'>('courses');

  // Reports Modal State
  const [showReportsModal, setShowReportsModal] = useState(false);
  const [showAiAgent, setShowAiAgent] = useState(false);

  // --- TAB 1: ASSIGNED STUDENTS STATE ---
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSemester, setSelectedSemester] = useState<number | 'all'>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

  // Mentoring & Counseling Modals
  const [mentoringTargetStudent, setMentoringTargetStudent] = useState<Student | null>(null);
  const [mentoringNotes, setMentoringNotes] = useState('');
  const [mentoringActionItems, setMentoringActionItems] = useState('');
  const [mentoringType, setMentoringType] = useState<'Academic' | 'Personal' | 'Career' | 'Attendance'>('Attendance');

  const [referralTargetStudent, setReferralTargetStudent] = useState<Student | null>(null);
  const [referralReason, setReferralReason] = useState('');
  const [referralPriority, setReferralPriority] = useState<'Normal' | 'Urgent'>('Normal');
  const [referralSuccessMsg, setReferralSuccessMsg] = useState(false);

  // Filtered Students
  const filteredStudents = useMemo(() => {
    return scopedStudents.filter((s) => {
      const matchesSearch =
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.studentId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.email.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesSemester = selectedSemester === 'all' || s.semester === selectedSemester;
      const matchesStatus =
        selectedStatus === 'all' ||
        (selectedStatus === 'mentoring' && s.mentoringStatus === 'Mentoring') ||
        (selectedStatus === 'concern' && (s.mentoringStatus === 'Academic Concern' || s.attendanceRate < 75)) ||
        (selectedStatus === 'honor' && s.mentoringStatus === 'Honor Roll');

      return matchesSearch && matchesSemester && matchesStatus;
    });
  }, [scopedStudents, searchQuery, selectedSemester, selectedStatus]);

  // Key metrics for assigned students
  const avgAttendance = assignedCount
    ? Math.round(scopedStudents.reduce((acc, curr) => acc + curr.attendanceRate, 0) / assignedCount)
    : 0;
  const atRiskCount = scopedStudents.filter((s) => s.attendanceRate < 75).length;
  const nearThresholdCount = scopedStudents.filter((s) => s.attendanceRate >= 75 && s.attendanceRate < 80).length;
  const honorCount = scopedStudents.filter((s) => s.attendanceRate >= 90).length;
  const attentionStudents = scopedStudents
    .filter((student) => student.attendanceRate < 80)
    .sort((left, right) => left.attendanceRate - right.attendanceRate);

  // --- TAB 2: SMART WORKSPACE STATE ---
  const orderedWorkingDays = [...workingDays].sort((left, right) => left.date.localeCompare(right.date));
  const [selectedRollCallDate, setSelectedRollCallDate] = useState(() => {
    const workingDates = orderedWorkingDays.filter((day) => day.isWorking);
    return workingDates[workingDates.length - 1]?.date || orderedWorkingDays[orderedWorkingDays.length - 1]?.date || '';
  });
  const todayCalendar = workingDays.find((day) => day.date === selectedRollCallDate);
  const todayDateStr = selectedRollCallDate;
  const existingRollCall = rollCallSessions.find(
    (session) =>
      session.facultyId === activeFaculty.id &&
      session.section === activeSection &&
      session.date === selectedRollCallDate,
  );
  const [attendanceSheet, setAttendanceSheet] = useState<Record<string, 'present' | 'absent' | 'late'>>({});
  const [attendanceError, setAttendanceError] = useState('');

  useEffect(() => {
    const initial: Record<string, 'present' | 'absent' | 'late'> = {};
    for (const student of sectionStudents) initial[student.id] = 'present';
    for (const record of existingRollCall?.records || []) initial[record.studentId] = record.status;
    setAttendanceSheet(initial);
  }, [activeFaculty.id, activeSection, selectedRollCallDate, rollCallSessions]);

  const [finalizing, setFinalizing] = useState(false);
  const [finalizedSuccess, setFinalizedSuccess] = useState(false);
  const [finalizedResultCount, setFinalizedResultCount] = useState({ absent: 0 });

  // Tasks
  const [tasks, setTasks] = useState<QuickTask[]>([]);

  const toggleTask = (id: string) => {
    setTasks(tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)));
  };

  const handleStatusChange = (studentId: string, status: 'present' | 'absent' | 'late') => {
    if (existingRollCall) return;
    setAttendanceSheet((prev) => ({ ...prev, [studentId]: status }));
  };

  const markAll = (status: 'present' | 'absent') => {
    if (existingRollCall) return;
    const next: Record<string, 'present' | 'absent' | 'late'> = {};
    sectionStudents.forEach((st) => {
      next[st.id] = status;
    });
    setAttendanceSheet(next);
  };

  const handleFinalizeAttendance = () => {
    if (!todayCalendar?.isWorking || !activeSection) {
      setAttendanceError('Choose a configured working day and section before finalizing.');
      return;
    }

    setFinalizing(true);
    const records = sectionStudents.map((student) => ({
      studentId: student.id,
      status: attendanceSheet[student.id] || 'present',
    }));
    const result = finalizeRollCall(selectedRollCallDate, activeSection, records);
    setFinalizing(false);
    if (!result.success) {
      setAttendanceError(result.message);
      return;
    }

    setAttendanceError('');
    setFinalizedSuccess(true);
    setFinalizedResultCount({ absent: records.filter((record) => record.status === 'absent').length });
  };

  const handleSaveMentoringRecord = () => {
    if (!mentoringTargetStudent) return;
    addMentoringSession(mentoringTargetStudent.id, {
      date: todayDateStr,
      topic: `${mentoringType} Mentoring Review`,
      notes: mentoringNotes || 'Regular review of academic progress, course syllabus milestones, and attendance compliance.',
      actionItems: mentoringActionItems || 'Maintain minimum 75% attendance in theory and labs.',
      status: 'Follow-up Required'
    });
    setMentoringTargetStudent(null);
    setMentoringNotes('');
    setMentoringActionItems('');
  };

  const handleCreateReferral = () => {
    if (!referralTargetStudent) return;
    createCounselingReferral(
      referralTargetStudent.id,
      'attendance_deficit',
      referralReason || 'Observed signs of academic distress and irregular attendance patterns.'
    );
    setReferralSuccessMsg(true);
    setTimeout(() => {
      setReferralSuccessMsg(false);
      setReferralTargetStudent(null);
      setReferralReason('');
    }, 1200);
  };

  const getCiaMarks = (st: Student) => {
    const rawCia1 = (st as any)?.internalMarks?.cia1;
    const rawCia2 = (st as any)?.internalMarks?.cia2;
    const cia1 = rawCia1 !== undefined ? rawCia1 : (st.subjectGrades?.[0]?.internalObtained ? Math.round((st.subjectGrades[0].internalObtained / (st.subjectGrades[0].internalMax || 30)) * 25) : 0);
    const cia2 = rawCia2 !== undefined ? rawCia2 : (st.subjectGrades?.[1]?.internalObtained ? Math.round((st.subjectGrades[1].internalObtained / (st.subjectGrades[1].internalMax || 30)) * 25) : 0);
    return { cia1, cia2 };
  };

  const presentCount = Object.values(attendanceSheet).filter((st) => st === 'present').length;
  const absentCount = Object.values(attendanceSheet).filter((st) => st === 'absent').length;
  const lateCount = Object.values(attendanceSheet).filter((st) => st === 'late').length;

  const facultyName =
    activeFaculty?.name?.trim() ||
    currentUser?.name?.trim() ||
    currentUser?.email?.split('@')[0] ||
    'Faculty';

  return (
    <div className="w-full bg-slate-50/50 min-h-screen">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">

        {/* 1. DASHBOARD HERO BANNER */}
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-xs relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-800">
                  <UserCheck className="w-3.5 h-3.5 text-slate-700" />
                  <span>Faculty Academic Workspace</span>
                </span>
                <span className="text-xs text-slate-400">•</span>
                <span className="text-xs font-medium text-slate-600">
                  Department of Computer Applications (BCA)
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 tracking-tight">
                Welcome, {facultyName}
              </h1>

              <p className="text-xs sm:text-sm text-slate-500 max-w-2xl leading-relaxed">
                Track your assigned mentees, record section roll-call, and spot attendance shortages before the semester ends.
              </p>
            </div>

            {/* Quick Stat Highlights */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 text-center sm:text-left">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Assigned Mentees
                </span>
                <div className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
                  {assignedCount} Students
                </div>
                <span className="text-[11px] text-slate-500 font-medium">Assigned cohort</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 text-center sm:text-left">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Avg Attendance
                </span>
                <div className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
                  {avgAttendance}%
                </div>
                <span className="text-[11px] text-rose-600 font-semibold">
                  {atRiskCount} below 75% · {nearThresholdCount} near threshold
                </span>
              </div>

              <div className="col-span-2 sm:col-span-1 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 text-center sm:text-left">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Roll-Call Date
                </span>
                <div className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5 flex items-center justify-center sm:justify-start gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${todayCalendar?.isWorking ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                  <span>{todayCalendar?.isWorking ? 'Working Day' : 'Not a working day'}</span>
                </div>
                <span className="text-[11px] text-slate-500 font-medium">{selectedRollCallDate || 'No date configured'}</span>
              </div>
            </div>
          </div>
        </div>

        {attentionStudents.length > 0 && (
          <section aria-labelledby="attendance-attention-title" className="rounded-3xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 id="attendance-attention-title" className="text-sm font-bold text-slate-900">Attendance attention</h2>
                <p className="mt-1 text-xs text-slate-500">Red: below 75%. Amber: 75–79.9%, approaching the minimum.</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('students')}
                className="self-start rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 sm:self-auto"
              >
                Review all {attentionStudents.length}
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {attentionStudents.slice(0, 4).map((student) => {
                const isShortage = student.attendanceRate < 75;
                return (
                  <button
                    key={student.id}
                    type="button"
                    onClick={() => onSelectStudent(student)}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 px-3 py-2.5 text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-semibold text-slate-900">{student.name}</span>
                      <span className="block text-[10px] text-slate-500">Section {student.section || '—'}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${
                      isShortage ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'
                    }`}>
                      {student.attendanceRate}% · {isShortage ? 'Shortage' : 'Watch'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 2. PRIMARY DASHBOARD TABS: "Courses & Classes (Sem 1-6)", "Assigned Students (42)" & "Smart Workspace" */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2 bg-slate-100/90 p-1.5 rounded-2xl w-fit flex-wrap">
            <button
              id="dashboard-tab-courses"
              onClick={() => setActiveTab('courses')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'courses'
                  ? 'bg-white text-slate-900 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <BookOpen className="w-4 h-4 text-slate-700" />
              <span>Courses &amp; Classes (Sem 1-6)</span>
            </button>

            <button
              id="dashboard-tab-assigned-students"
              onClick={() => setActiveTab('students')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'students'
                  ? 'bg-white text-slate-900 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Users className="w-4 h-4 text-slate-700" />
              <span>Assigned Mentees ({assignedCount})</span>
            </button>

            <button
              id="dashboard-tab-smart-workspace"
              onClick={() => setActiveTab('workspace')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'workspace'
                  ? 'bg-white text-slate-900 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 text-slate-700" />
              <span>Smart Workspace</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="faculty-ai-agent-btn"
              onClick={() => setShowAiAgent((visible) => !visible)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer border ${
                showAiAgent
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
              }`}
              aria-expanded={showAiAgent}
              aria-controls="faculty-ai-agent-panel"
              title="Open the built-in academic AI agent"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Built-in AI Agent</span>
            </button>
            <button
              onClick={() => setShowReportsModal(true)}
              className="px-3.5 py-1.5 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
              <span>6-Sem Reports</span>
            </button>

            <button
              onClick={onOpenAudit}
              className="px-3.5 py-1.5 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
              <span>Audit Trail</span>
            </button>
          </div>
        </div>

        {showAiAgent && (
          <section
            id="faculty-ai-agent-panel"
            className="rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-slate-50 p-5 shadow-xs animate-in fade-in slide-in-from-top-1 duration-150"
            aria-label="Built-in academic AI agent"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm font-bold text-slate-900">BcaFly Academic Agent</h2>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">
                      Built in
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 max-w-2xl">
                    Quick, role-scoped guidance from the current faculty workspace. The agent can summarize attendance risk and mentoring priorities without exposing students outside your assigned group.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-center min-w-[260px]">
                <div className="rounded-2xl bg-white/80 border border-indigo-100 px-3 py-2">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold">Scope</span>
                  <span className="text-xs font-bold text-slate-900">{assignedCount} mentees</span>
                </div>
                <div className="rounded-2xl bg-white/80 border border-indigo-100 px-3 py-2">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold">Priority</span>
                  <span className="text-xs font-bold text-rose-600">{atRiskCount} at risk</span>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-2xl bg-white/80 border border-indigo-100 px-3 py-2">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold">Focus</span>
                  <span className="text-xs font-bold text-slate-900">{selectedSemester === 'all' ? 'All semesters' : `Semester ${selectedSemester}`}</span>
                </div>
              </div>
            </div>
            <div className="mt-4 rounded-2xl bg-white/80 border border-indigo-100 px-4 py-3 text-xs text-slate-700">
              <span className="font-bold text-slate-900">Suggested next step:</span>{' '}
              {atRiskCount > 0
                ? `Review the ${atRiskCount} mentee${atRiskCount === 1 ? '' : 's'} below 75% attendance and record a follow-up mentoring note.`
                : honorCount > 0
                  ? `Recognize ${honorCount} high-performing mentee${honorCount === 1 ? '' : 's'} while continuing routine attendance checks.`
                  : 'No immediate attendance risk is detected in the current assigned group.'}
            </div>
          </section>
        )}

        {/* 4. TAB CONTENT: COURSE ACADEMIC MANAGEMENT (Sem 1-6, Allocation, Attendance, Marks, Record) */}
        {activeTab === 'courses' && (
          <CourseAcademicWorkspace
            onSelectStudent={onSelectStudent}
            onOpenReports={() => setShowReportsModal(true)}
            onOpenAudit={onOpenAudit}
          />
        )}

        {/* 5. TAB CONTENT: ASSIGNED STUDENTS */}
        {activeTab === 'students' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Filter & Search Bar */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="relative w-full md:w-80">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by name, roll no, email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-full text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap w-full md:w-auto justify-start md:justify-end">
                {/* Semester Filter (All 6 Semesters Supported) */}
                <div className="flex items-center gap-1 text-xs">
                  <span className="text-slate-400 font-medium">Sem:</span>
                  <select
                    value={selectedSemester}
                    onChange={(e) =>
                      setSelectedSemester(e.target.value === 'all' ? 'all' : Number(e.target.value))
                    }
                    className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-full text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Semesters (1-6)</option>
                    <option value="1">Sem 1</option>
                    <option value="2">Sem 2</option>
                    <option value="3">Sem 3</option>
                    <option value="4">Sem 4</option>
                    <option value="5">Sem 5</option>
                    <option value="6">Sem 6</option>
                  </select>
                </div>

                {/* Status Filter */}
                <div className="flex items-center gap-1 text-xs">
                  <span className="text-slate-400 font-medium">Status:</span>
                  <select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value)}
                    className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-full text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Statuses</option>
                    <option value="mentoring">Mentoring</option>
                    <option value="concern">Academic Concern (&lt;75%)</option>
                    <option value="honor">Honor Roll (≥90%)</option>
                  </select>
                </div>

                {/* View Mode Toggle */}
                <div className="flex items-center bg-slate-100 p-1 rounded-full text-xs">
                  <button
                    onClick={() => setViewMode('table')}
                    className={`px-3 py-1 rounded-full font-semibold transition-all cursor-pointer ${
                      viewMode === 'table' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    Table
                  </button>
                  <button
                    onClick={() => setViewMode('grid')}
                    className={`px-3 py-1 rounded-full font-semibold transition-all cursor-pointer ${
                      viewMode === 'grid' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    Cards
                  </button>
                </div>
              </div>
            </div>

            {/* Students View: Table or Grid */}
            {viewMode === 'table' ? (
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider bg-slate-50/80">
                        <th className="py-3 pl-4">Student</th>
                        <th className="py-3">Roll ID</th>
                        <th className="py-3">Semester</th>
                        <th className="py-3">Attendance %</th>
                        <th className="py-3">CIA-1 / CIA-2</th>
                        <th className="py-3">CGPA</th>
                        <th className="py-3">Mentoring Status</th>
                        <th className="py-3">Parent Contact</th>
                        <th className="py-3 pr-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredStudents.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-10 text-center text-slate-400 font-medium text-xs">
                            No records yet. Enrolled students will appear here.
                          </td>
                        </tr>
                      ) : (
                        filteredStudents.map((st) => {
                          const isShortage = st.attendanceRate < 75;
                          const isNearThreshold = st.attendanceRate >= 75 && st.attendanceRate < 80;
                          const hasCounselingReferral = counselingReferrals.some((r) => r.studentId === st.id);

                          return (
                            <tr key={st.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 pl-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-slate-800 text-xs">
                                    {st.avatarText || st.name.slice(0, 2).toUpperCase()}
                                  </div>
                                  <div>
                                    <button
                                      onClick={() => onSelectStudent(st)}
                                      className="font-bold text-slate-900 hover:text-slate-600 text-left cursor-pointer"
                                    >
                                      {st.name}
                                    </button>
                                    <span className="text-[10px] text-slate-400 block">{st.email}</span>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3 font-mono text-slate-500 font-semibold">{st.studentId}</td>

                              <td className="py-3">
                                <span className="font-semibold text-slate-700">Sem {st.semester}</span>
                              </td>

                              <td className="py-3">
                                <div className="space-y-1 w-28">
                                  <div className="flex items-center justify-between">
                                    <span
                                      className={`font-bold text-xs ${
                                        isShortage ? 'text-rose-600' : isNearThreshold ? 'text-amber-700' : st.attendanceRate >= 90 ? 'text-emerald-700' : 'text-slate-900'
                                      }`}
                                    >
                                      {st.attendanceRate}%
                                    </span>
                                    {(isShortage || isNearThreshold) && (
                                      <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full border ${
                                        isShortage
                                          ? 'text-rose-600 bg-rose-50 border-rose-200'
                                          : 'text-amber-700 bg-amber-50 border-amber-200'
                                      }`}>
                                        {isShortage ? 'Shortage' : 'Watch'}
                                      </span>
                                    )}
                                  </div>
                                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${
                                        isShortage ? 'bg-rose-500' : isNearThreshold ? 'bg-amber-500' : st.attendanceRate >= 90 ? 'bg-emerald-500' : 'bg-slate-800'
                                      }`}
                                      style={{ width: `${st.attendanceRate}%` }}
                                    />
                                  </div>
                                </div>
                              </td>

                              <td className="py-3 text-slate-600 font-medium">
                                {(() => {
                                  const { cia1, cia2 } = getCiaMarks(st);
                                  return (
                                    <>
                                      <span className="text-slate-900 font-bold">{cia1}</span> / 25 •{' '}
                                      <span className="text-slate-900 font-bold">{cia2}</span> / 25
                                    </>
                                  );
                                })()}
                              </td>

                              <td className="py-3">
                                <span className="font-bold text-slate-900">{st.cgpa.toFixed(2)}</span>
                              </td>

                              <td className="py-3">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                      st.mentoringStatus === 'Honor Roll'
                                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                        : isShortage || st.mentoringStatus === 'Academic Concern'
                                        ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                        : isNearThreshold
                                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                        : 'bg-slate-100 text-slate-700'
                                    }`}
                                  >
                                    {st.mentoringStatus}
                                  </span>
                                  {hasCounselingReferral && (
                                    <span
                                      className="text-[9px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded-full border border-purple-200"
                                      title="Referred to Counseling"
                                    >
                                      Referred
                                    </span>
                                  )}
                                </div>
                              </td>

                              <td className="py-3 text-slate-500 font-mono text-[11px]">
                                {st.parentPhone || '—'}
                              </td>

                              <td className="py-3 pr-4 text-right space-x-1.5">
                                <button
                                  onClick={() => setMentoringTargetStudent(st)}
                                  className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-[11px] transition-colors cursor-pointer"
                                  title="Log 1-on-1 mentoring notes"
                                >
                                  Log Note
                                </button>
                                <button
                                  onClick={() => setReferralTargetStudent(st)}
                                  className="px-2.5 py-1 rounded-full bg-purple-50 hover:bg-purple-100 text-purple-800 font-semibold text-[11px] transition-colors cursor-pointer"
                                  title="Record a demo referral (not confidential)"
                                >
                                  Refer
                                </button>
                                <button
                                  onClick={() => onSelectStudent(st)}
                                  className="p-1 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-900 inline-block cursor-pointer align-middle"
                                  title="View full student record"
                                >
                                  <ChevronRight className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              /* Grid View */
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredStudents.length === 0 ? (
                  <div className="col-span-full py-12 text-center text-slate-400 font-medium text-xs bg-white rounded-2xl border border-slate-200">
                    No records yet. Enrolled students will appear here.
                  </div>
                ) : (
                  filteredStudents.map((st) => {
                    const isShortage = st.attendanceRate < 75;
                    const isNearThreshold = st.attendanceRate >= 75 && st.attendanceRate < 80;
                    return (
                      <div
                        key={st.id}
                        className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:border-slate-300 transition-all space-y-4"
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-slate-800 text-sm">
                              {st.avatarText || st.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <h4
                                onClick={() => onSelectStudent(st)}
                                className="font-bold text-slate-900 hover:text-slate-600 text-sm cursor-pointer"
                              >
                                {st.name}
                              </h4>
                              <span className="text-xs font-mono text-slate-400">{st.studentId}</span>
                            </div>
                          </div>

                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isShortage
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : isNearThreshold
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {isShortage ? 'Shortage' : isNearThreshold ? 'Watch' : `Sem ${st.semester}`}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100">
                          <div>
                            <span className="text-slate-400 block text-[10px]">Attendance</span>
                            <span className={`font-bold ${isShortage ? 'text-rose-600' : isNearThreshold ? 'text-amber-700' : 'text-slate-900'}`}>
                              {st.attendanceRate}%
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">CGPA</span>
                            <span className="font-bold text-slate-900">{st.cgpa.toFixed(2)}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">CIA-1 / CIA-2</span>
                            <span className="font-semibold text-slate-700">
                              {(() => {
                                const { cia1, cia2 } = getCiaMarks(st);
                                return `${cia1} / ${cia2}`;
                              })()}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">Mentoring</span>
                            <span className="font-semibold text-slate-700 truncate block">
                              {st.mentoringStatus}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                          <button
                            onClick={() => setMentoringTargetStudent(st)}
                            className="text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
                          >
                            Log Note →
                          </button>
                          <button
                            onClick={() => onSelectStudent(st)}
                            className="text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1 rounded-full transition-colors cursor-pointer"
                          >
                            View Profile
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        {/* 5. TAB CONTENT: SMART WORKSPACE */}
        {activeTab === 'workspace' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Quick Roll-Call Session Header */}
            <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-2xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Section Roll-Call
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      todayCalendar?.isWorking ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                    }`}>
                      {todayCalendar?.isWorking ? 'Working Day Confirmed' : 'Not a Working Day'}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 tracking-tight mt-0.5">
                    {activeSection ? `Section ${activeSection} Attendance` : 'Attendance Roll-Call'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Mark each assigned mentee once. Finalization is allowed only on a working date in the configured calendar.
                  </p>
                </div>

                <div className="flex flex-wrap items-end gap-3">
                  <label className="flex flex-col gap-1 text-[10px] font-semibold text-slate-500">
                    Section
                    <select
                      value={activeSection}
                      onChange={(event) => setSelectedSection(event.target.value)}
                      disabled={sectionOptions.length === 0}
                      className="min-w-24 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                    >
                      {sectionOptions.map((section) => <option key={section} value={section}>Section {section}</option>)}
                      {sectionOptions.length === 0 && <option value="">No assigned section</option>}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] font-semibold text-slate-500">
                    Institutional calendar date
                    <select
                      value={selectedRollCallDate}
                      onChange={(event) => setSelectedRollCallDate(event.target.value)}
                      disabled={orderedWorkingDays.length === 0}
                      className="min-w-48 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                    >
                      {orderedWorkingDays.map((day) => (
                        <option key={day.id} value={day.date}>
                          {day.date} · {day.isWorking ? 'Working day' : 'Holiday'}
                        </option>
                      ))}
                      {orderedWorkingDays.length === 0 && <option value="">No calendar dates configured</option>}
                    </select>
                  </label>
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                Demo workspace: attendance changes are stored in this browser only. Present and late count as attended.
              </p>
              {attendanceError && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                  {attendanceError}
                </p>
              )}

              {/* Status Tally Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-slate-50 rounded-2xl border border-slate-200/70">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <span className="text-xs font-semibold text-slate-700">Present:</span>
                    <span className="text-xs font-bold text-slate-900">{presentCount}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                    <span className="text-xs font-semibold text-slate-700">Absent:</span>
                    <span className="text-xs font-bold text-rose-600">{absentCount}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    <span className="text-xs font-semibold text-slate-700">Late:</span>
                    <span className="text-xs font-bold text-amber-700">{lateCount}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => markAll('present')}
                    disabled={Boolean(existingRollCall) || sectionStudents.length === 0}
                    className="px-3 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 rounded-full transition-colors cursor-pointer"
                  >
                    Mark All Present
                  </button>
                  <button
                    onClick={() => markAll('absent')}
                    disabled={Boolean(existingRollCall) || sectionStudents.length === 0}
                    className="px-3 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 rounded-full transition-colors cursor-pointer"
                  >
                    Mark All Absent
                  </button>
                  <button
                    disabled={finalizing || !todayCalendar?.isWorking || Boolean(existingRollCall) || sectionStudents.length === 0}
                    onClick={handleFinalizeAttendance}
                    className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold rounded-full transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{existingRollCall ? 'Finalized' : finalizing ? 'Finalizing...' : 'Finalize roll-call'}</span>
                  </button>
                </div>
              </div>

              {/* Attendance Sheet List */}
              <div className="border border-slate-200/90 rounded-2xl overflow-hidden max-h-96 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-100 z-10">
                    <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                      <th scope="col" className="py-2.5 pl-4">Student</th>
                      <th scope="col" className="py-2.5">Roll ID</th>
                      <th scope="col" className="py-2.5">Attendance Health</th>
                      <th scope="col" className="py-2.5 pr-4 text-right">Status Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {sectionStudents.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-400 font-medium text-xs">
                          No assigned mentees are available in this section.
                        </td>
                      </tr>
                    ) : (
                      sectionStudents.map((st) => {
                        const currentStatus = attendanceSheet[st.id] || 'present';
                        const isShortage = st.attendanceRate < 75;
                        const isNearThreshold = st.attendanceRate >= 75 && st.attendanceRate < 80;
                        return (
                          <tr key={st.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 pl-4">
                              <span className="font-bold text-slate-900">{st.name}</span>
                            </td>
                            <td className="py-2.5 font-mono text-slate-500">{st.studentId}</td>
                            <td className="py-2.5">
                              <span className={`font-semibold ${
                                isShortage ? 'text-rose-700' : isNearThreshold ? 'text-amber-700' : 'text-slate-700'
                              }`}>
                                {st.attendanceRate}% · {isShortage ? 'Shortage' : isNearThreshold ? 'Watch' : 'On track'}
                              </span>
                            </td>
                            <td className="py-2.5 pr-4 text-right">
                              <div className="inline-flex rounded-full bg-slate-100 p-0.5">
                                <button
                                  type="button"
                                  aria-label={`Mark ${st.name} present`}
                                  aria-pressed={currentStatus === 'present'}
                                  disabled={Boolean(existingRollCall)}
                                  onClick={() => handleStatusChange(st.id, 'present')}
                                  className={`px-2.5 py-0.5 rounded-full font-semibold text-[11px] transition-colors cursor-pointer ${
                                    currentStatus === 'present'
                                      ? 'bg-emerald-600 text-white font-bold'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  P
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Mark ${st.name} absent`}
                                  aria-pressed={currentStatus === 'absent'}
                                  disabled={Boolean(existingRollCall)}
                                  onClick={() => handleStatusChange(st.id, 'absent')}
                                  className={`px-2.5 py-0.5 rounded-full font-semibold text-[11px] transition-colors cursor-pointer ${
                                    currentStatus === 'absent'
                                      ? 'bg-rose-600 text-white font-bold'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  A
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Mark ${st.name} late`}
                                  aria-pressed={currentStatus === 'late'}
                                  disabled={Boolean(existingRollCall)}
                                  onClick={() => handleStatusChange(st.id, 'late')}
                                  className={`px-2.5 py-0.5 rounded-full font-semibold text-[11px] transition-colors cursor-pointer ${
                                    currentStatus === 'late'
                                      ? 'bg-amber-600 text-white font-bold'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  L
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Timetable, Circulars & Faculty Tasks Bento */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Today's Timetable */}
              <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-slate-700" />
                    <h3 className="font-bold text-slate-900 text-sm">Today's Class Timetable</h3>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400">Friday</span>
                </div>

                <div className="space-y-3">
                  {courses.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-center text-xs text-slate-400 font-medium">
                      No records yet. Timetable will appear when courses are scheduled.
                    </div>
                  ) : (
                    courses.slice(0, 3).map((c, idx) => (
                      <div key={c.id || idx} className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-900">{idx === 0 ? '09:30 AM - 10:30 AM' : idx === 1 ? '11:00 AM - 01:00 PM' : '02:30 PM - 03:30 PM'}</span>
                          <span className="text-slate-400 font-semibold text-[10px]">Sem {c.semester}</span>
                        </div>
                        <div className="font-semibold text-slate-800 text-xs mt-1">{c.courseCode} {c.courseName}</div>
                        <div className="text-[10px] text-slate-400">{c.courseType} • Credits: {c.credits}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Department Circulars */}
              <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-slate-700" />
                    <h3 className="font-bold text-slate-900 text-sm">Department Circulars</h3>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400">{notices.length} Notices</span>
                </div>

                <div className="space-y-3">
                  {notices.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-center text-xs text-slate-400 font-medium">
                      No records yet. No circulars published.
                    </div>
                  ) : (
                    notices.slice(0, 3).map((notice) => (
                      <div
                        key={notice.id}
                        onClick={() => onOpenNotice && onOpenNotice(notice)}
                        className="p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-100 cursor-pointer transition-colors space-y-1"
                      >
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-bold text-slate-500 uppercase">{notice.priority}</span>
                          <span className="text-slate-400">{notice.date}</span>
                        </div>
                        <div className="font-bold text-slate-900 text-xs leading-snug">{notice.title}</div>
                        <p className="text-[11px] text-slate-500 line-clamp-2">{notice.body}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Faculty Priority Tasks */}
              <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-slate-700" />
                    <h3 className="font-bold text-slate-900 text-sm">Mentoring Tasks</h3>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400">
                    {tasks.filter((t) => t.completed).length} / {tasks.length} Done
                  </span>
                </div>

                <div className="space-y-2.5">
                  {tasks.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-center text-xs text-slate-400 font-medium">
                      No records yet. You have no pending faculty tasks.
                    </div>
                  ) : (
                    tasks.map((task) => (
                      <div
                        key={task.id}
                        onClick={() => toggleTask(task.id)}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                          task.completed
                            ? 'bg-slate-50/60 border-slate-100 text-slate-400 line-through'
                            : 'bg-white border-slate-200/80 text-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={task.completed}
                          onChange={() => {}}
                          className="mt-0.5 rounded text-slate-900 focus:ring-slate-900 cursor-pointer"
                        />
                        <div className="flex-1 text-xs">
                          <div className="font-semibold">{task.title}</div>
                          <div className="flex items-center gap-2 mt-1 text-[10px]">
                            <span className="text-slate-400">Due {task.dueTime}</span>
                            <span className="px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 font-semibold">
                              {task.tag}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 6. MODALS: 6-SEM REPORTS MODAL */}
        <SixSemesterReportsModal
          isOpen={showReportsModal}
          onClose={() => setShowReportsModal(false)}
        />

        {/* 7. MODAL: LOG MENTORING RECORD */}
        {mentoringTargetStudent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
            <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Log 1-on-1 Mentoring Note</h3>
                  <span className="text-xs text-slate-500">
                    Student: {mentoringTargetStudent.name} ({mentoringTargetStudent.studentId})
                  </span>
                </div>
                <button
                  onClick={() => setMentoringTargetStudent(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Session Category</label>
                  <div className="flex gap-2">
                    {(['Attendance', 'Academic', 'Career', 'Personal'] as const).map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setMentoringType(cat)}
                        className={`px-3 py-1.5 rounded-full font-semibold cursor-pointer ${
                          mentoringType === cat ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Observation &amp; Discussion Summary</label>
                  <textarea
                    rows={3}
                    placeholder="Enter key discussion points regarding attendance, academic syllabus, or challenges..."
                    value={mentoringNotes}
                    onChange={(e) => setMentoringNotes(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Action Items (One per line)</label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Submit Lab Assignment 3 by Monday&#10;Meet subject faculty for CIA review"
                    value={mentoringActionItems}
                    onChange={(e) => setMentoringActionItems(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl focus:outline-none focus:ring-1 focus:ring-slate-900 font-mono text-[11px]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  onClick={() => setMentoringTargetStudent(null)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveMentoringRecord}
                  className="px-5 py-2 rounded-full text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer shadow-xs"
                >
                  Save to Mentoring History
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 8. MODAL: DEMO COUNSELOR REFERRAL */}
        {referralTargetStudent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
            <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <HeartHandshake className="w-5 h-5 text-purple-700" />
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">Demo Counseling Referral</h3>
                    <span className="text-xs text-slate-500">
                      Referred Student: {referralTargetStudent.name} ({referralTargetStudent.studentId})
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setReferralTargetStudent(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {referralSuccessMsg ? (
                <div className="py-6 text-center space-y-2">
                  <CheckCircle className="w-10 h-10 text-emerald-600 mx-auto" />
                  <h4 className="font-bold text-slate-900 text-sm">Demo referral recorded</h4>
                  <p className="text-xs text-slate-500">
                    The referral was recorded in the prototype only. It was not sent to a counselor, and confidentiality controls are not implemented.
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-xs text-slate-500">
                    Notice: Referral status (Under Review, Session Scheduled, Resolved) will be mirrored back to you as mentor, but the student's personal therapeutic session notes will remain strictly protected.
                  </p>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Reason for Referral</label>
                      <textarea
                        rows={3}
                        placeholder="Detail reasons such as severe attendance drop, anxiety during assessments, emotional distress..."
                        value={referralReason}
                        onChange={(e) => setReferralReason(e.target.value)}
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl focus:outline-none focus:ring-1 focus:ring-slate-900"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Priority</label>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setReferralPriority('Normal')}
                          className={`px-3.5 py-1.5 rounded-full font-semibold cursor-pointer ${
                            referralPriority === 'Normal' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          Normal
                        </button>
                        <button
                          onClick={() => setReferralPriority('Urgent')}
                          className={`px-3.5 py-1.5 rounded-full font-semibold cursor-pointer ${
                            referralPriority === 'Urgent' ? 'bg-rose-600 text-white' : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          Urgent (Needs immediate session)
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      onClick={() => setReferralTargetStudent(null)}
                      className="px-4 py-2 rounded-full text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleCreateReferral}
                      className="px-5 py-2 rounded-full text-xs font-bold bg-purple-700 hover:bg-purple-800 text-white cursor-pointer shadow-xs"
                    >
                      Record Demo Referral
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* 9. MODAL: LOCAL DEMO ROLL-CALL CONFIRMATION */}
        {finalizedSuccess && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in" role="presentation">
            <div
              className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="roll-call-confirmation-title"
            >
              <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
                <CheckCircle className="w-6 h-6" />
              </div>

              <div>
                <h3 id="roll-call-confirmation-title" className="font-bold text-slate-900 text-lg">Roll-call finalized</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Saved in this browser as demo data. No SMS or external notifications were sent.
                </p>
              </div>

              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/70 text-xs text-slate-700 space-y-1.5 text-left">
                <div className="flex justify-between">
                  <span className="text-slate-400">Section:</span>
                  <span className="font-semibold">{activeSection}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Date:</span>
                  <span className="font-semibold">{selectedRollCallDate}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Total Absent:</span>
                  <span className="font-bold text-rose-600">{finalizedResultCount.absent} students</span>
                </div>
              </div>

              <button
                onClick={() => setFinalizedSuccess(false)}
                className="w-full py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Back to Dashboard
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
