import React, { useState, useRef, useEffect, Suspense, lazy } from 'react';
import { OtherYearBanner } from './components/common/AcademicYearPicker';
import { ROLE_THEME_CLASSES } from './lib/pageTheme';
import { HashRouter as Router, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQueryClient, useQuery } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AuthPage } from './features/auth/AuthPage';
import { LandingPage } from './features/auth/LandingPage';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { BouncingDots, PageLoader } from './components/common/BouncingDots';
import { GlobalLoadingDots } from './components/common/GlobalLoadingDots';
import { AlertsAutoEnable } from './components/common/AlertsAutoEnable';
import { Footer } from './components/layout/Footer';
import { api } from './lib/api';
import { ProfilePhotoUploadModal } from './components/common/ProfilePhotoUploadModal';
import { LoginNoticePopupModal } from './components/common/LoginNoticePopupModal';
import { StudentOnboardingPromptModal } from './components/common/StudentOnboardingPromptModal';

// Lazy load feature dashboard pages on-demand for fast initial page load
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage').then(m => ({ default: m.DashboardPage })));
const ProfilePage = lazy(() => import('./features/profile/ProfilePage').then(m => ({ default: m.ProfilePage })));
const FacultyDashboardPage = lazy(() => import('./features/faculty/FacultyDashboardPage').then(m => ({ default: m.FacultyDashboardPage })));
const AdminDashboardPage = lazy(() => import('./features/admin/AdminDashboardPage').then(m => ({ default: m.AdminDashboardPage })));
const HodDashboardPage = lazy(() => import('./features/hod/HodDashboardPage').then(m => ({ default: m.HodDashboardPage })));
const CoordinatorDashboardPage = lazy(() => import('./features/coordinator/CoordinatorDashboardPage').then(m => ({ default: m.CoordinatorDashboardPage || m.default })));
const CodingAnalyticsPage = lazy(() => import('./features/coding/CodingAnalyticsPage').then(m => ({ default: m.CodingAnalyticsPage })));
const PlatformStatsRedirect = lazy(() => import('./features/coding/PlatformStatsRedirect').then(m => ({ default: m.PlatformStatsRedirect })));
const FacultyManagementPage = lazy(() => import('./features/admin/FacultyManagementPage'));
const MyMentorPage = lazy(() => import('./features/mentor/MyMentorPage'));
const AttendancePage = lazy(() => import('./features/attendance/AttendancePage').then(m => ({ default: m.AttendancePage })));
const OversightDashboardPage = lazy(() => import('./features/oversight/OversightDashboardPage'));
const FacultyWorkloadPage = lazy(() => import('./features/attendance/workload/FacultyWorkloadPage').then(m => ({ default: m.FacultyWorkloadPage })));
const AttendanceReportsPage = lazy(() => import('./features/attendance/reports/AttendanceReportsPage').then(m => ({ default: m.AttendanceReportsPage })));
const DocumentsManagementPage = lazy(() => import('./features/documents/DocumentsManagementPage').then(m => ({ default: m.DocumentsManagementPage })));
const ExamPlannerPage = lazy(() => import('./features/exams/ExamPlannerPage'));
const DutiesPage = lazy(() => import('./features/duties/DutiesPage'));
const MyOfficeOrdersPage = lazy(() => import('./features/duties/MyOfficeOrdersPage'));
const ClubsPage = lazy(() => import('./features/clubs/ClubsPage'));
const NotificationsPage = lazy(() => import('./features/notifications/NotificationsPage'));
const LessonPlansPage = lazy(() => import('./features/lessonplans/LessonPlansPage'));
const StudentDirectoryPage = lazy(() => import('./features/students/StudentDirectoryPage'));
const ExecPlansPage = lazy(() => import('./features/lessonplans/ExecPlansPage'));
const QualityOverviewPage = lazy(() => import('./features/quality/QualityOverviewPage'));
const ComprehensiveProfilePage = lazy(() => import('./features/compprofile/ComprehensiveProfilePage'));
const CompProfilesDeptPage = lazy(() => import('./features/compprofile/CompProfilesDeptPage'));
const LessonPlanReviewPage = lazy(() => import('./features/lessonplans/LessonPlansPage').then(m => ({ default: m.LessonPlanReviewPage })));
const MeetingsPage = lazy(() => import('./features/meetings/MeetingsPage'));
const ChangePasswordPage = lazy(() => import('./features/account/ChangePasswordPage'));
const EventsPage = lazy(() => import('./features/events/EventsPage'));
const MailPage = lazy(() => import('./features/mail/MailPage'));
const ClubManagePage = lazy(() => import('./features/clubs/ClubManagePage'));
const ClubStudentsPage = lazy(() => import('./features/clubs/ClubStudentsPage'));
const FsManageRoundsPage = lazy(() => import('./features/faculty-selection/ManageRoundsPage'));
const FsRoundWorkspacePage = lazy(() => import('./features/faculty-selection/RoundWorkspacePage'));
const FsStudentSelectionPage = lazy(() => import('./features/faculty-selection/StudentSelectionPage'));
const FsMyAllottedPage = lazy(() => import('./features/faculty-selection/StudentSelectionPage').then(m => ({ default: m.MyAllottedPage })));
const FsFacultyMyStudentsPage = lazy(() => import('./features/faculty-selection/FacultyMyStudentsPage'));
const AlumniPage = lazy(() => import('./features/alumni/AlumniPage'));
const AlumniSelfUpdatePage = lazy(() => import('./features/alumni/AlumniSelfUpdatePage'));
const AlumniLoginPage = lazy(() => import('./features/alumni/AlumniLoginPage'));
const AlumniHomePage = lazy(() => import('./features/alumni/AlumniHomePage'));
const AlumniSessionsPage = lazy(() => import('./features/alumni/AlumniSessionsPage'));
const ObePage = lazy(() => import('./features/obe/ObePage'));
const AccreditationPage = lazy(() => import('./features/accreditation/AccreditationPage'));
const AppraisalPage = lazy(() => import('./features/appraisal/AppraisalPage'));
const PlacementDrivesPage = lazy(() => import('./features/placement/PlacementDrivesPage'));
const FeedbackPage = lazy(() => import('./features/feedback/FeedbackPage'));
const MonthlyReportPage = lazy(() => import('./features/reports/MonthlyReportPage'));
const RiskAlertsPage = lazy(() => import('./features/risk/RiskAlertsPage'));
const AttendanceControlPage = lazy(() => import('./features/attendance/admin/AttendanceControlPage'));
const FacultyApiPage = lazy(() => import('./features/faculty/FacultyApiPage').then(m => ({ default: m.FacultyApiPage })));
const AcademicDutiesPage = lazy(() => import('./features/academic-duties/AcademicDutiesPage'));
const MyDutiesPage = lazy(() => import('./features/academic-duties/MyDutiesPage'));
const ResumeBuilderPage = lazy(() => import('./features/resume/ResumeBuilderPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 2 * 60 * 1000, // 2 minutes cache to avoid redundant API/Lambda calls on tab switching
      refetchOnMount: false,
      retry: 1,
    },
  },
});

