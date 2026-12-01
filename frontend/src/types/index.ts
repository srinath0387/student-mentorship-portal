export type UserRole = 'student' | 'faculty' | 'admin' | 'hod' | 'parent' | 'coordinator' | 'director' | 'principal' | 'management' | 'program_chair' | 'alumni';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  rollNumber?: string;
  department: string;
  isSuperAdmin?: boolean;
  isLateralEntry?: boolean;
  photo_url?: string;
}

export interface StudentProfile {
  roll_number: string;
  name: string;
  email: string;
  year: '1st Year' | '2nd Year' | '3rd Year' | '4th Year';
  phone?: string;
  parent_phone?: string;
  address?: string;
  native_place?: string;
  department: string;
  batch: string;
  section: string;
  hostel_day_scholar: 'Hostel' | 'Day Scholar';
  driving_license: boolean;
  passport: boolean;
  relocation_willingness: boolean;
  family_business?: string;
  financial_background?: string;
  faculty_mentor_id?: string;
  mentor_name?: string;
  mentor_email?: string;
  mentor_department?: string;
  photo_url?: string;
  resume_url?: string;
  linkedin_url?: string;
  linkedin_updated?: string;
  admission_id?: string;
  dob?: string;
  personal_mobile?: string;
  personal_email?: string;
  username?: string;
  migration_stage?: number;
  is_first_year_setup_complete?: boolean;
}

export interface FresherStudent {
  roll_number: string;
  admission_id?: string;
  name: string;
  email: string;
  dob?: string;
  personal_mobile?: string;
  personal_email?: string;
  department: string;
  section: string;
  batch: string;
  username?: string;
  migration_stage: number;
  is_first_year_setup_complete: boolean;
  attendance_pct: number;
  total_subjects_enrolled: number;
  created_at: string;
}

export interface FresherStats {
  totalFreshers: number;
  stage0AdmissionCount: number;
  stage1EmailLinkedCount: number;
  activeClassInchargesCount: number;
  totalFirstYearSections: number;
}

export interface ClassIncharge {
  id: string;
  semester_label: '1-1' | '1-2';
  department: string;
  section: string;
  faculty_email: string;
  faculty_name: string;
  assigned_by: string;
  created_at: string;
}

export interface ClassInchargeAnalytics {
  semester: string;
  department: string;
  section: string;
  totalStudents: number;
  totalSubjects: number;
  sectionAverage: number;
  subjects: {
    id: string;
    subject_name: string;
    subject_type: 'Theory' | 'Lab';
    faculty_name: string;
    faculty_email: string;
    department: string;
    section: string;
  }[];
  students: {
    roll_number: string;
    name: string;
    email: string;
    admission_id: string;
    total_held: number;
    total_attended: number;
    overall_percentage: number;
    subjects: Record<string, { held: number; attended: number; percentage: number }>;
  }[];
  lowAttendanceCount: number;
  lowAttendanceStudents: any[];
}

export interface AcademicRecord {
  id?: string;
  semester: number;
  semester_gpa: number;
  backlogs?: number;
  programming_grade?: string;
  attendance_pct?: number | null;
  theory_grade?: string;
  remarks?: string;
}

export interface CodingProfile {
  id?: string;
  platform:
    | 'GitHub'
    | 'LeetCode'
    | 'GeeksforGeeks'
    | 'HackerRank'
    | 'Codeforces'
    | 'CodeChef'
    | 'Kaggle'
    | 'StackOverflow'
    | 'GSoC-LFX'
    | 'EduSkills';
  handle: string;
  streak: number;
  repositories_count: number;
  commits_count: number;
  prs_merged: number;
  score_rating: number;
  easy_count?: number;
  medium_count?: number;
  hard_count?: number;
  contest_rating?: number;
  followers_count?: number;
  stars_count?: number;
  top_language?: string;
  last_synced?: string;
}

export interface TechSkill {
  id?: string;
  skill_category: string;
  specific_tool: string;
  self_rating: number;
  verified: boolean;
}

export interface Certification {
  id?: string;
  provider: string;
  title: string;
  date_completed?: string;
  certificate_file_url?: string;
  suggested?: boolean;
}

