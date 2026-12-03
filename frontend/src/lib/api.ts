import {
  StudentProfile,
  AcademicRecord,
  CodingProfile,
  TechSkill,
  Certification,
  SoftSkill,
  Achievement,
  PlacementProfile,
  ScoreBreakdown,
  LeaderboardEntry,
  BroadcastNotification,
  CreateBroadcastPayload,
  UnregisteredStudent,
} from '../types';

/**
 * Phase 5: fetchWithAuth and API_BASE_URL now live in lib/apiClient.ts.
 * Imported here so the api object below continues to work unchanged.
 * All components that import from 'lib/api.ts' are unaffected.
 */
import { fetchWithAuth, API_BASE_URL } from './apiClient';
export { API_BASE_URL };




/** After a password change the server signs out every older session and returns a fresh one for this tab. */
export function storeSessionToken(token?: string | null) {
  if (token) { try { sessionStorage.setItem('advitiyans_jwt_token', token); } catch { /* ignore */ } }
}

export const api = {
  // Auth Availability
  checkAvailability: async (type: 'email' | 'regNo', value: string) => {
    return fetchWithAuth(`/auth/check-availability?type=${type}&value=${encodeURIComponent(value)}`);
  },

  // My Mentor — student/parent facing: returns assigned mentor details + faculty remarks
  getMyMentor: async (rollNumber?: string): Promise<{
    assigned: boolean;
    faculty_id?: string;
    name?: string;
    email?: string | null;
    department?: string;
    role?: string;
    remarks?: string | null;
  }> => {
    const query = rollNumber ? `?rollNumber=${encodeURIComponent(rollNumber)}` : '';
    return fetchWithAuth(`/student/mentor${query}`);
  },

  // Single-Session Enforcement
  // Called immediately after login to register the session token with the backend.
  // This overwrites any existing session for this email, kicking out other devices.
  registerSession: async (email: string, sessionToken: string, role: string): Promise<{ success: boolean }> => {
    try {
      return await fetchWithAuth('/auth/session', {
        method: 'POST',
        body: JSON.stringify({ email, session_token: sessionToken, role }),
      });
    } catch {
      return { success: false };
    }
  },

  // Check whether this session_token is still the active session for the given email.
  // Returns { valid: true } if OK, { valid: false, reason: string } if superseded/expired.
  validateSession: async (email: string, sessionToken: string): Promise<{ valid: boolean; reason?: string }> => {
    try {
      const res = await fetch(
        `${API_BASE_URL}/auth/validate-session?email=${encodeURIComponent(email)}&session_token=${encodeURIComponent(sessionToken)}`
      );
      if (!res.ok) return { valid: true }; // network errors: be lenient, don't kick out
      return await res.json();
    } catch {
      return { valid: true }; // network errors: be lenient, don't kick out
    }
  },
  // Admin, HOD, Coordinator & Oversight Login — credentials validated server-side (never stored in frontend)
  adminLogin: async (email: string, password: string, department?: string): Promise<{ valid: boolean; role?: string; isSuperAdmin?: boolean; department?: string; name?: string; email?: string; faculty_id?: string; error?: string; token?: string }> => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000); // 8s max
      const res = await fetch(`${API_BASE_URL}/auth/admin-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, department }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      return await res.json();
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { valid: false, error: 'Login timed out. Please try again — Lambda may be warming up.' };
      }
      return { valid: false, error: 'Could not reach authentication server. Please check your connection.' };
    }
  },


  // Faculty/HOD Registration Key Validation (SEC-01 fix: validated server-side)
  validateFacultyKey: async (securityKey: string): Promise<{ valid: boolean; error?: string }> => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/validate-faculty-key`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ securityKey }),
      });
      return await res.json();
    } catch {
      return { valid: false, error: 'Could not reach the server. Please try again.' };
    }
  },

  getAllStudents: async (params?: { department?: string; batch?: string; section?: string; search?: string }): Promise<StudentProfile[]> => {
    const cleanParams: Record<string, string> = {};
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '' && val !== 'All' && val !== '*') {
          cleanParams[key] = val;
        }
      });
    }

    // Safe page size — 200 rows per request to avoid Lambda 6MB response limit.
    // At limit=1000, a full institute load (1500+ students with coding profiles) exceeds 6MB → 500 error → UI shows 0.
    const pageSize = 200;

    // Global query (no dept/search/section/batch filter) — paginate sequentially with safe page size
    const isGlobalQuery = (!cleanParams.department || cleanParams.department === 'All') && !cleanParams.search && !cleanParams.section && !cleanParams.batch;
    if (isGlobalQuery) {
      try {
        const allResults: StudentProfile[] = [];
        let offset = 0;
        while (true) {
          const page: StudentProfile[] = await fetchWithAuth(`/students?limit=${pageSize}&offset=${offset}`).catch(() => []);
          if (!Array.isArray(page) || page.length === 0) break;
          allResults.push(...page);
          if (page.length < pageSize) break;
          offset += pageSize;
          if (offset > 10000) break; // safety cap
        }
        return allResults;
      } catch (err) {
        console.warn('[getAllStudents] Global chunked query notice:', err);
        return [];
      }
    }

    // Dept-scoped or filtered query — same safe page size
    const deptPageSize = 200;
    const baseQuery = new URLSearchParams(cleanParams).toString();
    try {
      const firstPage: StudentProfile[] = await fetchWithAuth(`/students?${baseQuery}&limit=${deptPageSize}&offset=0`);
      if (!Array.isArray(firstPage)) return [];
      if (firstPage.length < deptPageSize) return firstPage; // fits in one page
      // Need more pages
      const allResults = [...firstPage];
      let offset = deptPageSize;
      while (true) {
        const nextPage: StudentProfile[] = await fetchWithAuth(
          `/students?${baseQuery}&limit=${deptPageSize}&offset=${offset}`
        ).catch(() => []);
        if (!Array.isArray(nextPage) || nextPage.length === 0) break;
        allResults.push(...nextPage);
        if (nextPage.length < deptPageSize) break;
        offset += deptPageSize;
        if (offset > 10000) break; // safety cap
      }
      return allResults;
    } catch (err) {
      console.warn('[getAllStudents] Dept-scoped chunked query notice:', err);
      return [];
    }
  },

  // Server-side paginated fetch: returns only 1 page (100 students) + total count
  getStudentsPage: async (params?: {
    department?: string; batch?: string; section?: string; search?: string; year?: string;
    page?: number; pageSize?: number;
  }): Promise<{ students: StudentProfile[]; total: number }> => {
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 100;
    const offset = (page - 1) * pageSize;

    const cleanParams: Record<string, string> = {};
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (['page', 'pageSize'].includes(key)) return; // don't send these to backend
        if (val !== undefined && val !== null && val !== '' && val !== 'All' && val !== '*') {
          cleanParams[key] = String(val);
        }
      });
    }

    const qp = new URLSearchParams(cleanParams);
    qp.set('limit', String(pageSize));
    qp.set('offset', String(offset));
    qp.set('include_count', 'true');

    try {
      const res = await fetchWithAuth(`/students?${qp.toString()}`);
      // Backend returns { students: [...], total: N } when include_count=true
      if (res && typeof res === 'object' && 'students' in res) {
        return { students: Array.isArray(res.students) ? res.students : [], total: res.total ?? 0 };
      }
      // Fallback: old backend that returns plain array
      const arr = Array.isArray(res) ? res : [];
      return { students: arr, total: arr.length };
    } catch (err) {
      console.warn('[getStudentsPage] error:', err);
      return { students: [], total: 0 };
    }
  },

    createStudent: async (data: Partial<StudentProfile>): Promise<{ message: string; student: StudentProfile }> => {
    return fetchWithAuth(`/students`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  deleteStudent: async (id: string): Promise<{ message: string }> => {
    return fetchWithAuth(`/students/${id}`, {
      method: 'DELETE',
    });
  },

  bulkDeleteStudents: async (rollNumbers: string[]): Promise<{ deleted: number; message: string }> => {
    return fetchWithAuth('/admin/students/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ roll_numbers: rollNumbers }),
    });
  },

  deleteAllStudents: async (params?: { department?: string }): Promise<{ message: string; deleted?: number }> => {
    const query = params?.department && params.department !== 'All' ? `?department=${encodeURIComponent(params.department)}` : '';
    return fetchWithAuth(`/students${query}`, { method: 'DELETE' });
  },

  getStudentByEmail: async (email: string): Promise<StudentProfile | null> => {
    try {
      return await fetchWithAuth(`/students/by-email/${encodeURIComponent(email)}`);
    } catch {
      return null;
    }
  },

  // Student Profile
  getStudentProfile: async (id: string): Promise<StudentProfile> => {
    return fetchWithAuth(`/students/${id}`);
  },

  // Unified full profile — returns student + all 8 sub-resources in one API call.
  // Replaces 9 separate calls (getStudentProfile + 8 sub-resource fetches) on the profile page.
  // Falls back gracefully: if full-profile endpoint fails, callers can fall back to individual endpoints.
  getStudentFullProfile: async (id: string): Promise<{
    student: StudentProfile;
    academics: AcademicRecord[];
    codingProfiles: CodingProfile[];
    techSkills: TechSkill[];
    certifications: Certification[];
    softSkills: SoftSkill[];
    achievements: Achievement[];
    placement: PlacementProfile | null;
  }> => {
    return fetchWithAuth(`/students/${id}/full-profile`);
  },

  updateStudentProfile: async (id: string, data: Partial<StudentProfile>): Promise<StudentProfile> => {
    return fetchWithAuth(`/students/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // Sub-resources
  getAcademics: async (id: string): Promise<AcademicRecord[]> => {
    return fetchWithAuth(`/students/${id}/academics`);
  },

  saveAcademicRecord: async (id: string, data: AcademicRecord): Promise<AcademicRecord[]> => {
    return fetchWithAuth(`/students/${id}/academics`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getCodingProfiles: async (id: string): Promise<CodingProfile[]> => {
    return fetchWithAuth(`/students/${id}/coding-profiles`);
  },

  saveCodingProfile: async (id: string, data: CodingProfile): Promise<CodingProfile[]> => {
    return fetchWithAuth(`/students/${id}/coding-profiles`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  deleteCodingProfile: async (id: string, platform: string): Promise<CodingProfile[]> => {
    return fetchWithAuth(`/students/${id}/coding-profiles/${encodeURIComponent(platform)}`, {
      method: 'DELETE',
    });
  },

  getLeetCodeStats: async (handle: string): Promise<any> => {
    return fetchWithAuth(`/proxy/leetcode/${encodeURIComponent(handle)}`);
  },

  getTechSkills: async (id: string): Promise<TechSkill[]> => {
    return fetchWithAuth(`/students/${id}/tech-skills`);
  },

  saveTechSkill: async (id: string, data: TechSkill): Promise<TechSkill[]> => {
    return fetchWithAuth(`/students/${id}/tech-skills`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  deleteTechSkill: async (id: string, skillId: string): Promise<TechSkill[]> => {
    return fetchWithAuth(`/students/${id}/tech-skills/${encodeURIComponent(skillId)}`, {
      method: 'DELETE',
    });
  },

  getCertifications: async (id: string): Promise<Certification[]> => {
    return fetchWithAuth(`/students/${id}/certifications`);
  },

  saveCertification: async (id: string, data: Certification): Promise<Certification[]> => {
    return fetchWithAuth(`/students/${id}/certifications`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateCertification: async (id: string, certId: string, data: Certification): Promise<Certification[]> => {
    return fetchWithAuth(`/students/${id}/certifications/${certId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteCertification: async (id: string, certId: string): Promise<Certification[]> => {
    return fetchWithAuth(`/students/${id}/certifications/${certId}`, {
      method: 'DELETE',
    });
  },

  getSoftSkills: async (id: string): Promise<SoftSkill[]> => {
    return fetchWithAuth(`/students/${id}/soft-skills`);
  },

  saveSoftSkill: async (id: string, data: SoftSkill): Promise<SoftSkill[]> => {
    return fetchWithAuth(`/students/${id}/soft-skills`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getAchievements: async (id: string): Promise<Achievement[]> => {
    return fetchWithAuth(`/students/${id}/achievements`);
  },

  saveAchievement: async (id: string, data: Achievement): Promise<Achievement[]> => {
    return fetchWithAuth(`/students/${id}/achievements`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getPlacementProfile: async (id: string): Promise<PlacementProfile> => {
    return fetchWithAuth(`/students/${id}/placement-profile`);
  },

  updatePlacementProfile: async (id: string, data: Partial<PlacementProfile>): Promise<PlacementProfile> => {
    return fetchWithAuth(`/students/${id}/placement-profile`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // Employability Score (1000-XP RPG)
  getEmployabilityScore: async (id: string): Promise<ScoreBreakdown> => {
    return fetchWithAuth(`/students/${id}/employability-score`);
  },

  // Leaderboards
  getFacultyLeaderboard: async (): Promise<LeaderboardEntry[]> => {
    return fetchWithAuth(`/leaderboard/faculty`);
  },
  getHodLeaderboard: async (filters?: { department?: string; year?: string; section?: string; limit?: number }): Promise<LeaderboardEntry[]> => {
    const params = new URLSearchParams();
    if (filters?.department) params.set('department', filters.department);
    if (filters?.year) params.set('year', filters.year);
    if (filters?.section) params.set('section', filters.section);
    if (filters?.limit) params.set('limit', String(filters.limit));
    const qs = params.toString();
    return fetchWithAuth(`/leaderboard/hod${qs ? '?' + qs : ''}`);
  },

  // Upload Presigned URL
  // Student Documents
  getStudentDocuments: async (rollNo: string) => {
    return fetchWithAuth(`/students/${rollNo}/documents`);
  },
  createStudentDocument: async (rollNo: string, data: {
    doc_type: string; semester: string; title: string;
    description?: string; file_key: string; file_name: string; file_size_kb?: number;
  }) => {
    return fetchWithAuth(`/students/${rollNo}/documents`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  updateDocumentStatus: async (rollNo: string, docId: number, status: 'Verified' | 'Rejected', admin_note?: string) => {
    return fetchWithAuth(`/students/${rollNo}/documents/${docId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ verification_status: status, admin_note }),
    });
  },
  getDocumentViewUrl: async (rollNo: string, docId: number): Promise<{ viewUrl: string }> => {
    return fetchWithAuth(`/students/${rollNo}/documents/${docId}/view-url`);
  },
  deleteStudentDocument: async (rollNo: string, docId: number) => {
    return fetchWithAuth(`/students/${rollNo}/documents/${docId}`, { method: 'DELETE' });
  },
  // ── Feature 1: At-Risk Students ──────────────────────────────────────────
  getAtRiskStudents: async (department?: string) => {
    const q = department ? `?department=${encodeURIComponent(department)}` : ``;
    return fetchWithAuth(`/hod/at-risk-students${q}`);
  },

  // ── Feature 4: Mentor Meeting Log ─────────────────────────────────────────
  getMentorMeetings: async (params: { student_id?: string; faculty_email?: string }) => {
    const q = new URLSearchParams();
    if (params.student_id) q.set('student_id', params.student_id);
    if (params.faculty_email) q.set('faculty_email', params.faculty_email);
    return fetchWithAuth(`/mentor-meetings?${q.toString()}`);
  },
  createMentorMeeting: async (data: {
    roll_number: string; student_name?: string; meeting_date: string; topics: string;
    action_items?: string; next_meeting?: string; tag?: string;
  }) => {
    return fetchWithAuth('/mentor-meetings', { method: 'POST', body: JSON.stringify(data) });
  },
  deleteMentorMeeting: async (id: number) => {
    return fetchWithAuth(`/mentor-meetings/${id}`, { method: 'DELETE' });
  },
  getDeptMeetingLogs: async (department?: string): Promise<any[]> => {
    const params = department ? `?department=${encodeURIComponent(department)}` : '';
    return fetchWithAuth(`/mentor-meetings/department${params}`);
  },
  getMentoringCompliance: async (department?: string) => {
    const q = department ? `?department=${encodeURIComponent(department)}` : ``;
    return fetchWithAuth(`/hod/mentoring-compliance${q}`);
  },

  // ── Feature 5: Broadcast Notifications ────────────────────────────────────
  broadcastNotice: async (data: {
    title: string; message: string; target_department?: string; target_year?: string;
    target_roles?: string[]; priority?: string; expires_at?: string;
  }) => {
    return fetchWithAuth('/notices/broadcast', { method: 'POST', body: JSON.stringify(data) });
  },
  getBroadcastNotices: async (department?: string) => {
    const q = department ? `?department=${encodeURIComponent(department)}` : ``;
    return fetchWithAuth(`/notices/broadcast${q}`);
  },

  // ── Feature 6: Student Placement Tracker ──────────────────────────────────
  getStudentPlacements: async (params?: { roll_number?: string; department?: string; verified?: boolean }) => {
    const q = new URLSearchParams();
    if (params?.roll_number) q.set('roll_number', params.roll_number);
    if (params?.department) q.set('department', params.department);
    if (params?.verified) q.set('verified', 'true');
    return fetchWithAuth(`/student-placements?${q.toString()}`);
  },
  createStudentPlacement: async (data: {
    company_name: string; role_title: string; package_lpa?: number; offer_date?: string;
    placement_type?: string; roll_number?: string;
  }) => {
    return fetchWithAuth('/student-placements', { method: 'POST', body: JSON.stringify(data) });
  },
  verifyPlacement: async (id: number) => {
    return fetchWithAuth(`/student-placements/${id}/verify`, { method: 'PATCH', body: JSON.stringify({}) });
  },
  deleteStudentPlacement: async (id: number) => {
    return fetchWithAuth(`/student-placements/${id}`, { method: 'DELETE' });
  },
  getHodPlacementSummary: async (department?: string) => {
    const q = department ? `?department=${encodeURIComponent(department)}` : ``;
    return fetchWithAuth(`/hod/placement-summary${q}`);
  },

  getUploadUrl: async (id: string, fileName: string, uploadType: string) => {
    return fetchWithAuth(`/students/${id}/upload-url?fileName=${encodeURIComponent(fileName)}&uploadType=${uploadType}`);
  },

  // Get View URL for existing files
  getViewUrl: async (id: string, fileKey: string) => {
    return fetchWithAuth(`/students/${id}/view-url?fileKey=${encodeURIComponent(fileKey)}`);
  },

  // Faculty Management
  createFaculty: async (data: { faculty_id: string; name: string; email: string; department: string; role?: string }) => {
    return fetchWithAuth('/faculty', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getFacultyByEmail: async (email: string) => {
    return fetchWithAuth(`/faculty/by-email/${encodeURIComponent(email)}`);
  },

  getDepartmentFaculty: async (department?: string): Promise<any[]> => {
    const q = department ? `?department=${encodeURIComponent(department)}` : '';
    return fetchWithAuth(`/faculty${q}`);
  },

  // Faculty Full Profile (Personal, Education, Certs, Activities, Publications, Domains)
  getFacultyFullProfile: async (email: string): Promise<any> => {
    return fetchWithAuth(`/faculty/full-profile/${encodeURIComponent(email)}`);
  },

  updateFacultyFullProfile: async (email: string, data: any): Promise<any> => {
    return fetchWithAuth(`/faculty/full-profile/${encodeURIComponent(email)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // Parse Conference / FDP Document (Image or PDF)
  /**
   * Upload a faculty profile document straight to S3 (pre-signed PUT).
   * Returns the view URL to show now; the profile stores the S3 key on save.
   */
  uploadFacultyDocument: async (file: File, kind: 'activities' | 'certifications'): Promise<{ viewUrl: string; fileKey: string }> => {
    const contentType = file.type || 'application/octet-stream';
    const q = `fileName=${encodeURIComponent(file.name)}&contentType=${encodeURIComponent(contentType)}&kind=${kind}`;
    const { uploadUrl, viewUrl, fileKey } = await fetchWithAuth(`/faculty/upload-url?${q}`);
    const put = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file });
    if (!put.ok) throw new Error(`Upload failed (HTTP ${put.status})`);
    return { viewUrl, fileKey };
  },

  parseActivityDocument: async (payload: { file_data: string; file_name: string; file_type?: string; ocr_text?: string }): Promise<any> => {
    return fetchWithAuth('/faculty/parse-activity-document', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Faculty Mentees — by faculty_id
  getFacultyMentees: async (facultyId: string): Promise<any[]> => {
    return fetchWithAuth(`/faculty/${facultyId}/mentees`);
  },

  // Faculty Mentees — by email (resolves all records for same person across multiple faculty_ids)
  // Returns a StudentProfile[] array with an extra `.yearBreakdown` property attached.
  getMenteesByEmail: async (email: string): Promise<any[]> => {
    const resp = await fetchWithAuth(`/faculty/mentees/by-email/${encodeURIComponent(email)}`);
    // Backend now returns { mentees: [], yearBreakdown: {...}, total: n }
    // Stay backward-compatible: return the array but attach yearBreakdown for stat cards.
    if (resp && !Array.isArray(resp) && Array.isArray(resp.mentees)) {
      const arr: any[] = resp.mentees;
      (arr as any).yearBreakdown = resp.yearBreakdown || { '1st Year': 0, '2nd Year': 0, '3rd Year': 0, '4th Year': 0 };
      return arr;
    }
    // Old server or mock: plain array — compute breakdown locally
    const arr: any[] = Array.isArray(resp) ? resp : [];
    (arr as any).yearBreakdown = {
      '1st Year': arr.filter((m: any) => m.year === '1st Year').length,
      '2nd Year': arr.filter((m: any) => m.year === '2nd Year').length,
      '3rd Year': arr.filter((m: any) => m.year === '3rd Year').length,
      '4th Year': arr.filter((m: any) => m.year === '4th Year').length,
    };
    return arr;
  },

  // Get all faculty with mentee counts (admin/HOD)
  getAllFaculty: async (department?: string): Promise<any[]> => {
    // BUG-01 fix: pass department=All explicitly to bypass per-dept scoping on backend
    const param = department ? `?department=${encodeURIComponent(department)}` : '?department=All';
    return fetchWithAuth(`/faculty${param}`);
  },

  // Verify student password set by admin if Cognito rejects credentials
  verifyStudentPassword: async (email: string, password: string): Promise<any> => {
    return fetchWithAuth('/auth/verify-student-password', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  // View-only parent login — verified server-side; returns the ward's basic record and a signed session token
  parentLogin: async (email: string, password: string): Promise<{ valid: boolean; student?: { roll_number: string; name?: string; department?: string }; token?: string; error?: string }> => {
    try {
      return await fetchWithAuth('/auth/parent-login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    } catch (err: any) {
      return { valid: false, error: err?.message || 'Incorrect password.' };
    }
  },

  // Server-side Cognito sign-in via AdminInitiateAuth.
  // Fixes "User does not exist." for users whose Cognito Username is a UUID
  // (created pre-email-alias migration). AdminInitiateAuth resolves the email
  // alias server-side and works for ALL users regardless of username format.
  cognitoSignInViaBackend: async (email: string, password: string): Promise<{
    idToken: string;
    accessToken: string;
    refreshToken: string;
  }> => {
    return fetchWithAuth('/auth/cognito-signin', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  // Auto-provisions an existing DB faculty member into Cognito User Pool for password reset/OTP
  provisionCognitoFaculty: async (email: string): Promise<{ success: boolean; error?: string }> => {
    return fetchWithAuth('/auth/provision-faculty', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  provisionCognitoStudent: async (email: string): Promise<{ success: boolean; error?: string }> => {
    return fetchWithAuth('/auth/provision-student', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  // ── Academic Duties ──────────────────────────────────────────────────────────
  getAcademicDuties: async (params?: { status?: string; department?: string }) => {
    const q = params
      ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => !!v) as [string, string][]).toString()
      : '';
    return fetchWithAuth(`/academic-duties${q}`);
  },
  getMyAcademicDuties: async () => fetchWithAuth('/academic-duties/my'),
  createAcademicDuty: async (body: any) =>
    fetchWithAuth('/academic-duties', { method: 'POST', body: JSON.stringify(body) }),
  updateAcademicDuty: async (id: number, body: any) =>
    fetchWithAuth(`/academic-duties/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  cancelAcademicDuty: async (id: number) =>
    fetchWithAuth(`/academic-duties/${id}`, { method: 'DELETE' }),
  submitAcademicDutyWork: async (assignmentId: number, body: any) =>
    fetchWithAuth(`/academic-duties/${assignmentId}/submit`, { method: 'POST', body: JSON.stringify(body) }),
  approveAcademicDutyAssignee: async (assigneeId: number, body: { points_override?: number; hod_remarks?: string }) =>
    fetchWithAuth(`/academic-duties/assignees/${assigneeId}/approve`, { method: 'POST', body: JSON.stringify(body) }),
  rejectAcademicDutyAssignee: async (assigneeId: number, body: { reject_reason: string; hod_remarks?: string }) =>
    fetchWithAuth(`/academic-duties/assignees/${assigneeId}/reject`, { method: 'POST', body: JSON.stringify(body) }),


  // Link email to faculty record (admin)
  patchFacultyEmail: async (facultyId: string, email: string): Promise<any> => {
    return fetchWithAuth(`/faculty/${facultyId}/email`, {
      method: 'PATCH',
      body: JSON.stringify({ email }),
    });
  },

  // Smart Auto-Merge all unlinked faculty records with registered faculty/users (admin)
  smartAutoMergeFaculty: async (): Promise<{
    success: boolean;
    mergedCount: number;
    merged: any[];
    remainingUnlinkedCount: number;
    remainingUnlinked: any[];
    message: string;
  }> => {
    return fetchWithAuth('/faculty/smart-auto-merge', {
      method: 'POST',
    });
  },

  // Manually merge source faculty into target faculty (admin)
  mergeFacultyRecords: async (sourceFacultyId: string, targetFacultyId: string): Promise<any> => {
    return fetchWithAuth('/faculty/merge', {
      method: 'POST',
      body: JSON.stringify({ sourceFacultyId, targetFacultyId }),
    });
  },

  // Get unlinked faculty with candidate suggestions (admin)
  getUnlinkedFacultyCandidates: async (): Promise<{ candidates: any[]; totalUnlinked: number }> => {
    return fetchWithAuth('/faculty/unlinked-candidates');
  },

  // Update faculty display name (admin)
  patchFacultyName: async (facultyId: string, name: string): Promise<any> => {
    return fetchWithAuth(`/faculty/${facultyId}/name`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    });
  },

  // Update faculty department (admin or faculty owner)
  patchFacultyDepartment: async (facultyId: string, department: string): Promise<any> => {
    return fetchWithAuth(`/faculty/${encodeURIComponent(facultyId)}/department`, {
      method: 'PATCH',
      body: JSON.stringify({ department }),
    });
  },

  // Delete a faculty record (admin) — also blocks their email
  deleteFaculty: async (facultyId: string): Promise<any> => {
    return fetchWithAuth(`/faculty/${facultyId}`, { method: 'DELETE' });
  },

  // Get detailed mentee list for a specific faculty (admin)
  getFacultyMenteeList: async (facultyId: string): Promise<any[]> => {
    return fetchWithAuth(`/faculty/${encodeURIComponent(facultyId)}/mentees-detail`);
  },

  // Unblock a faculty email so they can re-register (admin)
  unblockFaculty: async (email: string): Promise<any> => {
    return fetchWithAuth(`/faculty/unblock/${encodeURIComponent(email)}`, { method: 'POST' });
  },

  // Get list of all blocked emails (admin)
  getBlockedEmails: async (): Promise<any[]> => {
    return fetchWithAuth(`/faculty/blocked`);
  },

  // Unassign a student from a faculty mentor (admin)
  unassignMentee: async (facultyId: string, rollNumber: string): Promise<any> => {
    return fetchWithAuth(`/mentor-assignments/${encodeURIComponent(facultyId)}/${encodeURIComponent(rollNumber)}`, { method: 'DELETE' });
  },

  // Manually assign roll numbers to a faculty mentor (admin)
  addMenteesToFaculty: async (facultyId: string, rolls: string[]): Promise<any> => {
    return fetchWithAuth(`/faculty/${encodeURIComponent(facultyId)}/mentees`, {
      method: 'POST',
      body: JSON.stringify({ rolls }),
    });
  },

  // Search students with assignment status for autocomplete (admin)
  searchAssignableStudents: async (query: string): Promise<any[]> => {
    return fetchWithAuth(`/students/search-assignable?q=${encodeURIComponent(query)}`);
  },

  // HOD & Admin: look up a student by roll no / name and get their assigned mentor details
  studentMentorLookup: async (query: string): Promise<any[]> => {
    return fetchWithAuth(`/students/mentor-lookup?q=${encodeURIComponent(query)}`);
  },


  // Upload mentor assignment CSV rows
  uploadMentorAssignments: async (rows: { rolls: string[]; facultyName: string }[]): Promise<any> => {
    return fetchWithAuth(`/mentor-assignments/upload`, {
      method: 'POST',
      body: JSON.stringify({ rows }),
    });
  },

  // Sync mentor_assignments → students.faculty_mentor_id (admin utility, idempotent)
  syncMentorAssignments: async (): Promise<{ success: boolean; synced: number; cleared: number; message: string }> => {
    return fetchWithAuth(`/mentor-assignments/sync`, { method: 'POST' });
  },

  // Departments
  getDepartments: async (): Promise<{ code: string; name: string; short_name: string }[]> => {
    return fetchWithAuth(`/departments`);
  },

  // Reports & Analytics
  getDepartmentReport: async (dept?: string) => {
    return fetchWithAuth(`/reports/department/${dept ? encodeURIComponent(dept) : ''}`);
  },

  getHodAnalytics: async (dept?: string) => {
    const q = dept ? `?department=${encodeURIComponent(dept)}` : '';
    return fetchWithAuth(`/reports/hod-analytics${q}`);
  },

  getPlacementSummary: async (dept?: string) => {
    const q = dept ? `?department=${encodeURIComponent(dept)}` : '';
    return fetchWithAuth(`/reports/placement-summary${q}`);
  },

  // Institutional Oversight: Real-time Executive Intelligence Metrics
  // Read-only department-wise attendance + at-risk students for oversight roles
  getOversightAttendanceOverview: async (dept?: string): Promise<import('../features/oversight/OversightAttendanceView').AttendanceOverview> => {
    const q = dept && dept !== 'All' ? `?department=${encodeURIComponent(dept)}` : '';
    return fetchWithAuth(`/oversight/attendance-overview${q}`);
  },

  getExecutiveMetrics: async (dept?: string): Promise<import('../types').ExecutiveMetricsResponse> => {
    const q = dept ? `?department=${encodeURIComponent(dept)}` : '';
    return fetchWithAuth(`/oversight/executive-metrics${q}`);
  },

  // Institutional Oversight: Faculty Profiles by Department & Cadre
  getFacultyByCadre: async (department: string = 'All', cadre: string = 'all'): Promise<import('../types').FacultyByCadreResponse> => {
    const params = new URLSearchParams({ department, cadre });
    return fetchWithAuth(`/oversight/faculty-by-cadre?${params.toString()}`);
  },

  saveCitationCounts: async (updates: { faculty_email: string; id: string; citations: number }[]): Promise<{ updated: number }> =>
    fetchWithAuth('/publications/citations', { method: 'POST', body: JSON.stringify({ updates }) }),

  // Institutional Oversight: Research Publications by Year & Department
  getPublications: async (department: string = 'All', year: string = 'All', category: string = 'all', search: string = ''): Promise<import('../types').PublicationsResponse> => {
    const params = new URLSearchParams({ department, year, category, search });
    return fetchWithAuth(`/oversight/publications?${params.toString()}`);
  },


  bulkImportStudents: async (students: any[]) => {
    return fetchWithAuth(`/students/bulk-import`, {
      method: 'POST',
      body: JSON.stringify({ students }),
    });
  },

  triggerCronSync: async () => {
    return fetchWithAuth(`/reports/cron-sync`, {
      method: 'POST',
    });
  },

  // HOD Credential Management
  // Fetch current HOD email & password (admin-facing — shows DB override or env default)
  getHodCredentials: async (department?: string): Promise<{ email: string; password: string; department: string; source: string; updated_at: string | null }> => {
    const q = department ? `?department=${encodeURIComponent(department)}` : '';
    return fetchWithAuth(`/auth/hod-credentials${q}`);
  },

  // HOD updates their own login email/password — current password required; returns a fresh session token
  updateHodCredentials: async (newEmail?: string, newPassword?: string, department?: string, currentPassword?: string): Promise<{ success: boolean; message: string; email: string; token?: string }> => {
    const r = await fetchWithAuth('/auth/hod-credentials', {
      method: 'PUT',
      body: JSON.stringify({ new_email: newEmail || undefined, new_password: newPassword || undefined, department, current_password: currentPassword }),
    });
    storeSessionToken(r?.token);
    return r;
  },

  // Any staff login (admin / HOD / coordinator / principal / director / management / program chair)
  changeMyPassword: async (currentPassword: string, newPassword: string): Promise<{ success: boolean; message: string }> => {
    const r = await fetchWithAuth('/auth/my-password', {
      method: 'PUT',
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    });
    storeSessionToken(r?.token);
    return r;
  },

  // Admin resets HOD credentials without needing the current password
  adminResetHodCredentials: async (newEmail?: string, newPassword?: string, department?: string): Promise<{ success: boolean; message: string; email: string }> => {
    return fetchWithAuth('/auth/hod-credentials/admin-reset', {
      method: 'POST',
      body: JSON.stringify({ new_email: newEmail || undefined, new_password: newPassword || undefined, department }),
    });
  },

  // Semester unlock settings
  getSemesterUnlockSettings: async (): Promise<{ year_label: string; max_semester: number }[]> => {
    return fetchWithAuth('/settings/semester-unlock');
  },

  updateSemesterUnlock: async (yearLabel: string, maxSemester: number): Promise<{ year_label: string; max_semester: number; deleted_count?: number }> => {
    return fetchWithAuth('/settings/semester-unlock', {
      method: 'PUT',
      body: JSON.stringify({ year_label: yearLabel, max_semester: maxSemester }),
    });
  },

  // Admin student password management
  getStudentPasswords: async (): Promise<{ roll_number: string; name: string; email: string; year: string; section: string; password: string }[]> => {
    return fetchWithAuth('/admin/student-passwords');
  },

  setStudentPassword: async (rollNo: string, password: string): Promise<{ success: boolean }> => {
    return fetchWithAuth(`/students/${rollNo}/password`, {
      method: 'PUT',
      body: JSON.stringify({ password }),
    });
  },

  // ── Super Admin: Manage Regular Admins ──────────────────────────────────────
  // callerEmail is sent with every request; backend validates it against super_admin_credentials.

  getSuperAdminAdmins: async (callerEmail: string): Promise<{ email: string; name: string; password: string; created_by: string; created_at: string }[]> => {
    return fetchWithAuth(`/super-admin/admins?caller_email=${encodeURIComponent(callerEmail)}`);
  },

  createAdmin: async (callerEmail: string, name: string, email: string, password: string, department?: string): Promise<{ success: boolean }> => {
    return fetchWithAuth('/super-admin/admins', {
      method: 'POST',
      body: JSON.stringify({ caller_email: callerEmail, name, email, password, department }),
    });
  },

  deleteAdmin: async (callerEmail: string, targetEmail: string): Promise<{ success: boolean }> => {
    return fetchWithAuth(`/super-admin/admins/${encodeURIComponent(targetEmail)}`, {
      method: 'DELETE',
      body: JSON.stringify({ caller_email: callerEmail }),
    });
  },

  setAdminPassword: async (callerEmail: string, targetEmail: string, password: string): Promise<{ success: boolean }> => {
    return fetchWithAuth(`/super-admin/admins/${encodeURIComponent(targetEmail)}/password`, {
      method: 'PUT',
      body: JSON.stringify({ caller_email: callerEmail, password }),
    });
  },

  // Super admin changes ONLY their own password (my_email scoped server-side)
  changeSuperAdminMyPassword: async (myEmail: string, newPassword: string, currentPassword?: string): Promise<{ success: boolean }> => {
    const r = await fetchWithAuth('/super-admin/my-password', {
      method: 'PUT',
      body: JSON.stringify({ my_email: myEmail, new_password: newPassword, current_password: currentPassword }),
    });
    storeSessionToken(r?.token);
    return r;
  },

  // ── Tier 1A: Manage Tier 1B Super-Admin Accounts ────────────────────────────
  // Only the 3 Gmail Tier 1A accounts can call these endpoints.

  getTier1BAdmins: async (callerEmail: string): Promise<{ email: string; password: string; updated_at: string }[]> => {
    return fetchWithAuth(`/super-admin/tier1b?caller_email=${encodeURIComponent(callerEmail)}`);
  },

  createTier1BAdmin: async (callerEmail: string, email: string, password: string): Promise<{ success: boolean }> => {
    return fetchWithAuth('/super-admin/tier1b', {
      method: 'POST',
      body: JSON.stringify({ caller_email: callerEmail, email, password }),
    });
  },

  deleteTier1BAdmin: async (callerEmail: string, targetEmail: string): Promise<{ success: boolean }> => {
    return fetchWithAuth(`/super-admin/tier1b/${encodeURIComponent(targetEmail)}`, {
      method: 'DELETE',
      body: JSON.stringify({ caller_email: callerEmail }),
    });
  },

  // ── Attendance Management System API ───────────────────────────────────────
  uploadAllotments: async (semester: string, allotments: any[], academic_year?: string) => {
    return fetchWithAuth('/attendance/allotments/upload', {
      method: 'POST',
      body: JSON.stringify({ semester, allotments, academic_year }),
    });
  },
  /** Read-only student list with CGPA, this year's attendance and mentor (oversight: all departments; HOD/admin: theirs) */
  getStudentDirectory: async (f: { department?: string; year?: string; section?: string; search?: string; low?: boolean; page?: number }) => {
    const q = new URLSearchParams();
    if (f.department && f.department !== 'All') q.set('department', f.department);
    if (f.year && f.year !== 'All') q.set('year', f.year);
    if (f.section) q.set('section', f.section);
    if (f.search) q.set('search', f.search);
    if (f.low) q.set('low', '1');
    if (f.page) q.set('page', String(f.page));
    return fetchWithAuth(`/student-directory${q.toString() ? `?${q}` : ''}`);
  },
  /** AI first drafts: is it switched on, and how many drafts are left today */
  getAiStatus: async (): Promise<{ enabled: boolean; limit: number; remaining: number }> => fetchWithAuth('/ai/status'),
  /** A 10-minute ticket for one AI draft, with the AI function's address */
  getAiTicket: async (kind: 'exec_plan' | 'profile', ref?: string): Promise<{ ticket: string; url: string; remaining: number }> =>
    fetchWithAuth('/ai/ticket', { method: 'POST', body: JSON.stringify({ kind, ref }) }),
  /** The year in progress, next year, and every year that has allotments */
  getAcademicYears: async (): Promise<{ current: string; next: string; years: string[] }> => fetchWithAuth('/academic-years'),
  /** Start a year's allotments from another year's (same faculty, subjects, sections; no rosters) */
  copyAllotmentsYear: async (body: { from: string; to: string; department?: string; semester?: string }) =>
    fetchWithAuth('/attendance/allotments/copy-year', { method: 'POST', body: JSON.stringify(body) }),
  /** Earlier plans of the same subject (another section this year, or an earlier year) */
  getCopySources: async (allotmentId: string): Promise<{ academic_year: string; can_copy: boolean; filled: Record<string, boolean>; sources: any[] }> =>
    fetchWithAuth(`/allotments/${encodeURIComponent(allotmentId)}/copy-sources`),
  copyPlansFrom: async (allotmentId: string, source: string, parts?: string[]): Promise<{ copied: string[]; skipped: string[] }> =>
    fetchWithAuth(`/allotments/${encodeURIComponent(allotmentId)}/copy-from`, { method: 'POST', body: JSON.stringify({ source, parts }) }),

  getAllotments: async (semester?: string, department?: string) => {
    const params = new URLSearchParams();
    if (semester) params.append('semester', semester);
    if (department) params.append('department', department);
    const query = params.toString() ? `?${params.toString()}` : '';
    return fetchWithAuth(`/attendance/allotments${query}`);
  },

  createSingleAllotment: async (data: {
    semester: string;
    department: string;
    section: string;
    subject_name: string;
    subject_type: 'Theory' | 'Lab';
    faculty_name: string;
    faculty_email: string;
    co_faculty_email?: string;
    co_faculty_name?: string;
    academic_year?: string;
  }) => {
    return fetchWithAuth('/attendance/allotments/single', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // Lab co-faculty: credited in workload, cannot post attendance
  setAllotmentCoFaculty: async (id: string, co_faculty_email: string | null, co_faculty_name?: string) =>
    fetchWithAuth(`/attendance/allotments/${id}/co-faculty`, { method: 'PATCH', body: JSON.stringify({ co_faculty_email, co_faculty_name }) }),

  /** Without `confirm`, a subject that already has attendance is refused (409, code HAS_ATTENDANCE) */
  deleteAllotment: async (id: string, confirm = false) => {
    return fetchWithAuth(`/attendance/allotments/${id}${confirm ? '?confirm=1' : ''}`, {
      method: 'DELETE',
    });
  },
  /** Timetable slots whose subject/faculty no longer has an allotment for that class */
  getOrphanTimetableSlots: async (): Promise<any[]> => fetchWithAuth('/attendance/timetable/orphans'),

  uploadRoster: async (allotmentId: string, roster: any[]) => {
    return fetchWithAuth('/attendance/rosters/upload', {
      method: 'POST',
      body: JSON.stringify({ allotment_id: allotmentId, roster }),
    });
  },

  createSingleRosterStudent: async (data: {
    allotment_id: string;
    roll_number: string;
    student_name?: string;
    student_email?: string;
    joining_date?: string;
  }) => {
    return fetchWithAuth('/attendance/rosters/single', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  deleteRosterStudent: async (rosterId: string) => {
    return fetchWithAuth(`/attendance/rosters/${encodeURIComponent(rosterId)}`, {
      method: 'DELETE',
    });
  },

  getRoster: async (allotmentId: string, date?: string) => {
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    return fetchWithAuth(`/attendance/rosters/${allotmentId}${query}`);
  },

  getMyAttendanceSubjects: async (semester?: string) => {
    const query = semester ? `?semester=${encodeURIComponent(semester)}` : '';
    return fetchWithAuth(`/attendance/my-subjects${query}`);
  },

  saveAttendanceSession: async (data: {
    allotment_id: string;
    session_date: string;
    num_periods: number;
    period_start: number;
    records: { roll_number: string; is_present: boolean }[];
  }) => {
    return fetchWithAuth('/attendance/sessions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // Faculty Workload
  getWorkload: async (params?: { department?: string; semester?: string; section?: string; search?: string; status?: string }) => {
    const q = params ? '?' + new URLSearchParams(Object.fromEntries(Object.entries(params).filter(([,v]) => v && v !== 'All'))).toString() : '';
    return fetchWithAuth(`/attendance/workload${q}`);
  },
  getWorkloadSettings: async () => fetchWithAuth('/attendance/workload/settings'),
  saveWorkloadSettings: async (designation: string, min_hours_week: number, max_hours_week: number) =>
    fetchWithAuth('/attendance/workload/settings', { method: 'POST', body: JSON.stringify({ designation, min_hours_week, max_hours_week }) }),

  // Timetable Clash Check
  checkTimetableClash: async (payload: {
    semester_label: string; department: string; section: string; day_of_week: string;
    period_start: number; num_periods?: number; faculty_email?: string; room_no?: string; exclude_id?: string;
  }) => fetchWithAuth('/attendance/timetable/check-clash', { method: 'POST', body: JSON.stringify(payload) }),

  getAttendanceSessions: async (allotmentId?: string, dateFrom?: string, dateTo?: string) => {
    const params = new URLSearchParams();
    if (allotmentId) params.append('allotment_id', allotmentId);
    if (dateFrom) params.append('date_from', dateFrom);
    if (dateTo) params.append('date_to', dateTo);
    const query = params.toString() ? `?${params.toString()}` : '';
    return fetchWithAuth(`/attendance/sessions${query}`);
  },

  // ── Exam seating & invigilation ──
  getExamRooms: async () => fetchWithAuth('/exams/rooms'),
  saveExamRoom: async (data: { name: string; block?: string; capacity: number }) => fetchWithAuth('/exams/rooms', { method: 'POST', body: JSON.stringify(data) }),
  deleteExamRoom: async (id: number) => fetchWithAuth(`/exams/rooms/${id}`, { method: 'DELETE' }),
  getExamSessions: async () => fetchWithAuth('/exams/sessions'),
  getExamSession: async (id: number) => fetchWithAuth(`/exams/sessions/${id}`),
  createExamSession: async (data: any) => fetchWithAuth('/exams/sessions', { method: 'POST', body: JSON.stringify(data) }),
  deleteExamSession: async (id: number) => fetchWithAuth(`/exams/sessions/${id}`, { method: 'DELETE' }),
  getMyExams: async () => fetchWithAuth('/exams/my'),

  // ── Institutional duties & office orders ──
  getDutyCatalog: async (): Promise<{ catalog: { code: string; name: string; positions: string[] }[]; issuers: string[] }> => fetchWithAuth('/duties/catalog'),
  getDuties: async (params: { status?: string; duty_code?: string } = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
    return fetchWithAuth(`/duties${q ? `?${q}` : ''}`);
  },
  getMyOfficeOrders: async () => fetchWithAuth('/duties/my'),
  assignDuty: async (data: any) => fetchWithAuth('/duties', { method: 'POST', body: JSON.stringify(data) }),
  setDutyStatus: async (id: number, status: 'Relieved' | 'Cancelled' | 'Active', relieved_on?: string) =>
    fetchWithAuth(`/duties/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, relieved_on }) }),

  // ── Academic quality: files, lesson plans, meetings, events ──
  getAcademicUploadUrl: async (kind: string, fileName: string, contentType: string): Promise<{ uploadUrl: string; fileKey: string }> =>
    fetchWithAuth(`/academic-files/upload-url?kind=${kind}&fileName=${encodeURIComponent(fileName)}&contentType=${encodeURIComponent(contentType)}`),
  getAcademicViewUrls: async (keys: string[]): Promise<Record<string, string>> =>
    fetchWithAuth('/academic-files/view-urls', { method: 'POST', body: JSON.stringify({ keys }) }),
  getMyLessonPlans: async (): Promise<any[]> => fetchWithAuth('/lesson-plans/my'),
  getDepartmentLessonPlans: async (department?: string, semester?: string): Promise<{ department: string; rows: any[] }> => {
    const q = new URLSearchParams();
    if (department && department !== 'All') q.set('department', department);
    if (semester) q.set('semester', semester);
    return fetchWithAuth(`/lesson-plans/department${q.toString() ? `?${q}` : ''}`);
  },
  getLessonPlan: async (allotmentId: string): Promise<any> => fetchWithAuth(`/lesson-plans/allotment/${allotmentId}`),
  saveLessonPlan: async (allotmentId: string, body: any) => fetchWithAuth(`/lesson-plans/allotment/${allotmentId}`, { method: 'PUT', body: JSON.stringify(body) }),
  saveLessonSessions: async (allotmentId: string, body: { rows: { kind: string; unit: number; text: string }[]; settings: any }) =>
    fetchWithAuth(`/lesson-plans/allotment/${allotmentId}/sessions`, { method: 'PUT', body: JSON.stringify(body) }),
  submitLessonPlan: async (allotmentId: string) => fetchWithAuth(`/lesson-plans/allotment/${allotmentId}/submit`, { method: 'POST' }),
  reviewLessonPlan: async (planId: number, status: 'approved' | 'returned', remarks?: string) =>
    fetchWithAuth(`/lesson-plans/${planId}/review`, { method: 'PATCH', body: JSON.stringify({ status, remarks }) }),
  markTopicCovered: async (allotmentId: string, topic_id: string, covered_on: string | null, remarks?: string) =>
    fetchWithAuth(`/lesson-plans/allotment/${allotmentId}/coverage`, { method: 'PATCH', body: JSON.stringify({ topic_id, covered_on, remarks }) }),
  getMeetingMeta: async (): Promise<{ types: string[] }> => fetchWithAuth('/meetings/meta'),
  getMeetings: async (department?: string): Promise<any[]> => fetchWithAuth(`/meetings${department && department !== 'All' ? `?department=${encodeURIComponent(department)}` : ''}`),
  getMyMeetingActions: async (): Promise<any[]> => fetchWithAuth('/meetings/my-actions'),
  createMeeting: async (body: any) => fetchWithAuth('/meetings', { method: 'POST', body: JSON.stringify(body) }),
  updateMeeting: async (id: number, body: any) => fetchWithAuth(`/meetings/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  publishMeeting: async (id: number) => fetchWithAuth(`/meetings/${id}/publish`, { method: 'POST' }),
  cancelMeeting: async (id: number) => fetchWithAuth(`/meetings/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'cancelled' }) }),
  deleteMeeting: async (id: number) => fetchWithAuth(`/meetings/${id}`, { method: 'DELETE' }),
  setMeetingAction: async (id: number, actionId: string, status: 'done' | 'open') =>
    fetchWithAuth(`/meetings/${id}/actions/${actionId}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  getEventMeta: async (): Promise<{ types: string[] }> => fetchWithAuth('/events/meta'),
  getSyllabus: async (allotmentId: string): Promise<{ allotment: any; syllabus: any | null; can_edit: boolean }> =>
    fetchWithAuth(`/syllabus/${encodeURIComponent(allotmentId)}`),
  saveSyllabus: async (allotmentId: string, body: any) =>
    fetchWithAuth(`/syllabus/${encodeURIComponent(allotmentId)}`, { method: 'PUT', body: JSON.stringify(body) }),
  getEventRequests: async (department?: string): Promise<any[]> =>
    fetchWithAuth(`/event-requests${department && department !== 'All' ? `?department=${encodeURIComponent(department)}` : ''}`),
  createEventRequest: async (body: any) => fetchWithAuth('/event-requests', { method: 'POST', body: JSON.stringify(body) }),
  updateEventRequest: async (id: number, body: any) => fetchWithAuth(`/event-requests/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteEventRequest: async (id: number) => fetchWithAuth(`/event-requests/${id}`, { method: 'DELETE' }),
  submitEventRequest: async (id: number) => fetchWithAuth(`/event-requests/${id}/submit`, { method: 'POST' }),
  reviewEventRequest: async (id: number, action: string, remarks?: string) =>
    fetchWithAuth(`/event-requests/${id}/review`, { method: 'POST', body: JSON.stringify({ action, remarks }) }),
  getExecPlan: async (allotmentId: string): Promise<{ plan: { data: any; progress: number; updated_at: string } | null; can_edit: boolean; strength: number;
    students: { roll_number: string; name: string }[]; catalog: any[]; due_date: string | null }> =>
    fetchWithAuth(`/exec-plans/allotment/${encodeURIComponent(allotmentId)}`),
  saveExecPlan: async (allotmentId: string, data: any): Promise<{ progress: number; updated_at: string }> =>
    fetchWithAuth(`/exec-plans/allotment/${encodeURIComponent(allotmentId)}`, { method: 'PUT', body: JSON.stringify({ data }) }),
  getMyCompProfile: async (): Promise<{ saved: { data: any; progress: number; updated_at: string } | null; sources: any; can_edit: boolean }> => fetchWithAuth('/comp-profile/me'),
  saveMyCompProfile: async (data: any): Promise<{ progress: number; updated_at: string }> => fetchWithAuth('/comp-profile/me', { method: 'PUT', body: JSON.stringify({ data }) }),
  getCompProfileOf: async (email: string): Promise<{ faculty: any; saved: { data: any; progress: number; updated_at: string } | null; can_see_ratings: boolean; can_edit: boolean }> =>
    fetchWithAuth(`/comp-profile/faculty/${encodeURIComponent(email)}`),
  getDeptCompProfiles: async (department?: string, full = false): Promise<{ department: string; can_see_ratings: boolean; rows: any[] }> => {
    const q = new URLSearchParams();
    if (department && department !== 'All') q.set('department', department);
    if (full) q.set('full', '1');
    return fetchWithAuth(`/comp-profile/department${q.toString() ? `?${q}` : ''}`);
  },
  getQualityOverview: async (): Promise<{ academic_year: string; today: string; scope: string; departments: any[] }> => fetchWithAuth('/quality/overview'),
  getDeptExecPlans: async (department?: string, full = false): Promise<{ department: string; catalog: any[]; due_date: string | null; rows: any[] }> => {
    const q = new URLSearchParams();
    if (department && department !== 'All') q.set('department', department);
    if (full) q.set('full', '1');
    return fetchWithAuth(`/exec-plans/department${q.toString() ? `?${q}` : ''}`);
  },
  saveExecSettings: async (body: { department?: string; catalog: any[]; due_date: string | null }) =>
    fetchWithAuth('/exec-plans/settings', { method: 'PUT', body: JSON.stringify(body) }),
  getMailMeta: async (department?: string): Promise<{ configured: boolean; scope: string; faculty: { name: string; email: string; department: string }[] }> =>
    fetchWithAuth(`/mail/meta${department && department !== 'All' ? `?department=${encodeURIComponent(department)}` : ''}`),
  getMailUploadUrl: async (file: File): Promise<{ uploadUrl: string; fileKey: string }> =>
    fetchWithAuth(`/mail/upload-url?${new URLSearchParams({ fileName: file.name, contentType: file.type || 'application/octet-stream', size: String(file.size) })}`),
  sendMail: async (body: { subject: string; body: string; recipients: 'all' | string[]; department?: string; attachments: { key: string; name: string }[] }) =>
    fetchWithAuth('/mail/send', { method: 'POST', body: JSON.stringify(body) }),
  getSentMail: async (): Promise<any[]> => fetchWithAuth('/mail/sent'),
  getEvents: async (params: { department?: string; type?: string; year?: string; status?: string; participation?: string } = {}): Promise<any[]> => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v && v !== 'All') as [string, string][]).toString();
    return fetchWithAuth(`/events${q ? `?${q}` : ''}`);
  },
  getEvent: async (id: number): Promise<any> => fetchWithAuth(`/events/${id}`),
  createEvent: async (body: any) => fetchWithAuth('/events', { method: 'POST', body: JSON.stringify(body) }),
  updateEvent: async (id: number, body: any) => fetchWithAuth(`/events/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  submitEvent: async (id: number) => fetchWithAuth(`/events/${id}/submit`, { method: 'POST' }),
  reviewEvent: async (id: number, status: 'approved' | 'returned', remarks?: string) =>
    fetchWithAuth(`/events/${id}/review`, { method: 'PATCH', body: JSON.stringify({ status, remarks }) }),
  deleteEvent: async (id: number) => fetchWithAuth(`/events/${id}`, { method: 'DELETE' }),

  // ── Notifications (Telegram / browser push) ──
  getNotifyConfig: async (): Promise<{ push: { available: boolean; public_key: string | null }; telegram: { available: boolean; bot: string | null }; subscriptions: any[] }> =>
    fetchWithAuth('/notify/config'),
  savePushSubscription: async (subscription: any, label: string) => fetchWithAuth('/notify/push', { method: 'POST', body: JSON.stringify({ subscription, label }) }),
  removePushSubscription: async (endpoint: string) => fetchWithAuth('/notify/push', { method: 'DELETE', body: JSON.stringify({ endpoint }) }),
  removeNotifySubscription: async (id: number) => fetchWithAuth(`/notify/subscriptions/${id}`, { method: 'DELETE' }),
  createTelegramLink: async (): Promise<{ code: string; url: string }> => fetchWithAuth('/notify/telegram/link', { method: 'POST' }),
  checkTelegramLink: async (code: string): Promise<{ linked: boolean }> => fetchWithAuth(`/notify/telegram/link/${code}`),
  sendTestNotification: async () => fetchWithAuth('/notify/test', { method: 'POST' }),
  getNotifyStats: async (): Promise<any[]> => fetchWithAuth('/notify/stats'),

  // ── Clubs ──
  getClubs: async (archived = false): Promise<any[]> => fetchWithAuth(`/clubs${archived ? '?archived=1' : ''}`),
  getClubMeta: async (): Promise<{ categories: string[]; max_clubs_per_student: number; payment_hours: number }> => fetchWithAuth('/clubs/meta'),
  getClubPayment: async (id: number): Promise<{ payment_qr: string | null; upi_id: string | null; fee: number; name: string }> => fetchWithAuth(`/clubs/${id}/payment`),
  createClub: async (body: any) => fetchWithAuth('/clubs', { method: 'POST', body: JSON.stringify(body) }),
  updateClub: async (id: number, body: any) => fetchWithAuth(`/clubs/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  setClubStatus: async (id: number, status: 'active' | 'archived') => fetchWithAuth(`/clubs/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  registerClub: async (id: number) => fetchWithAuth(`/clubs/${id}/register`, { method: 'POST' }),
  withdrawClub: async (id: number) => fetchWithAuth(`/clubs/${id}/register`, { method: 'DELETE' }),
  submitClubPayment: async (id: number, payment_ref: string) => fetchWithAuth(`/clubs/${id}/payment`, { method: 'POST', body: JSON.stringify({ payment_ref }) }),
  getMyClubs: async (): Promise<{ memberships: any[]; updates: any[] }> => fetchWithAuth('/clubs/my'),
  getClubMembers: async (id: number): Promise<any[]> => fetchWithAuth(`/clubs/${id}/members`),
  updateClubMembership: async (mid: number, body: { status?: 'approved' | 'rejected'; role?: 'member' | 'lead' | 'co_lead'; remarks?: string }) =>
    fetchWithAuth(`/clubs/memberships/${mid}`, { method: 'PATCH', body: JSON.stringify(body) }),
  getClubSessions: async (id: number): Promise<any[]> => fetchWithAuth(`/clubs/${id}/sessions`),
  postClubSession: async (id: number, body: any) => fetchWithAuth(`/clubs/${id}/sessions`, { method: 'POST', body: JSON.stringify(body) }),
  deleteClubSession: async (sid: number) => fetchWithAuth(`/clubs/sessions/${sid}`, { method: 'DELETE' }),
  markClubAttendance: async (sid: number, present: string[]) => fetchWithAuth(`/clubs/sessions/${sid}/attendance`, { method: 'PUT', body: JSON.stringify({ present }) }),
  getClubStudents: async (department?: string): Promise<{ scope: string; rows: any[] }> =>
    fetchWithAuth(`/clubs/students${department && department !== 'All' ? `?department=${encodeURIComponent(department)}` : ''}`),

  // ── Alumni ──
  getAlumni: async (p: { department?: string; batch?: string; status?: string; search?: string }) => {
    const q = new URLSearchParams(); Object.entries(p).forEach(([k, v]) => { if (v && v !== 'All') q.set(k, v); });
    return fetchWithAuth(`/alumni?${q.toString()}`);
  },
  createAlumni: async (data: any) => fetchWithAuth('/alumni', { method: 'POST', body: JSON.stringify(data) }),
  updateAlumni: async (id: number, data: any) => fetchWithAuth(`/alumni/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  importAlumniBatch: async (batch: string, department?: string) => fetchWithAuth('/alumni/import-batch', { method: 'POST', body: JSON.stringify({ batch, department }) }),
  getAlumniSelfLink: async (id: number) => fetchWithAuth(`/alumni/${id}/self-link`, { method: 'POST' }),
  getAlumniSelf: async (token: string) => fetchWithAuth(`/alumni/self/${encodeURIComponent(token)}`),
  updateAlumniSelf: async (token: string, data: any) => fetchWithAuth(`/alumni/self/${encodeURIComponent(token)}`, { method: 'PUT', body: JSON.stringify(data) }),
  // Alumni portal — alumni sign in with a personal email; every account needs HOD approval
  alumniRegister: async (data: any): Promise<{ success: boolean; message: string }> => fetchWithAuth('/alumni-auth/register', { method: 'POST', body: JSON.stringify(data) }),
  alumniLogin: async (email: string, password: string): Promise<{ token: string; alumni: { email: string; name: string; roll_number: string; department: string; batch: string } }> =>
    fetchWithAuth('/alumni-auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  getAlumniMe: async () => fetchWithAuth('/alumni-me'),
  saveAlumniMe: async (data: any) => fetchWithAuth('/alumni-me', { method: 'PUT', body: JSON.stringify(data) }),
  changeAlumniPassword: async (current_password: string, new_password: string): Promise<{ success: boolean; token: string }> =>
    fetchWithAuth('/alumni-me/password', { method: 'PUT', body: JSON.stringify({ current_password, new_password }) }),
  getAlumniFeedback: async () => fetchWithAuth('/alumni-me/feedback'),
  saveAlumniFeedback: async (answers: any) => fetchWithAuth('/alumni-me/feedback', { method: 'PUT', body: JSON.stringify({ answers }) }),
  getAlumniAccounts: async (status = 'pending') => fetchWithAuth(`/alumni-accounts?status=${encodeURIComponent(status)}`),
  decideAlumniAccount: async (id: number, decision: 'approve' | 'reject' | 'disable' | 'enable', note?: string) =>
    fetchWithAuth(`/alumni-accounts/${id}/decision`, { method: 'POST', body: JSON.stringify({ decision, note }) }),
  resetAlumniPassword: async (id: number): Promise<{ password: string }> => fetchWithAuth(`/alumni-accounts/${id}/reset-password`, { method: 'POST' }),
  getAlumniDashboard: async (params: { department?: string; batch?: string; ay?: string } = {}) => {
    const q = new URLSearchParams(); Object.entries(params).forEach(([k, v]) => { if (v && v !== 'All') q.set(k, v); });
    return fetchWithAuth(`/alumni-dashboard?${q.toString()}`);
  },
  // alumni session requests: staff invite, the alum replies
  getSessionAlumni: async () => fetchWithAuth('/alumni-sessions/alumni'),
  getAlumniSessions: async () => fetchWithAuth('/alumni-sessions'),
  requestAlumniSession: async (body: any) => fetchWithAuth('/alumni-sessions', { method: 'POST', body: JSON.stringify(body) }),
  cancelAlumniSession: async (id: number, note?: string) => fetchWithAuth(`/alumni-sessions/${id}/cancel`, { method: 'POST', body: JSON.stringify({ note }) }),
  getMyAlumniSessions: async () => fetchWithAuth('/alumni-me/sessions'),
  replyAlumniSession: async (id: number, body: { answer: 'accept' | 'decline'; note?: string; alt_date?: string }) =>
    fetchWithAuth(`/alumni-me/sessions/${id}/reply`, { method: 'POST', body: JSON.stringify(body) }),

  // ── CO-PO attainment ──
  getObeCourses: async () => fetchWithAuth('/obe/courses'),
  getObeCourse: async (allotmentId: string) => fetchWithAuth(`/obe/course/${encodeURIComponent(allotmentId)}`),
  saveObeCourse: async (allotmentId: string, cfg: any) =>
    fetchWithAuth(`/obe/course/${encodeURIComponent(allotmentId)}`, { method: 'PUT', body: JSON.stringify(cfg) }),

  // ── Live-code attendance ──
  startLiveAttendance: async (data: { allotment_id: string; session_date: string; period_start: number; num_periods: number; minutes?: number }) =>
    fetchWithAuth('/attendance/live/start', { method: 'POST', body: JSON.stringify(data) }),
  getLiveAttendance: async (id: number) => fetchWithAuth(`/attendance/live/${id}`),
  closeLiveAttendance: async (id: number) => fetchWithAuth(`/attendance/live/${id}/close`, { method: 'POST' }),
  liveCheckin: async (code: string) => fetchWithAuth('/attendance/live/checkin', { method: 'POST', body: JSON.stringify({ code }) }),

  // ── Parent alerts ──
  getParentAlerts: async () => fetchWithAuth('/parent/alerts'),
  dispatchParentAlerts: async (date: string, send: boolean) =>
    fetchWithAuth('/parent/alerts/dispatch', { method: 'POST', body: JSON.stringify({ date, send }) }),

  getAccreditationPack: async (academicYear: string, department: string) =>
    fetchWithAuth(`/accreditation/pack?academic_year=${encodeURIComponent(academicYear)}&department=${encodeURIComponent(department)}`),

  // ── Faculty appraisal ──
  getAppraisals: async (academicYear: string) => fetchWithAuth(`/appraisals?academic_year=${encodeURIComponent(academicYear)}`),
  getAppraisal: async (email: string, academicYear: string) =>
    fetchWithAuth(`/appraisals/${encodeURIComponent(email)}?academic_year=${encodeURIComponent(academicYear)}`),
  appraisalAction: async (email: string, body: any) =>
    fetchWithAuth(`/appraisals/${encodeURIComponent(email)}/action`, { method: 'POST', body: JSON.stringify(body) }),

  // ── Placement drives ──
  getPlacementDrives: async () => fetchWithAuth('/placement/drives'),
  createPlacementDrive: async (data: any) => fetchWithAuth('/placement/drives', { method: 'POST', body: JSON.stringify(data) }),
  updatePlacementDrive: async (id: number, data: { status?: string; last_date?: string }) =>
    fetchWithAuth(`/placement/drives/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  getDriveEligible: async (id: number) => fetchWithAuth(`/placement/drives/${id}/eligible`),
  setDriveApplicationStatus: async (id: number, roll: string, status: string) =>
    fetchWithAuth(`/placement/drives/${id}/applications/${encodeURIComponent(roll)}`, { method: 'PUT', body: JSON.stringify({ status }) }),
  getMyPlacementDrives: async () => fetchWithAuth('/placement/drives/my'),
  applyPlacementDrive: async (id: number) => fetchWithAuth(`/placement/drives/${id}/apply`, { method: 'POST' }),

  // ── Anonymous faculty feedback ──
  getFeedbackCycles: async () => fetchWithAuth('/feedback/cycles'),
  createFeedbackCycle: async (data: { title: string; department: string; semester_label: string; start_date: string; end_date: string }) =>
    fetchWithAuth('/feedback/cycles', { method: 'POST', body: JSON.stringify(data) }),
  updateFeedbackCycle: async (id: number, data: { start_date?: string; end_date?: string; title?: string }) =>
    fetchWithAuth(`/feedback/cycles/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  getFeedbackMySubjects: async (cycleId: number) => fetchWithAuth(`/feedback/cycles/${cycleId}/my-subjects`),
  submitFeedback: async (cycleId: number, data: { allotment_id: string; ratings: Record<string, number>; comment?: string }) =>
    fetchWithAuth(`/feedback/cycles/${cycleId}/submit`, { method: 'POST', body: JSON.stringify(data) }),
  getFeedbackSummary: async (cycleId: number) => fetchWithAuth(`/feedback/cycles/${cycleId}/summary`),

  getMonthlyReport: async (month: string) => fetchWithAuth(`/reports/monthly?month=${encodeURIComponent(month)}`),

  // ── Student risk alerts ──
  getRiskStudents: async (params: { department?: string; year?: string; section?: string; level?: string }) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v && v !== 'All') q.set(k, v); });
    return fetchWithAuth(`/risk/students?${q.toString()}`);
  },
  getMyRisk: async () => fetchWithAuth('/risk/me'),

  // ── Admin attendance control ──
  getAttendanceDayStatus: async (params: { date: string; department?: string; semester?: string; section?: string }) => {
    const q = new URLSearchParams({ date: params.date });
    if (params.department && params.department !== 'All') q.set('department', params.department);
    if (params.semester && params.semester !== 'All') q.set('semester', params.semester);
    if (params.section && params.section !== 'All') q.set('section', params.section);
    return fetchWithAuth(`/attendance/admin/day-status?${q.toString()}`);
  },
  cancelClass: async (data: { date: string; department: string; semester_label?: string; section?: string; subject_name?: string; period_start?: number; reason: string; delete_posted?: boolean }) =>
    fetchWithAuth('/attendance/admin/cancel-class', { method: 'POST', body: JSON.stringify(data) }),
  undoCancelledClass: async (noClassId: number) =>
    fetchWithAuth(`/attendance/no-class-requests/${noClassId}`, { method: 'DELETE' }),
  getPostingWindow: async (date: string) => fetchWithAuth(`/attendance/posting-window?date=${encodeURIComponent(date)}`),
  requestLatePost: async (data: { allotment_id: string; session_date: string; reason: string }) =>
    fetchWithAuth('/attendance/late-post-requests', { method: 'POST', body: JSON.stringify(data) }),
  getLatePostRequests: async (status: 'Pending' | 'Approved' | 'Rejected' | 'all' = 'Pending') =>
    fetchWithAuth(`/attendance/late-post-requests?status=${status}`),
  decideLatePostRequest: async (id: number, decision: 'approve' | 'reject', reject_reason?: string) =>
    fetchWithAuth(`/attendance/late-post-requests/${id}/${decision}`, { method: 'PATCH', body: JSON.stringify({ reject_reason }) }),

  getSessionDetails: async (sessionId: string) => {
    return fetchWithAuth(`/attendance/sessions/${sessionId}`);
  },

  deleteAttendanceSession: async (sessionId: string) => {
    return fetchWithAuth(`/attendance/sessions/${sessionId}`, {
      method: 'DELETE',
    });
  },

  updateAttendanceSession: async (sessionId: string, records: { roll_number: string; is_present: boolean }[]) => {
    return fetchWithAuth(`/attendance/sessions/${sessionId}`, {
      method: 'PUT',
      body: JSON.stringify({ records }),
    });
  },

  getNotPostedAttendance: async (params?: { date?: string; from?: string; to?: string; semester?: string; department?: string; section?: string; faculty_email?: string }) => {
    const qs = new URLSearchParams();
    if (params?.date) qs.append('date', params.date);
    if (params?.from) qs.append('from', params.from);
    if (params?.to) qs.append('to', params.to);
    if (params?.semester) qs.append('semester', params.semester);
    if (params?.department) qs.append('department', params.department);
    if (params?.section) qs.append('section', params.section);
    if (params?.faculty_email) qs.append('faculty_email', params.faculty_email);
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return fetchWithAuth(`/attendance/not-posted${query}`);
  },

  getDailyPeriodGrid: async (params?: { date?: string; semester?: string; department?: string }) => {
    const qs = new URLSearchParams();
    if (params?.date) qs.append('date', params.date);
    if (params?.semester) qs.append('semester', params.semester);
    if (params?.department) qs.append('department', params.department);
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return fetchWithAuth(`/attendance/daily-period-grid${query}`);
  },

  getStudentAttendance: async (rollNumber: string) => {
    return fetchWithAuth(`/attendance/student/${encodeURIComponent(rollNumber)}`);
  },

  getStudentDaywiseAttendance: async (rollNumber: string, from?: string, to?: string) => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    const query = params.toString() ? `?${params.toString()}` : '';
    return fetchWithAuth(`/attendance/student/${encodeURIComponent(rollNumber)}/daywise${query}`);
  },

  getSubjectAttendanceSummary: async (allotmentId: string) => {
    return fetchWithAuth(`/attendance/subject/${encodeURIComponent(allotmentId)}/summary`);
  },

  updateStudentJoiningDate: async (rosterId: string, joiningDate: string) => {
    return fetchWithAuth(`/attendance/rosters/${encodeURIComponent(rosterId)}/joining-date`, {
      method: 'PUT',
      body: JSON.stringify({ joining_date: joiningDate }),
    });
  },

  uploadTimetable: async (semester: string, section: string, department: string, entries: any[]) => {
    return fetchWithAuth('/attendance/timetable/upload', {
      method: 'POST',
      body: JSON.stringify({ semester, section, department, entries }),
    });
  },

  getTimetable: async (params: { semester?: string; section?: string; department?: string; day?: string; faculty_email?: string }) => {
    const query = new URLSearchParams();
    if (params.semester) query.append('semester', params.semester);
    if (params.section) query.append('section', params.section);
    if (params.department) query.append('department', params.department);
    if (params.day) query.append('day', params.day);
    if (params.faculty_email) query.append('faculty_email', params.faculty_email);
    const queryString = query.toString() ? `?${query.toString()}` : '';
    return fetchWithAuth(`/attendance/timetable${queryString}`);
  },

  getSubjectSummary: async (allotmentId: string) => {
    return fetchWithAuth(`/attendance/subject/${encodeURIComponent(allotmentId)}/summary`);
  },

  getSubjectDaywiseAttendance: async (allotmentId: string) => {
    return fetchWithAuth(`/attendance/subject/${encodeURIComponent(allotmentId)}/daywise`);
  },

  deleteTimetableEntry: async (id: string) => {
    return fetchWithAuth(`/attendance/timetable/${id}`, {
      method: 'DELETE',
    });
  },

  clearSectionTimetable: async (semester: string, section?: string, department?: string) => {
    const query = new URLSearchParams({ semester });
    if (section) query.append('section', section);
    if (department) query.append('department', department);
    return fetchWithAuth(`/attendance/timetable/clear/section?${query.toString()}`, {
      method: 'DELETE',
    });
  },

  getTodayTimetableSlots: async (params: { semester?: string; section?: string; date?: string; faculty_email?: string }) => {
    const query = new URLSearchParams();
    if (params.semester) query.append('semester', params.semester);
    if (params.section) query.append('section', params.section);
    if (params.date) query.append('date', params.date);
    if (params.faculty_email) query.append('faculty_email', params.faculty_email);
    const queryString = query.toString() ? `?${query.toString()}` : '';
    return fetchWithAuth(`/attendance/timetable/today-slots${queryString}`);
  },

  getYearAttendanceReport: async (params: { year?: string; department?: string; section?: string }) => {
    const query = new URLSearchParams();
    if (params.year) query.append('year', params.year);
    if (params.department) query.append('department', params.department);
    if (params.section) query.append('section', params.section);
    const queryString = query.toString() ? `?${query.toString()}` : '';
    return fetchWithAuth(`/attendance/reports/year-summary${queryString}`);
  },

  getSemesterAttendanceSummary: async (params: { semester?: string; department?: string; section?: string; view_mode?: string }) => {
    const query = new URLSearchParams();
    if (params.semester) query.append('semester', params.semester);
    if (params.department && params.department !== 'All') query.append('department', params.department);
    if (params.section && params.section !== 'All') query.append('section', params.section);
    if (params.view_mode) query.append('view_mode', params.view_mode);
    const queryString = query.toString() ? `?${query.toString()}` : '';
    return fetchWithAuth(`/attendance/analytics/semester-summary${queryString}`);
  },

  uploadTimetableDocument: async (data: {
    semester: string;
    section: string;
    department?: string;
    file_name: string;
    file_data: string;
    file_size?: number;
  }) => {
    return fetchWithAuth('/attendance/timetable/document/upload', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getTimetableDocument: async (params: { semester: string; section?: string; department?: string }) => {
    const query = new URLSearchParams({ semester: params.semester });
    if (params.section) query.append('section', params.section);
    if (params.department) query.append('department', params.department);
    return fetchWithAuth(`/attendance/timetable/document?${query.toString()}`);
  },

  deleteTimetableDocument: async (id: string) => {
    return fetchWithAuth(`/attendance/timetable/document/${id}`, {
      method: 'DELETE',
    });
  },

  // ── 19. 1st Year System: Fresher, Coordinator, & Class Incharge ─────────────
  uploadFresherRoster: async (students: any[]) => {
    return fetchWithAuth('/admin/freshers/upload-roster', {
      method: 'POST',
      body: JSON.stringify({ students }),
    });
  },

  checkUsernameAvailability: async (username: string) => {
    return fetchWithAuth(`/auth/check-username-availability?username=${encodeURIComponent(username)}`);
  },

  fresherLogin: async (credentials: {
    admissionId?: string;
    dob?: string;
    username?: string;
    password?: string;
  }) => {
    return fetchWithAuth('/auth/fresher-login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
  },

  fresherSetupPassword: async (data: {
    admissionId: string;
    dob: string;
    username: string;
    password: string;
  }) => {
    return fetchWithAuth('/auth/fresher-setup-password', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  linkCollegeEmail: async (data: {
    collegeEmail: string;
    currentPassword: string;
  }) => {
    return fetchWithAuth('/student/link-college-email', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateUsername: async (data: {
    newUsername: string;
    currentPassword: string;
  }) => {
    return fetchWithAuth('/student/username', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  getCoordinatorFreshers: async (params: {
    department?: string;
    section?: string;
    stage?: string;
    search?: string;
  }) => {
    const query = new URLSearchParams();
    if (params.department) query.append('department', params.department);
    if (params.section) query.append('section', params.section);
    if (params.stage !== undefined) query.append('stage', params.stage);
    if (params.search) query.append('search', params.search);
    const queryString = query.toString() ? `?${query.toString()}` : '';
    return fetchWithAuth(`/coordinator/freshers${queryString}`);
  },

  getCoordinatorFresherStats: async () => {
    return fetchWithAuth('/coordinator/freshers/stats');
  },

  getFresherDuplicates: async (): Promise<any[]> => {
    return fetchWithAuth('/coordinator/freshers/duplicates');
  },

  assignClassIncharge: async (data: {
    semester_label: '1-1' | '1-2';
    department: string;
    section: string;
    faculty_email: string;
    faculty_name?: string;
  }) => {
    return fetchWithAuth('/coordinator/class-incharge', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getClassIncharges: async (params?: { semester?: string; department?: string }) => {
    const query = new URLSearchParams();
    if (params?.semester) query.append('semester', params.semester);
    if (params?.department) query.append('department', params.department);
    const queryString = query.toString() ? `?${query.toString()}` : '';
    return fetchWithAuth(`/coordinator/class-incharge${queryString}`);
  },

  deleteClassIncharge: async (id: string) => {
    return fetchWithAuth(`/coordinator/class-incharge/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getFacultyInchargeSections: async () => {
    return fetchWithAuth('/faculty/incharge-sections');
  },

  getInchargeSectionAnalytics: async (params: {
    semester: string;
    department: string;
    section: string;
  }) => {
    const query = new URLSearchParams({
      semester: params.semester,
      department: params.department,
      section: params.section,
    });
    return fetchWithAuth(`/faculty/incharge-section-analytics?${query.toString()}`);
  },

  promoteSection: async (department: string, section?: string) => {
    return fetchWithAuth('/coordinator/promote-section', {
      method: 'POST',
      body: JSON.stringify({ department, section }),
    });
  },

  fresherSectionSync: async (data: {
    semester: string;
    department: string;
    section: string;
  }) => {
    return fetchWithAuth('/attendance/allotments/fresher-section-sync', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getCoordinatorFresherAttendance: async (params?: {
    semester?: string;
    department?: string;
    section?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.semester) query.append('semester', params.semester);
    if (params?.department) query.append('department', params.department);
    if (params?.section) query.append('section', params.section);
    const queryString = query.toString() ? `?${query.toString()}` : '';
    return fetchWithAuth(`/coordinator/fresher-attendance${queryString}`);
  },

  getFresherMyAttendance: async () => {
    return fetchWithAuth('/freshers/my-attendance');
  },

  // ── MODULE 4: Subjects Handled (Results) ──────────────────────────────────
  getFacultySubjectsHandled: async (email: string) => {
    return fetchWithAuth(`/faculty/subjects-handled/${encodeURIComponent(email)}`);
  },

  saveFacultySubjectsHandled: async (email: string, records: any | any[]) => {
    return fetchWithAuth(`/faculty/subjects-handled/${encodeURIComponent(email)}`, {
      method: 'POST',
      body: JSON.stringify(records),
    });
  },

  deleteFacultySubjectHandled: async (id: string) => {
    return fetchWithAuth(`/faculty/subjects-handled/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // ── MODULE 5: Holiday Calendar ────────────────────────────────────────────
  getHolidays: async () => {
    return fetchWithAuth('/holidays');
  },

  addHoliday: async (date: string, title: string, type?: string) => {
    return fetchWithAuth('/holidays', {
      method: 'POST',
      body: JSON.stringify({ date, title, type }),
    });
  },

  updateHoliday: async (id: string, date: string, title: string, type?: string) => {
    return fetchWithAuth(`/holidays/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ date, title, type }),
    });
  },

  deleteHoliday: async (id: string) => {
    return fetchWithAuth(`/holidays/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // ── MODULE 6: Academic Calendar (Semester Windows) ────────────────────────
  getAcademicCalendars: async (academicYear?: string) => {
    const query = academicYear ? `?academic_year=${encodeURIComponent(academicYear)}` : '';
    return fetchWithAuth(`/academic-calendar${query}`);
  },

  saveAcademicCalendar: async (data: {
    academic_year: string;
    semester: string;
    start_date: string;
    end_date: string;
    description?: string;
  }) => {
    return fetchWithAuth('/academic-calendar', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  deleteAcademicCalendar: async (id: string) => {
    return fetchWithAuth(`/academic-calendar/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // ── MODULE 5: Faculty Leaves ──────────────────────────────────────────────
  getFacultyLeaveBalance: async (email: string, year?: number) =>
    fetchWithAuth(`/faculty/leaves/balance/${encodeURIComponent(email)}${year ? `?year=${year}` : ''}`),

  getMyFacultyLeaveSummary: async (email?: string) => {
    const qs = email ? `?caller_email=${encodeURIComponent(email)}` : '';
    return fetchWithAuth(`/faculty/leaves/my-summary${qs}`);
  },

  getReassignedDuties: async (email?: string) => {
    const qs = email ? `?caller_email=${encodeURIComponent(email)}` : '';
    return fetchWithAuth(`/faculty/leaves/reassigned-duties${qs}`);
  },

  applyFacultyLeave: async (data: {
    leave_type: string;
    from_date: string;
    to_date: string;
    reason: string;
    adjustments?: any[];
    faculty_email?: string;
  }) => {
    return fetchWithAuth('/faculty/leaves/apply', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getHodFacultyLeaves: async () => {
    return fetchWithAuth('/hod/leaves/faculty');
  },

  updateFacultyLeaveStatus: async (id: string, status: 'Approved' | 'Rejected', hod_remarks?: string) => {
    return fetchWithAuth(`/hod/leaves/faculty/${encodeURIComponent(id)}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, hod_remarks }),
    });
  },

  deleteFacultyLeave: async (id: string): Promise<{ success: boolean; message: string }> => {
    return fetchWithAuth(`/faculty/leaves/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  deleteHodFacultyLeave: async (id: string): Promise<{ success: boolean; message: string }> => {
    return fetchWithAuth(`/hod/leaves/faculty/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  respondToAdjustment: async (adjId: string, status: 'Accepted' | 'Rejected', rejected_reason?: string, callerEmail?: string) => {
    return fetchWithAuth(`/faculty/leaves/adjustments/${encodeURIComponent(adjId)}/respond`, {
      method: 'POST',
      body: JSON.stringify({ status, rejected_reason, caller_email: callerEmail }),
    });
  },

  reassignDutyColleague: async (adjId: string, new_faculty_email: string, new_faculty_name?: string) => {
    return fetchWithAuth(`/faculty/leaves/adjustments/${encodeURIComponent(adjId)}/reassign`, {
      method: 'PUT',
      body: JSON.stringify({ new_faculty_email, new_faculty_name }),
    });
  },

  principalApproveFacultyLeave: async (id: string, status: 'Approved' | 'Rejected', principal_remarks?: string) => {
    return fetchWithAuth(`/principal/leaves/faculty/${encodeURIComponent(id)}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, principal_remarks }),
    });
  },

  getFacultyLeaveCredits: async (params?: { department?: string }): Promise<any[]> => {
    const query = params?.department && params.department !== 'All' ? `?department=${encodeURIComponent(params.department)}` : '';
    return fetchWithAuth(`/admin/faculty/leave-credits${query}`);
  },

  adjustFacultyLeaveCredit: async (data: {
    faculty_email: string;
    leave_type: string;
    new_quota: number;
    reason: string;
  }) => {
    return fetchWithAuth('/admin/faculty/leave-credits/adjust', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getFacultyCreditLogs: async (email: string): Promise<any[]> => {
    return fetchWithAuth(`/admin/faculty/leave-credits/logs/${encodeURIComponent(email)}`);
  },

  // ── MODULE 5: Student Permissions (On-Duty / Leaves) ──────────────────────
  applyStudentPermission: async (data: {
    roll_number?: string;
    permission_type: string;
    from_date: string;
    to_date: string;
    reason: string;
    proof_url: string;
  }) => {
    return fetchWithAuth('/student/permissions/apply', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getMyStudentPermissions: async (rollNumber?: string) => {
    const query = rollNumber ? `?rollNumber=${encodeURIComponent(rollNumber)}` : '';
    return fetchWithAuth(`/student/permissions/my-history${query}`);
  },

  getHodStudentPermissions: async () => {
    return fetchWithAuth('/hod/permissions/students');
  },

  updateStudentPermissionStatus: async (id: string, status: 'Approved' | 'Rejected', hod_remarks?: string) => {
    return fetchWithAuth(`/hod/permissions/students/${encodeURIComponent(id)}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, hod_remarks }),
    });
  },

  deleteHodStudentPermission: async (id: string): Promise<{ success: boolean; message: string }> => {
    return fetchWithAuth(`/hod/permissions/students/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // ── MODULE: First Year Bulk Onboarding ────────────────────────────────────
  generateFirstYearRollNumbers: async (students: any[], batch_year?: string | number) => {
    return fetchWithAuth('/first-year/generate-roll-numbers', {
      method: 'POST',
      body: JSON.stringify({ students, batch_year }),
    });
  },

  bulkCreateFirstYearStudents: async (students: any[]) => {
    return fetchWithAuth('/first-year/bulk-create', {
      method: 'POST',
      body: JSON.stringify({ students }),
    });
  },

  getFirstYearStudents: async (dept?: string, batch_year?: string) => {
    const params = new URLSearchParams();
    if (dept) params.set('dept', dept);
    if (batch_year) params.set('batch_year', batch_year);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return fetchWithAuth(`/first-year/students${qs}`);
  },

  // ── MODULE: Subject Master List (admin/subjects.php equivalent) ────────────
  getMasterSubjects: async (semester?: string, department?: string): Promise<any[]> => {
    const query = new URLSearchParams();
    if (semester && semester !== 'All') query.append('semester', semester);
    if (department && department !== 'All') query.append('department', department);
    // Always add _t to bust browser GET cache
    query.append('_t', String(Date.now()));
    const qs = `?${query.toString()}`;
    const res = await fetchWithAuth(`/subjects/master${qs}`, { cache: 'no-store' } as any);
    if (Array.isArray(res)) return res;
    if (res && Array.isArray(res.rows)) return res.rows;
    if (res && Array.isArray(res.data)) return res.data;
    console.warn('[API] getMasterSubjects unexpected response shape:', res);
    return [];
  },

  /** Many catalog subjects from a workbook; dry_run gives the preview without saving */
  importMasterSubjects: async (body: { sheets: { name: string; cells: unknown[][] }[]; defaults?: { semester_label?: string; regulation?: string; department?: string }; dry_run?: boolean }): Promise<any> =>
    fetchWithAuth('/subjects/master/import', { method: 'POST', body: JSON.stringify(body) }),
  createMasterSubject: async (data: {
    semester_label: string;
    subject_code: string;
    subject_name: string;
    short_name?: string;
    subject_type?: string;
    department?: string;
    regulation?: string;
  }): Promise<any> => {
    return fetchWithAuth('/subjects/master', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateMasterSubject: async (id: string, data: {
    semester_label?: string;
    subject_code?: string;
    subject_name?: string;
    short_name?: string;
    subject_type?: string;
    department?: string;
    regulation?: string;
  }): Promise<any> => {
    return fetchWithAuth(`/subjects/master/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteMasterSubject: async (id: string): Promise<{ success: boolean; message: string }> => {
    return fetchWithAuth(`/subjects/master/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Certification Search & Credly Sync
  getCertificationsSummary: async (params?: { department?: string; year?: string; section?: string; issuer?: string }): Promise<any[]> => {
    const sp = new URLSearchParams();
    if (params?.department) sp.append('department', params.department);
    if (params?.year) sp.append('year', params.year);
    if (params?.section) sp.append('section', params.section);
    if (params?.issuer) sp.append('issuer', params.issuer);
    const qs = sp.toString();
    return fetchWithAuth(`/certifications/summary${qs ? `?${qs}` : ''}`);
  },

  searchCertifications: async (query: string, params?: { department?: string; year?: string; section?: string }): Promise<any[]> => {
    const sp = new URLSearchParams();
    sp.append('q', query);
    if (params?.department) sp.append('department', params.department);
    if (params?.year) sp.append('year', params.year);
    if (params?.section) sp.append('section', params.section);
    return fetchWithAuth(`/certifications/search?${sp.toString()}`);
  },

  getCertifiedStudents: async (certName: string, params?: { department?: string; year?: string; section?: string; search?: string }): Promise<any[]> => {
    const sp = new URLSearchParams();
    sp.append('cert_name', certName);
    if (params?.department) sp.append('department', params.department);
    if (params?.year) sp.append('year', params.year);
    if (params?.section) sp.append('section', params.section);
    if (params?.search) sp.append('search', params.search);
    return fetchWithAuth(`/certifications/students?${sp.toString()}`);
  },

  syncCredlyCertifications: async (data: { roll_number?: string; credly_profile_url?: string }): Promise<any> => {
    return fetchWithAuth('/certifications/credly/sync', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // Student Internships
  getInternships: async (): Promise<any[]> => {
    return fetchWithAuth('/internships');
  },

  createInternship: async (data: any): Promise<any> => {
    return fetchWithAuth('/internships', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  verifyInternship: async (id: string, data: { verification_status: 'verified' | 'rejected' | 'pending'; remarks?: string }): Promise<any> => {
    return fetchWithAuth(`/internships/${encodeURIComponent(id)}/verify`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // ── Resume Builder ─────────────────────────────────────────────────────────
  getResumeData: async (id: string): Promise<any> => {
    return fetchWithAuth(`/students/${encodeURIComponent(id)}/resume-data`);
  },

  upsertResumeData: async (id: string, data: any): Promise<any> => {
    return fetchWithAuth(`/students/${encodeURIComponent(id)}/resume-data`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  getResumeFull: async (id: string): Promise<any> => {
    return fetchWithAuth(`/students/${encodeURIComponent(id)}/resume-full`);
  },

  // ── Broadcast & Targeted Notifications ─────────────────────────────────────
  getBroadcastNotifications: async (): Promise<BroadcastNotification[]> => {
    return fetchWithAuth('/notifications/my');
  },

  getPendingPopupNotifications: async (): Promise<BroadcastNotification[]> => {
    return fetchWithAuth('/notifications/pending-popup');
  },

  dismissPopupNotification: async (id: string): Promise<{ success: boolean; message?: string }> => {
    return fetchWithAuth(`/notifications/${encodeURIComponent(id)}/dismiss-popup`, {
      method: 'POST',
    });
  },

  markNotificationRead: async (id: string): Promise<{ success: boolean; message?: string }> => {
    return fetchWithAuth(`/notifications/${encodeURIComponent(id)}/mark-read`, {
      method: 'POST',
    });
  },

  markAllNotificationsRead: async (): Promise<{ success: boolean; count?: number }> => {
    return fetchWithAuth('/notifications/mark-all-read', {
      method: 'POST',
    });
  },

  createBroadcastNotification: async (data: CreateBroadcastPayload): Promise<BroadcastNotification> => {
    return fetchWithAuth('/notifications/broadcast', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getSentBroadcastNotifications: async (): Promise<BroadcastNotification[]> => {
    return fetchWithAuth('/notifications/sent');
  },

  deleteBroadcastNotification: async (id: string): Promise<{ success: boolean; message?: string }> => {
    return fetchWithAuth(`/notifications/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getUnregisteredStudents: async (
    department?: string
  ): Promise<{ total: number; department: string; students: UnregisteredStudent[] }> => {
    const q = department && department !== 'All' ? `?department=${encodeURIComponent(department)}` : '';
    return fetchWithAuth(`/admin/unregistered-students${q}`);
  },

  async getNotPostedRange(params: { from: string; to: string; department?: string; semester?: string; section?: string }) {
    const p = new URLSearchParams();
    p.set('from', params.from);
    p.set('to', params.to);
    if (params.department) p.set('department', params.department);
    if (params.semester) p.set('semester', params.semester);
    if (params.section) p.set('section', params.section);
    return fetchWithAuth(`/attendance/not-posted?${p.toString()}`);
  },

  async submitNoClassRequest(data: { date: string; semester_label: string; department: string; section: string; subject_name: string; period_start: number; reason: string }) {
    return fetchWithAuth('/attendance/no-class-request', { method: 'POST', body: JSON.stringify(data) });
  },

  async getNoClassRequests(status?: string) {
    const q = status ? `?status=${status}` : '';
    return fetchWithAuth(`/attendance/no-class-requests${q}`);
  },

  async approveNoClassRequest(id: number) {
    return fetchWithAuth(`/attendance/no-class-requests/${id}/approve`, { method: 'PATCH' });
  },

  async rejectNoClassRequest(id: number, reject_reason: string) {
    return fetchWithAuth(`/attendance/no-class-requests/${id}/reject`, { method: 'PATCH', body: JSON.stringify({ reject_reason }) });
  },

  async sendAttendanceReminder(data: { faculty_email: string; date: string; period_start: number; subject_name: string; section: string; semester_label: string }) {
    return fetchWithAuth('/attendance/send-reminder', { method: 'POST', body: JSON.stringify(data) });
  },

  async getMonthlyAttendanceReport(params: { month: string; department?: string; semester?: string }) {
    const p = new URLSearchParams();
    p.set('month', params.month);
    if (params.department) p.set('department', params.department);
    if (params.semester) p.set('semester', params.semester);
    return fetchWithAuth(`/attendance/monthly-report?${p.toString()}`);
  },

  // ── Faculty API Score ──────────────────────────────────────────────────────
  async getFacultyApiScore(email: string) {
    return fetchWithAuth(`/faculty/${encodeURIComponent(email)}/api-score`);
  },

  async getFacultyApiScores(params?: { department?: string }) {
    const q = params?.department ? `?department=${encodeURIComponent(params.department)}` : '';
    return fetchWithAuth(`/faculty/api-scores${q}`);
  },

  async submitFacultyDuty(email: string, data: {
    duty_type: string;
    title: string;
    description?: string;
    duty_date: string;
    proof_url?: string;
  }) {
    return fetchWithAuth(`/faculty/${encodeURIComponent(email)}/api-duties`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async getFacultyDuties(email: string) {
    return fetchWithAuth(`/faculty/${encodeURIComponent(email)}/api-duties`);
  },

  async approveFacultyDuty(id: number, points_awarded?: number) {
    return fetchWithAuth(`/faculty/api-duties/${id}/approve`, {
      method: 'PATCH',
      body: JSON.stringify({ points_awarded }),
    });
  },

  async rejectFacultyDuty(id: number, reject_reason: string) {
    return fetchWithAuth(`/faculty/api-duties/${id}/reject`, {
      method: 'PATCH',
      body: JSON.stringify({ reject_reason }),
    });
  },

  async getPendingFacultyDuties() {
    return fetchWithAuth('/faculty/api-duties/pending');
  },

  // ── Bulk Document ZIP Download ─────────────────────────────────────────────
  async getDocumentZipUrls(params: { academic_year?: string; department?: string; doc_type?: string }) {
    const p = new URLSearchParams();
    if (params.academic_year) p.set('academic_year', params.academic_year);
    if (params.department) p.set('department', params.department);
    if (params.doc_type) p.set('doc_type', params.doc_type);
    return fetchWithAuth(`/documents/download-zip-urls?${p.toString()}`);
  },
};