/**
 * CacheClearer — watches user identity and clears ALL React Query cache
 * whenever the logged-in user changes (login, logout, or role switch).
 * This prevents data from one role (HOD / Admin / Student) leaking into
 * another role's view after a session change.
 */
const CacheClearer: React.FC = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const prevUserIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const currentId = user?.id;
    if (prevUserIdRef.current !== currentId) {
      // User changed — nuke stale cache immediately
      qc.clear();
      prevUserIdRef.current = currentId;
    }
  }, [user?.id, qc]);

  return null;
};

const RoleDashboardRedirect: React.FC = () => {
  const { role } = useAuth();
  if (['director', 'principal', 'management', 'program_chair'].includes(role || '')) {
    return <Navigate to="/oversight/dashboard" replace />;
  }
  if (role === 'coordinator') {
    return <Navigate to="/coordinator/dashboard" replace />;
  }
  if (role === 'admin') {
    return <Navigate to="/admin/dashboard" replace />;
  }
  if (role === 'faculty') {
    return <Navigate to="/faculty/dashboard" replace />;
  }
  if (role === 'hod') {
    return <Navigate to="/hod/dashboard" replace />;
  }
  if (role === 'alumni') {
    return <Navigate to="/alumni/home" replace />;
  }
  return <DashboardPage />;
};