export interface SoftSkill {
  id?: string;
  skill: 'Leadership' | 'Communication' | 'Teamwork' | 'Time Management' | 'Public Speaking' | 'Learning Ability' | 'Professionalism';
  rating: number;
  rated_by: 'self' | 'faculty';
}

export interface Extracurricular {
  id?: string;
  category: 'Sport' | 'Music' | 'Dance' | 'Photography' | 'Art' | 'Writing' | 'Content Creation' | 'Other';
  description: string;
  level: 'college' | 'state' | 'national' | 'international';
}

export interface Achievement {
  id?: string;
  type: 'Achievement' | 'Failure-Learning' | 'Challenge Overcome' | 'Hackathon' | 'Conference' | 'Meetup' | 'Capstone Project' | 'Startup' | 'Industry Project' | 'Department Event' | 'Club';
  title: string;
  description: string;
  achievement_date?: string;
  organization?: string;
}

export interface PlacementProfile {
  student_id: string;
  placement_category: string;
  preferred_career: string;
  dream_company: string[];
  employability_score: number;
  skill_gap?: string[];
  suggested_certifications?: string[];
  higher_studies_interest: boolean;
  overall_potential?: number;
  research_potential?: number;
  need_from_department?: string;
}

export interface ScoreBreakdown {
  // 1000-XP RPG System
  overallScore: number;          // max 1000
  codingScore: number;           // max 350
  githubScore: number;           // max 200
  academicsScore: number;        // max 250
  certsScore: number;            // max 200
  clubsScore?: number;           // bonus, max 100
  levelNumber: number;           // 1-10
  levelTitle: string;
  badge: string;
  nextLevelXp: number;
  progressPercentage: number;
  codingBreakdown?: { easy: number; medium: number; hard: number; contestRating: number; streak: number };
  githubBreakdown?: { langScore: number; repoScore: number; socialScore: number; topLanguage?: string };
  academicsBreakdown?: { cgpaScore: number; attendanceScore: number };
  certsBreakdown?: { totalCerts: number; verifiedBonus: number };
  quests?: string[];
  feedback: string[];
  // Legacy compat fields
  techSkillsScore?: number;
  softSkillsScore?: number;
  achievementsScore?: number;
}

export interface LeaderboardEntry {
  rank: number;
  studentId: string;
  name: string;
  section: string;
  year: string;
  department: string;
  mentorEmail?: string;
  overallScore: number;
  codingScore: number;
  githubScore: number;
  academicsScore: number;
  certsScore: number;
  clubsScore?: number;
  levelNumber: number;
  levelTitle: string;
  badge: string;
  computedAt?: string;
}

// ── Faculty Profile Types ──────────────────────────────────────────────────
export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'O+' | 'O-' | 'AB+' | 'AB-';
export type FacultyDesignation = 'Assistant Professor' | 'Associate Professor' | 'Professor';
export type ActivityType = 'Conference' | 'Workshop' | 'FDP';
export type ActivityLevel = 'International' | 'National' | 'State';
export type PublicationCategory = 'SCI' | 'SCOPUS' | 'WoS' | 'Patent' | 'Unclassified';

export interface FacultyPersonalDetails {
  faculty_id: string;
  name: string;
  email: string;
  department: string;
  phone?: string;
  blood_group?: BloodGroup;
  linkedin_url?: string;
  scopus_id?: string;
  orcid_id?: string;
  research_metrics?: { citations: number; h_index: number; i10_index: number; works: number; source: string; updated_at: string };
  photo_url?: string;
  joining_date?: string; // YYYY-MM-DD
  prior_experience_years?: number;
  prior_experience_months?: number;
  designation?: FacultyDesignation;
  designation_locked?: boolean;
}

export interface FacultyEducation {
  highest_qualification?: string;
  university?: string;
  year_of_passing?: number;
  specialization?: string;
}

export interface FacultyCertificationRecord {
  id: string;
  title: string;
  issuing_body: string;
  completion_date: string; // YYYY-MM-DD
  academic_year: string;  // e.g. "2024–25"
  certificate_file_url?: string;
  created_at?: string;
}

export interface FacultyActivityRecord {
  id: string;
  title: string;
  type: ActivityType;
  role_type?: 'Attended' | 'Organized';
  organizer: string;
  date: string; // YYYY-MM-DD
  from_date?: string; // YYYY-MM-DD
  to_date?: string; // YYYY-MM-DD
  no_of_days?: number;
  level: ActivityLevel;
  academic_year: string; // e.g. "2024–25"
  document_url?: string;
  file_name?: string;
}

export interface FacultyPublicationRecord {
  id: string;
  category: PublicationCategory;
  title: string;
  journal_name: string;
  year: number;
  doi_link?: string;
  co_authors?: string;
  document_url?: string;
  needs_review?: boolean;
  // Patent-specific fields
  inventor_position?: string;
  application_number?: string;
  patent_status?: 'Published' | 'Granted';
  patent_date?: string;
  affiliation_institute?: string;
  /** Times cited (Crossref), refreshed on import / “Update citations” */
  citations?: number;
  source?: 'orcid' | 'manual';
}

export interface FacultyFullProfile {
  personal: FacultyPersonalDetails;
  education: FacultyEducation;
  certifications: FacultyCertificationRecord[];
  activities: FacultyActivityRecord[];
  publications: FacultyPublicationRecord[];
  domains: string[];
  scopus_id?: string;
  orcid_id?: string;
}

// ── Attendance Management Types ─────────────────────────────────────────────
export type SemesterLabel = '1-1' | '1-2' | '2-1' | '2-2' | '3-1' | '3-2' | '4-1' | '4-2';
export type SubjectType = 'Theory' | 'Lab';

export interface TimetableEntry {
  id?: string;
  semester_label: SemesterLabel;
  department: string;
  section: string;
  day_of_week: string;
  period_start: number;
  num_periods: number;
  subject_name: string;
  subject_type: SubjectType;
  faculty_email?: string;
  faculty_name?: string;
  room_no?: string;
  timing_display?: string;
  created_at?: string;
}

export interface SubjectAllotment {
  id: string;
  semester_label: SemesterLabel;
  subject_name: string;
  subject_type: SubjectType;
  section: string;
  faculty_email: string;
  faculty_name: string;
  department: string;
  roster_count?: number;
  sessions_count?: number;
  created_at?: string;
}

export interface SubjectRosterEntry {
  id: string;
  allotment_id: string;
  roll_number: string;
  student_email: string;
  joining_date?: string;
  student_name?: string;
  student_department?: string;
  student_section?: string;
  is_on_od?: boolean;
  od_type?: string;
  od_reason?: string;
}

export interface AttendanceSession {
  id: string;
  allotment_id: string;
  session_date: string; // YYYY-MM-DD
  num_periods: number;
  period_start: number;
  recorded_by: string;
  subject_name?: string;
  subject_type?: SubjectType;
  section?: string;
  semester_label?: SemesterLabel;
  faculty_name?: string;
  total_marked?: number;
  present_count?: number;
  created_at?: string;
}

export interface AttendanceRecordItem {
  roll_number: string;
  is_present: boolean;
  student_name?: string;
}

export interface StudentSubjectAttendance {
  allotment_id: string;
  subject_name: string;
  subject_type: SubjectType;
  semester_label: SemesterLabel;
  faculty_name: string;
  joining_date?: string;
  periods_held: number;
  periods_attended: number;
  percentage: number;
}

export interface StudentAttendanceSummary {
  student: {
    roll_number: string;
    name?: string;
    department?: string;
    batch?: string;
    section?: string;
    year?: string;
  };
  overall_percentage: number;
  total_periods_held: number;
  total_periods_attended: number;
  subjects: StudentSubjectAttendance[];
}

export interface DayPeriodRecord {
  is_present: boolean;
  subject_name: string;
  subject_type: SubjectType;
  period: number;
}

export interface DaywiseAttendanceItem {
  date: string;
  periods: (DayPeriodRecord | null)[];
}

export interface StudentDaywiseAttendanceResponse {
  rollNumber: string;
  fromDate: string;
  toDate: string;
  days: DaywiseAttendanceItem[];
}

export interface SubjectAttendanceStudentSummary {
  roster_id?: string;
  roll_number: string;
  student_name: string;
  section: string;
  joining_date?: string;
  periods_attended: number;
  periods_held: number;
  percentage: number;
}