const RootRedirect: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="flex justify-center mb-3"><BouncingDots size="lg" className="text-brand-primary" /></div>
          <p className="text-sm text-textSecondary font-medium">Loading…</p>
        </div>
      </div>
    );
  }
  if (isAuthenticated) {
    return <RoleDashboardRedirect />;
  }
  return <LandingPage />;
};

/**
 * ProtectedRoute — Redirects users who don't have the required role.
 * Authenticated users with the wrong role are sent to their own dashboard,
 * not shown a blank/error page.
 */
const ProtectedRoute: React.FC<{ allowedRoles: string[] }> = ({ allowedRoles }) => {
  const { isAuthenticated, isLoading, role } = useAuth();
  if (isLoading) return <PageLoader />;
  if (!isAuthenticated) return <Navigate to="/" replace />;
  if (role && !allowedRoles.includes(role)) {
    // Send the user to their own role's dashboard
    if (['director', 'principal', 'management', 'program_chair'].includes(role)) return <Navigate to="/oversight/dashboard" replace />;
    if (role === 'admin') return <Navigate to="/admin/dashboard" replace />;
    if (role === 'hod') return <Navigate to="/hod/dashboard" replace />;
    if (role === 'coordinator') return <Navigate to="/coordinator/dashboard" replace />;
    if (role === 'faculty') return <Navigate to="/faculty/dashboard" replace />;
    return <Navigate to="/dashboard" replace />;
  }
  return <Outlet />;
};