export interface SubjectAttendanceSummaryResponse {
  allotment: SubjectAllotment;
  total_periods_held: number;
  sessions_count: number;
  total_students: number;
  students: SubjectAttendanceStudentSummary[];
}

export interface StudentYearAttendanceRecord {
  roll_number: string;
  name: string;
  section: string;
  department: string;
  subjects: Record<string, {
    allotment_id: string;
    subject_name: string;
    semester_label: string;
    joining_date?: string;
    periods_held: number;
    periods_attended: number;
    percentage: number;
  }>;
  total_periods_held: number;
  total_periods_attended: number;
  overall_percentage: number;
}

export interface YearAttendanceReportResponse {
  year: string;
  semesters: string[];
  department: string;
  section: string;
  subjects: SubjectAllotment[];
  students: StudentYearAttendanceRecord[];
  generatedAt: string;
}

// ── MODULE 4: Subjects Handled (Results) ────────────────────────────────────
export interface FacultySubjectHandledRecord {
  id: string;
  faculty_email: string;
  year_batch: string; // e.g. 'I B.Tech. II Sem. & 2025'
  section: string;    // e.g. 'A'
  subject: string;    // e.g. 'DS Lab'
  branch: string;     // e.g. 'CSE (DS)'
  registered: number;
  appeared: number;
  failed: number;
  pass_percentage: number;
  highest_marks: number;
  created_at?: string;
}

// ── MODULE 5: Holiday Calendar ──────────────────────────────────────────────
export interface HolidayCalendarEntry {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  type: string;
  created_at?: string;
}

// ── MODULE 5: Faculty Leaves & Adjustments ──────────────────────────────────
export type FacultyLeaveType = 'Casual Leave' | 'Academic Leave' | 'SP CL' | 'Paid Leave';
export type LeaveStatus = 'Pending' | 'Approved' | 'Rejected';
export type ColleagueDutyStatus = 'Pending' | 'Accepted' | 'Rejected';

export interface FacultyLeaveAdjustment {
  id?: string;
  leave_id?: string;
  adjustment_type: 'classwork' | 'exam_duty';
  date: string; // YYYY-MM-DD
  subject_or_duty: string;
  timing_slot: string;
  periods?: string[]; // e.g. ['Period 1', 'Period 2']
  reassigned_faculty_email: string;
  reassigned_faculty_name: string;
  acceptance_status?: ColleagueDutyStatus;
  rejected_reason?: string;
  accepted_at?: string;
  original_faculty_name?: string;
  original_faculty_email?: string;
  department?: string;
  leave_type?: string;
  leave_status?: LeaveStatus;
}

export interface FacultyLeaveRecord {
  id: string;
  faculty_email: string;
  faculty_name: string;
  department: string;
  leave_type: FacultyLeaveType;
  from_date: string;
  to_date: string;
  num_days: number;
  reason: string;
  status: LeaveStatus;
  hod_status?: LeaveStatus;
  hod_remarks?: string;
  approved_by?: string;
  approved_at?: string;
  principal_status?: LeaveStatus;
  principal_remarks?: string;
  principal_approved_by?: string;
  principal_approved_at?: string;
  is_deducted?: boolean;
  created_at: string;
  adjustments?: FacultyLeaveAdjustment[];
}

export interface FacultyLeaveCredit {
  id?: string;
  faculty_email: string;
  faculty_name?: string;
  department?: string;
  year: number;
  casual_leave_quota: number;
  sp_cl_quota: number;
  academic_leave_quota: number;
  paid_leave_quota?: number;
  casual_leave_used?: number;
  sp_cl_used?: number;
  academic_leave_used?: number;
  updated_at?: string;
}

export interface FacultyLeaveCreditLog {
  id: string;
  faculty_email: string;
  leave_type: string;
  old_quota: number;
  new_quota: number;
  change_amount: number;
  reason: string;
  changed_by: string;
  created_at: string;
}

export interface FacultyLeaveSummaryResponse {
  faculty_email: string;
  year: number;
  balances: {
    'Casual Leave': { quota: number; used: number; in_process?: number; remaining: number };
    'Academic Leave': { quota: number; used: number; in_process?: number; remaining: number };
    'SP CL': { quota: number; used: number; in_process?: number; remaining: number };
    'Paid Leave': { quota: number; used: number; in_process?: number; remaining: number };
  };
  leaves: FacultyLeaveRecord[];
}

// ── MODULE 6: Academic Calendar (Semester Start & End Dates) ───────────────
export interface AcademicCalendarEntry {
  id: string;
  academic_year: string;
  semester: SemesterLabel | string;
  start_date: string;
  end_date: string;
  description?: string;
  created_at?: string;
}

// ── MODULE 5: Student Permissions (On-Duty / Leaves) ────────────────────────
export type StudentPermissionType =
  | 'Attending Workshop'
  | 'Conference'
  | 'Industry Visit'
  | 'Hackathon'
  | 'Others';

export interface StudentPermissionRecord {
  id: string;
  roll_number: string;
  student_name: string;
  department: string;
  section: string;
  year: string;
  permission_type: StudentPermissionType;
  from_date: string;
  to_date: string;
  num_days: number;
  reason: string;
  proof_url: string;
  status: LeaveStatus;
  hod_remarks?: string;
  approved_by?: string;
  approved_at?: string;
  created_at: string;
}

// ── MODULE 6: Institutional Oversight Executive Analytics ────────────────────

export interface ExecutiveDepartmentMetrics {
  department: string;
  student_count: number;
  students_by_year: { year1: number; year2: number; year3: number; year4: number };
  faculty_count: number;
  professors: number;
  associate_professors: number;
  assistant_professors: number;
  other_faculty: number;
  doctorates: number;
  doctorate_percentage: number;
  sfr: number;
  sfr_status: 'compliant' | 'warning' | 'critical';
  avg_attendance: number;
  below_75_attendance_count: number;
  total_publications: number;
  publications_by_year: Record<string, number>;
  publications_by_category: {
    journals: number;
    conferences: number;
    book_chapters: number;
    patents: number;
  };
  patents: { filed: number; published: number; granted: number };
  student_certifications: {
    total: number;
    certified_students: number;
    penetration_rate: number;
    aws: number;
    nptel: number;
    azure: number;
    oracle: number;
    gcp: number;
    cisco: number;
    other: number;
  };
  faculty_fdp_count: number;
  mentorship_coverage_rate: number;
  placement_rate: number;
  placed_count: number;
  avg_ctc_lpa: number;
  highest_ctc_lpa: number;
  coding_problems_solved: number;
  higher_studies_count: number;
}

export interface ExecutiveAnomalyAlert {
  id: string;
  level: 'warning' | 'critical' | 'info';
  category: 'SFR' | 'Attendance' | 'Doctorates' | 'Mentorship' | 'FDP';
  department?: string;
  title: string;
  message: string;
  metric: string;
  benchmark: string;
}

export interface ExecutiveMetricsResponse {
  scope: string;
  allowed_departments: string[];
  totals: {
    total_students: number;
    total_faculty: number;
    overall_sfr: number;
    cadre_ratio: string;
    total_professors: number;
    total_associate_professors: number;
    total_assistant_professors: number;
    total_doctorates: number;
    doctorate_percentage: number;
    total_publications: number;
    total_patents: number;
    total_student_certs: number;
    avg_certification_penetration: number;
    total_faculty_fdps: number;
    overall_attendance_rate: number;
    students_at_risk_attendance: number;
    overall_placement_rate: number;
    highest_package_lpa: number;
    avg_package_lpa: number;
    naac_readiness_score: number;
    total_coding_problems: number;
    total_higher_studies: number;
    total_placed_students: number;
  };
  publications_trend: Record<string, number>;
  anomalies: ExecutiveAnomalyAlert[];
  departments: ExecutiveDepartmentMetrics[];
}

export interface OversightFacultyProfile {
  faculty_id: string;
  name: string;
  email: string;
  department: string;
  role: string;
  designation: string;
  phone: string;
  photo_url: string;
  highest_qualification: string;
  specialization: string;
  university: string;
  phd_year: string;
  is_phd: boolean;
  publications_count: number;
  fdps_count: number;
  activities_count: number;
  domains: string[];
}

export interface FacultyByCadreResponse {
  department: string;
  cadre: string;
  total: number;
  faculty: OversightFacultyProfile[];
}