const MainLayout: React.FC = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);  // mobile overlay
  const [collapsed, setCollapsed] = useState(true);            // desktop icon-rail — starts collapsed after login; toggle in TopBar expands it
  const { user, role, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const queryClient = useQueryClient();
  const [photoModalDismissed, setPhotoModalDismissed] = useState(false);
  const [popupNoticesDismissed, setPopupNoticesDismissed] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(() => {
    return sessionStorage.getItem('advitiyans_onboarding_dismissed') === 'true';
  });

  // Pending Login Notice Popups check
  const { data: pendingNotices = [] } = useQuery({
    queryKey: ['pendingPopupNotifications', user?.id || user?.email],
    queryFn: () => (isAuthenticated ? api.getPendingPopupNotifications().catch(() => []) : Promise.resolve([])),
    enabled: Boolean(isAuthenticated),
    staleTime: 60 * 1000,
  });

  const handleDismissNotice = async (noticeId: string) => {
    try {
      await api.dismissPopupNotification(noticeId);
      queryClient.invalidateQueries({ queryKey: ['pendingPopupNotifications'] });
      queryClient.invalidateQueries({ queryKey: ['myNotifications'] });
    } catch (e) {
      console.warn('Failed to dismiss notice popup:', e);
    }
  };

  // Student profile check for photo
  const studentRoll = user?.rollNumber ? user.rollNumber.toUpperCase().trim() : '';
  const { data: studentProfile, isFetched: studentPhotoFetched } = useQuery({
    queryKey: ['studentProfileForPhoto', studentRoll],
    queryFn: () => (studentRoll ? api.getStudentProfile(studentRoll) : Promise.resolve(null)),
    enabled: Boolean(isAuthenticated && role === 'student' && studentRoll),
    staleTime: 60 * 1000,
  });

  // Faculty profile check for photo
  const facultyEmail = user?.email ? user.email.toLowerCase().trim() : '';
  const isFacultyRole = ['faculty', 'coordinator', 'mentor', 'hod'].includes(role || '');
  const { data: facultyProfile, isFetched: facultyPhotoFetched } = useQuery({
    queryKey: ['facultyProfileForPhoto', facultyEmail],
    queryFn: () => (facultyEmail ? api.getFacultyFullProfile(facultyEmail) : Promise.resolve(null)),
    enabled: Boolean(isAuthenticated && isFacultyRole && facultyEmail),
    staleTime: 60 * 1000,
  });

  // Check if profile photo is missing — only AFTER the query has actually fetched fresh data
  const hasStudentPhoto = Boolean(studentProfile?.photo_url && studentProfile.photo_url.trim().length > 0);
  const hasFacultyPhoto = Boolean(
    (facultyProfile?.personal?.photo_url && facultyProfile.personal.photo_url.trim().length > 0) ||
    (facultyProfile?.photo_url && facultyProfile.photo_url.trim().length > 0)
  );

  const shouldPromptStudent = Boolean(role === 'student' && studentPhotoFetched && studentProfile && !hasStudentPhoto);
  const shouldPromptFaculty = Boolean(isFacultyRole && facultyPhotoFetched && facultyProfile && !hasFacultyPhoto);
  const isPhotoRequired = (shouldPromptStudent || shouldPromptFaculty) && !photoModalDismissed;

  // Check if student is missing Parent Phone OR Faculty Mentor
  const isStudentMissingOnboarding = Boolean(
    role === 'student' &&
    studentProfile &&
    (!studentProfile.parent_phone || !studentProfile.faculty_mentor_id)
  );
  const isStudentOnboardingRequired = isStudentMissingOnboarding && !onboardingDismissed && !isPhotoRequired;

  const handleDismissOnboarding = () => {
    setOnboardingDismissed(true);
    sessionStorage.setItem('advitiyans_onboarding_dismissed', 'true');
  };

  // Scroll the main content area to the top whenever the route or tab changes.
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [location.pathname, location.search]);

  // ── Role-based colour theme — swap CSS class on <html> ──
  useEffect(() => {
    const html = document.documentElement;
    // Remove any previous role / landing theme
    html.classList.remove(...ROLE_THEME_CLASSES, 'theme-landing');
    if (role === 'hod') html.classList.add('theme-hod');
    else if (role === 'faculty') html.classList.add('theme-faculty');
    else if (role === 'admin') html.classList.add('theme-admin');
    else if (role === 'coordinator') html.classList.add('theme-coordinator');
    else if (role === 'parent') html.classList.add('theme-parent');
    else if (['director', 'principal', 'management', 'program_chair'].includes(role || '')) html.classList.add('theme-oversight');
    else html.classList.add('theme-student'); // default for student + guests
    // On logout this layout unmounts — remove the role colour so it doesn't leak onto the landing page
    return () => html.classList.remove(...ROLE_THEME_CLASSES);
  }, [role]);

  // Auth guard: redirect to root if not authenticated
  if (!isLoading && !isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        collapsed={collapsed}
      />
      <div
        className={[
          'flex-1 flex flex-col min-w-0 transition-all duration-200 print:!pl-0',
          collapsed ? 'lg:pl-14' : 'lg:pl-[220px]',
        ].join(' ')}
      >
        <TopBar
          onMenuToggle={() => {
            // Use matchMedia — same breakpoint as Tailwind's lg: (min-width: 1024px)
            if (window.matchMedia('(min-width: 1024px)').matches) {
              setCollapsed((c) => !c);
            } else {
              setIsSidebarOpen((o) => !o);
            }
          }}
        />
        <main ref={mainRef} className="flex-1 overflow-y-auto p-4 md:p-8 print:overflow-visible print:p-0">
          <div className="max-w-7xl w-full mx-auto">
            <OtherYearBanner />
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
        <Footer />
      </div>

      <GlobalLoadingDots />
      {/* One-tap "turn on alerts" (or silent reconnect) — waits until other login pop-ups are done */}
      {!isPhotoRequired && !isStudentOnboardingRequired && (popupNoticesDismissed || pendingNotices.length === 0) && (
        <AlertsAutoEnable userKey={`${role}:${role === 'student' || role === 'parent' ? (user?.rollNumber || '') : (user?.email || '')}`} />
      )}

      {/* Mandatory / Enforced Profile Photo Upload on Login */}
      {isPhotoRequired && (
        <ProfilePhotoUploadModal
          isOpen={true}
          isEnforced={true}
          role={role === 'student' ? 'student' : 'faculty'}
          userId={role === 'student' ? (user?.rollNumber || '') : (user?.email || '')}
          userName={user?.name || ''}
          currentPhotoUrl={role === 'student' ? studentProfile?.photo_url : facultyProfile?.personal?.photo_url}
          onClose={() => setPhotoModalDismissed(true)}
          onSuccess={() => setPhotoModalDismissed(true)}
        />
      )}

      {/* Priority Login Notice Pop-up from HOD, Principal, Mentor, or Admin */}
      {!popupNoticesDismissed && pendingNotices.length > 0 && (
        <LoginNoticePopupModal
          notices={pendingNotices}
          onDismissNotice={handleDismissNotice}
          onClose={() => setPopupNoticesDismissed(true)}
        />
      )}

      {/* Mandatory / Prompt Student Onboarding Modal (Parent Phone & Department Mentor) */}
      {isStudentOnboardingRequired && studentProfile && (
        <StudentOnboardingPromptModal
          student={studentProfile}
          isOpen={true}
          onClose={handleDismissOnboarding}
          onSuccess={handleDismissOnboarding}
        />
      )}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
        {/* Clears React Query cache on every user/role change — prevents HOD data leaking into student view */}
        <CacheClearer />
        <Router>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/landing" element={<LandingPage />} />
            <Route path="/alumni-update/:token" element={<Suspense fallback={null}><AlumniSelfUpdatePage /></Suspense>} />
            <Route path="/alumni-login" element={<Suspense fallback={null}><AlumniLoginPage /></Suspense>} />
            <Route path="/login" element={<AuthPage />} />
            <Route path="/login/:role" element={<AuthPage />} />
            <Route path="/student-login" element={<AuthPage />} />
            <Route path="/faculty-login" element={<AuthPage />} />
            <Route path="/coordinator-login" element={<AuthPage />} />
            <Route path="/hod-login" element={<AuthPage />} />
            <Route path="/admin-login" element={<AuthPage />} />
            <Route path="/parent-login" element={<AuthPage />} />
            <Route path="/oversight-login" element={<AuthPage />} />
            <Route path="/director-login" element={<AuthPage />} />
            <Route path="/principal-login" element={<AuthPage />} />
            <Route path="/management-login" element={<AuthPage />} />
            <Route path="/program-chair-login" element={<AuthPage />} />
            <Route element={<MainLayout />}>
              <Route path="/dashboard" element={<RoleDashboardRedirect />} />
              <Route element={<ProtectedRoute allowedRoles={['alumni']} />}>
                <Route path="/alumni/home" element={<AlumniHomePage />} />
              </Route>
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/profile/coding-profiles/:platform" element={<PlatformStatsRedirect />} />
              <Route path="/program-stats/:platform" element={<PlatformStatsRedirect />} />
              <Route path="/mentor" element={<MyMentorPage />} />
              <Route path="/coding-analytics" element={<CodingAnalyticsPage />} />
              <Route path="/attendance" element={<AttendancePage />} />
              <Route element={<ProtectedRoute allowedRoles={['faculty', 'hod', 'admin', 'coordinator', 'director', 'principal', 'management', 'program_chair']} />}>
                <Route path="/risk" element={<RiskAlertsPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['student', 'faculty', 'hod', 'admin', 'director', 'principal', 'management', 'program_chair']} />}>
                <Route path="/feedback" element={<FeedbackPage />} />
                <Route path="/placement/drives" element={<PlacementDrivesPage />} />
                <Route path="/appraisal" element={<AppraisalPage />} />
                <Route path="/obe" element={<ObePage />} />
                <Route path="/exams" element={<ExamPlannerPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['hod', 'admin', 'director', 'principal', 'management', 'program_chair']} />}>
                <Route path="/reports/monthly" element={<MonthlyReportPage />} />
                <Route path="/accreditation" element={<AccreditationPage />} />
                <Route path="/alumni" element={<AlumniPage />} />
              </Route>
              <Route path="/attendance/workload" element={<FacultyWorkloadPage />} />
              <Route path="/attendance/reports" element={<AttendanceReportsPage />} />
              <Route path="/documents" element={<DocumentsManagementPage />} />
              <Route path="/resume-builder" element={<ResumeBuilderPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />

              {/* Faculty API leaderboard — HOD & Admin only */}
              <Route element={<ProtectedRoute allowedRoles={['hod', 'admin', 'director', 'principal', 'management', 'program_chair']} />}>
                <Route path="/faculty/api" element={<FacultyApiPage />} />
                <Route path="/academic-duties" element={<AcademicDutiesPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['faculty', 'hod', 'admin', 'coordinator', 'director', 'principal']} />}>
                <Route path="/my-duties" element={<MyDutiesPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['principal', 'director', 'management', 'program_chair', 'admin', 'hod']} />}>
                <Route path="/duties" element={<DutiesPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['faculty', 'hod', 'coordinator', 'admin', 'principal', 'director']} />}>
                <Route path="/office-orders" element={<MyOfficeOrdersPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['faculty', 'hod', 'coordinator', 'admin']} />}>
                <Route path="/lesson-plans" element={<LessonPlansPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['admin', 'hod', 'coordinator', 'principal', 'director', 'management', 'program_chair']} />}>
                <Route path="/account/password" element={<ChangePasswordPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['hod', 'admin', 'principal', 'director', 'management', 'program_chair']} />}>
                <Route path="/lesson-plans/review" element={<LessonPlanReviewPage />} />
                <Route path="/lesson-plans/execution" element={<ExecPlansPage />} />
                <Route path="/quality/overview" element={<QualityOverviewPage />} />
                <Route path="/students/directory" element={<StudentDirectoryPage />} />
                <Route path="/faculty-profile/department" element={<CompProfilesDeptPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['faculty', 'hod', 'coordinator', 'admin', 'principal', 'director', 'management', 'program_chair']} />}>
                <Route path="/meetings" element={<MeetingsPage />} />
                <Route path="/faculty-profile/comprehensive" element={<ComprehensiveProfilePage />} />
                <Route path="/events" element={<EventsPage />} />
                <Route path="/alumni-sessions" element={<AlumniSessionsPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['hod', 'admin', 'principal', 'director']} />}>
                <Route path="/mail" element={<MailPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['student']} />}>
                <Route path="/clubs" element={<ClubsPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                <Route path="/clubs/manage" element={<ClubManagePage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['admin', 'hod', 'faculty', 'coordinator', 'principal', 'director', 'management', 'program_chair']} />}>
                <Route path="/clubs/students" element={<ClubStudentsPage />} />
              </Route>

              {/* Faculty Selection */}
              <Route element={<ProtectedRoute allowedRoles={['admin', 'hod']} />}>
                <Route path="/faculty-selection/manage" element={<FsManageRoundsPage />} />
                <Route path="/faculty-selection/manage/:roundId" element={<FsRoundWorkspacePage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['student']} />}>
                <Route path="/faculty-selection" element={<FsStudentSelectionPage />} />
                <Route path="/faculty-selection/allotted" element={<FsMyAllottedPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['faculty', 'hod']} />}>
                <Route path="/faculty-selection/my-students" element={<FsFacultyMyStudentsPage />} />
              </Route>

              {/* Oversight (View-Only) routes */}
              <Route element={<ProtectedRoute allowedRoles={['director', 'principal', 'management', 'program_chair', 'admin', 'hod']} />}>
                <Route path="/oversight/dashboard" element={<OversightDashboardPage />} />
              </Route>

              {/* Faculty-only routes */}
              <Route element={<ProtectedRoute allowedRoles={['faculty', 'hod', 'admin']} />}>
                <Route path="/faculty/dashboard" element={<FacultyDashboardPage />} />
              </Route>

              {/* Coordinator-only routes */}
              <Route element={<ProtectedRoute allowedRoles={['coordinator', 'admin']} />}>
                <Route path="/coordinator/dashboard" element={<CoordinatorDashboardPage />} />
              </Route>

              {/* HOD-only routes */}
              <Route element={<ProtectedRoute allowedRoles={['hod', 'admin']} />}>
                <Route path="/hod/dashboard" element={<HodDashboardPage />} />
                <Route path="/admin/attendance" element={<AttendanceControlPage />} />
              </Route>

              {/* Faculty Directory & Management: Admin, HOD, Coordinator & Oversight Roles */}
              <Route element={<ProtectedRoute allowedRoles={['admin', 'hod', 'coordinator', 'director', 'principal', 'management', 'program_chair']} />}>
                <Route path="/admin/faculty" element={<FacultyManagementPage />} />
              </Route>

              {/* Admin & Oversight Dashboard routes */}
              <Route element={<ProtectedRoute allowedRoles={['admin', 'director', 'principal', 'management', 'program_chair']} />}>
                <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
              </Route>

            </Route>
            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </Router>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