export interface OversightPublication {
  id: string;
  title: string;
  journal_name: string;
  category: string;
  year: number;
  doi_link?: string;
  co_authors?: string;
  document_url?: string;
  citations?: number | null;
  faculty_id?: string;
  faculty_name: string;
  faculty_email: string;
  department: string;
  designation: string;
  photo_url?: string;
}

export interface PublicationsResponse {
  department: string;
  year: string;
  category: string;
  total: number;
  publications: OversightPublication[];
}

export type BroadcastPriority = 'normal' | 'urgent' | 'action_required';
export type BroadcastTargetRole = 'all' | 'students' | 'faculty' | 'mentees';

export interface BroadcastNotification {
  id: string;
  sender_email: string;
  sender_name: string;
  sender_role: string;
  sender_department?: string;
  title: string;
  message: string;
  priority: BroadcastPriority;
  target_role: BroadcastTargetRole;
  target_department?: string;
  target_mentor_id?: string;
  popup_on_login: boolean;
  expires_at?: string;
  created_at: string;
  is_read?: boolean;
  is_popup_dismissed?: boolean;
  popup_dismissed_at?: string;
  read_at?: string;
}

export interface CreateBroadcastPayload {
  title: string;
  message: string;
  priority?: BroadcastPriority;
  target_role?: BroadcastTargetRole;
  target_department?: string;
  popup_on_login?: boolean;
  sender_name?: string;
  expires_at?: string;
}

export interface UnregisteredStudent {
  roll_number: string;
  department: string;
  mentor_id: string;
  mentor_name: string;
  mentor_email: string;
  mentor_department?: string;
  assigned_at?: string;
}


export interface StudentDocument {
  id: number;
  roll_number: string;
  doc_type: 'CSP Project' | 'Major Project' | 'Short-term Internship' | 'Long-term Internship' | 'Assignment';
  semester: string;
  title: string;
  description?: string;
  file_key: string;
  file_name: string;
  file_size_kb?: number;
  verification_status: 'Pending' | 'Verified' | 'Rejected';
  admin_note?: string;
  verified_by?: string;
  verified_at?: string;
  uploaded_at: string;
  updated_at: string;
}

export const STUDENT_DOC_TYPES = [
  'CSP Project',
  'Major Project',
  'Short-term Internship',
  'Long-term Internship',
  'Assignment',
] as const;

export const STUDENT_SEMESTERS = [
  '1st Semester', '2nd Semester', '3rd Semester', '4th Semester',
  '5th Semester', '6th Semester', '7th Semester', '8th Semester',
] as const;

// ── Feature 1: At-Risk Student ────────────────────────────────────────────
export interface AtRiskStudent {
  roll_number: string;
  name: string;
  year: string;
  section: string;
  department: string;
  batch: string;
  avg_cgpa: number;
  attendance_pct: number | null;
  risk_reasons: string[];
  severity: 'high' | 'medium';
  mentor_email: string | null;
}

// ── Feature 4: Mentor Meeting Log ─────────────────────────────────────────
export interface MentorMeeting {
  id: number;
  faculty_id: string;
  faculty_email: string;
  roll_number: string;
  student_name: string | null;
  meeting_date: string;
  topics: string;
  action_items: string | null;
  next_meeting: string | null;
  tag: string;
  created_at: string;
}

export interface MentoringCompliance {
  faculty_email: string;
  faculty_name: string;
  department: string;
  total_meetings: number;
  meetings_this_month: number;
  last_meeting_date: string | null;
  students_met: number;
}

// ── Feature 6: Student Placement Tracker ──────────────────────────────────
export interface StudentPlacement {
  id: number;
  roll_number: string;
  student_name: string | null;
  department: string | null;
  batch: string | null;
  company_name: string;
  role_title: string;
  package_lpa: number | null;
  offer_date: string | null;
  placement_type: 'On-Campus' | 'Off-Campus' | 'CGAP' | 'Internship';
  verified: boolean;
  verified_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlacementSummary {
  department: string;
  total_placed: number;
  verified_placements: number;
  avg_package_lpa: number;
  max_package_lpa: number;
  placement_rate: number;
  by_type: { on_campus: number; off_campus: number; cgap: number; internship: number };
  top_companies: { company_name: string; count: number }[];
}
