import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import { BookOpen, Users, Clock, Trash2, Plus, Upload, Search, Edit2, Check, X, RotateCcw } from 'lucide-react';
import { api } from '../../../lib/api';
import { VALID_DEPARTMENT_NAMES } from '../../../lib/validation/auth';
import { useAuth } from '../../../context/AuthContext';

import { BouncingDots } from '../../../components/common/BouncingDots';
import { SubjectImport } from './SubjectImport';
import { AcademicYearPicker } from '../../../components/common/AcademicYearPicker';
import { shiftAY, useViewAY } from '../../../lib/academicYear';
const DEPARTMENTS = VALID_DEPARTMENT_NAMES;
const SEMESTERS = ['1-1','1-2','2-1','2-2','3-1','3-2','4-1','4-2'];
const SECTIONS = ['A','B','C','D','E'];
const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const PERIODS = [1,2,3,4,5,6,7];
const PERIOD_TIMES: Record<number,string> = {
  1:'09:00–09:50',2:'09:50–10:40',3:'10:55–11:45',
  4:'11:45–12:35',5:'01:50–02:40',6:'02:40–03:30',7:'03:30–04:20'
};

type TabId = 'subjects'|'allotment'|'roster'|'timetable';

const StatusMsg:React.FC<{msg:{type:string;message:string}|null}> = ({msg}) => {
  if(!msg) return null;
  return (
    <div className={`p-3 rounded-xl text-xs font-bold border ${msg.type==='success'?'bg-emerald-50 text-emerald-700 border-emerald-200':'bg-rose-50 text-rose-700 border-rose-200'}`}>
      {msg.message}
    </div>
  );
};

export const AttendanceSetupPage: React.FC = () => {
  // Deep link from the sidebar: /admin/dashboard?tab=attendance&sub=allotment|roster|timetable|subjects
  const [searchParams] = useSearchParams();
  const subParam = searchParams.get('sub') as TabId | null;
  const [tab, setTab] = useState<TabId>(subParam && ['subjects', 'allotment', 'roster', 'timetable'].includes(subParam) ? subParam : 'subjects');
  useEffect(() => {
    if (subParam && ['subjects', 'allotment', 'roster', 'timetable'].includes(subParam)) setTab(subParam);
  }, [subParam]);
  const qc = useQueryClient();
  const { user } = useAuth();
  // isSuperAdmin = truly global admin (department='*'); dept admins (admin-EEE) are scoped like HOD
  const isSuperAdmin = user?.isSuperAdmin === true || user?.department === '*';
  const isAdmin = isSuperAdmin; // kept as alias for JSX conditionals below
  const userDept = (isSuperAdmin ? '' : user?.department) || 'CSE';

  // ── TAB 1: SUBJECT MASTER ──────────────────────────────────────────────────
  const [subSearch, setSubSearch] = useState('');
  const [subSemFilter, setSubSemFilter] = useState('');
  const [subDeptFilter, setSubDeptFilter] = useState('');
  // Lock non-admin to their own dept (populated via useEffect below)
  const [subForm, setSubForm] = useState({ semester_label:'', department:'CSE', subject_code:'', subject_name:'', short_name:'', subject_type:'Theory' as 'Theory'|'Lab', regulation:'R22' });
  const [subStatus, setSubStatus] = useState<{type:string;message:string}|null>(null);
  const [editingSubId, setEditingSubId] = useState<string|null>(null);
  const [localSubjects, setLocalSubjects] = useState<any[]>([]);

  const [masterFetchTs, setMasterFetchTs] = useState(0);

  const { data: rawMasterSubjects = [], refetch: refetchMaster, isLoading: isMasterLoading, error: masterError } = useQuery({
    queryKey: ['masterSubjects', masterFetchTs],
    queryFn: async () => {
      const result = await api.getMasterSubjects(undefined, isSuperAdmin ? undefined : userDept);
      if (Array.isArray(result) && result.length > 0) {
        setLocalSubjects(result);
      }
      return result;
    },
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const masterSubjects = localSubjects.length > 0 ? localSubjects : (Array.isArray(rawMasterSubjects) ? rawMasterSubjects : []);
  const filteredSubjects = masterSubjects.filter((s: any) =>
    (!subSemFilter || s.semester_label === subSemFilter) &&
    (!subDeptFilter || s.department === subDeptFilter) &&
    (!subSearch || s.subject_name?.toLowerCase().includes(subSearch.toLowerCase()) || s.subject_code?.toLowerCase().includes(subSearch.toLowerCase()))
  );

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubStatus(null);
    try {
      if (editingSubId) {
        const updated = await api.updateMasterSubject(editingSubId, subForm);
        setSubStatus({ type: 'success', message: 'Subject updated in master catalog.' });
        setLocalSubjects(prev => prev.map(s => s.id === editingSubId ? { ...s, ...subForm, ...(updated || {}) } : s));
        setEditingSubId(null);
      } else {
        const created = await api.createMasterSubject(subForm);
        setSubStatus({ type: 'success', message: 'Subject added to master catalog.' });
        const newObj = (created && created.id) ? created : { id: 'ms_' + Date.now(), ...subForm };
        setLocalSubjects(prev => [newObj, ...prev.filter(s => s.id !== newObj.id)]);
      }
      setSubSemFilter('');
      setSubDeptFilter('');
      setSubSearch('');
      setSubForm({ semester_label: '', department: 'CSE', subject_code: '', subject_name: '', short_name: '', subject_type: 'Theory', regulation: 'R22' });
      setMasterFetchTs(Date.now());
      refetchMaster();
    } catch (err: any) {
      setSubStatus({ type: 'error', message: err.message || 'Failed to save subject.' });
    }
  };

  const handleDeleteSubject = async (id: string) => {
    if (!window.confirm('Are you sure you want to remove this subject from the master catalog?')) return;
    try {
      setLocalSubjects(prev => prev.filter(s => s.id !== id));
      await api.deleteMasterSubject(id);
      setMasterFetchTs(Date.now());
      refetchMaster();
    } catch (err: any) {
      alert(err.message || 'Failed to delete subject.');
    }
  };

  // ── TAB 2: FACULTY ALLOTMENT ───────────────────────────────────────────────
  const { ay: viewYear } = useViewAY();
  const [copyingYear, setCopyingYear] = useState(false);
  const [allotSem, setAllotSem] = useState('');
  const [allotDept, setAllotDept] = useState('CSE'); // synced to userDept for non-admin via useEffect
  const [allotSection, setAllotSection] = useState('A');
  const [allotSubjectId, setAllotSubjectId] = useState('');
  const [allotFaculty, setAllotFaculty] = useState('');
  const [allotCoFaculty, setAllotCoFaculty] = useState('');
  const [allotStatus, setAllotStatus] = useState<{type:string;message:string}|null>(null);

  const {data:rawAllotments=[]} = useQuery({ queryKey:['attendanceAllotments',allotSem,allotDept,viewYear], queryFn:()=>api.getAllotments(allotSem||undefined,allotDept||undefined).catch(()=>[]) });
  const allAllotments = Array.isArray(rawAllotments)?rawAllotments:[];
  const [allotSearch, setAllotSearch] = useState('');
  const allotments = allotSearch.trim()
    ? allAllotments.filter((a:any)=>`${a.faculty_name} ${a.faculty_email} ${a.subject_name} ${a.section} ${a.semester_label} ${a.co_faculty_name||''}`.toLowerCase().includes(allotSearch.trim().toLowerCase()))
    : allAllotments;
  // Timetable slots left behind by allotments deleted earlier (subject keeps showing for the faculty)
  const {data:orphanSlots=[], refetch:refetchOrphans} = useQuery<any[]>({ queryKey:['orphanTimetableSlots'], queryFn:()=>api.getOrphanTimetableSlots().catch(()=>[]) });
  const [orphanBusy, setOrphanBusy] = useState(false);
  const removeOrphans = async (ids:string[]) => {
    if(!ids.length) return;
    if(!window.confirm(`Remove ${ids.length} leftover timetable slot${ids.length===1?'':'s'}? The subject will stop showing in that faculty's timetable and not-posted list.`)) return;
    setOrphanBusy(true);
    try {
      for (const id of ids) await api.deleteTimetableEntry(id);
      setAllotStatus({type:'success',message:`Removed ${ids.length} leftover timetable slot${ids.length===1?'':'s'}.`});
    } catch(err:any) { setAllotStatus({type:'error',message:err.message||'Could not remove the slots.'}); }
    finally { setOrphanBusy(false); refetchOrphans(); qc.invalidateQueries({queryKey:['attendanceTimetable']}); }
  };
  const {data:rawFacultyList=[]} = useQuery({ queryKey:['allFaculty'], queryFn:()=>api.getAllFaculty().catch(()=>[]) });
  const facultyList = Array.isArray(rawFacultyList)?rawFacultyList:[];
  const subjectsForAllot = masterSubjects.filter((s:any)=>!allotSem||s.semester_label===allotSem);

  const handleAllot = async (e:React.FormEvent) => {
    e.preventDefault();
    const sub = masterSubjects.find((s:any)=>s.id===allotSubjectId);
    if(!sub||!allotFaculty) { setAllotStatus({type:'error',message:'Select a subject and faculty.'}); return; }
    const faculty = facultyList.find((f:any)=>f.email===allotFaculty);
    const isLab = sub.subject_type === 'Lab';
    const coFaculty = isLab && allotCoFaculty ? facultyList.find((f:any)=>f.email===allotCoFaculty) : null;
    if (coFaculty && coFaculty.email === allotFaculty) { setAllotStatus({type:'error',message:'Co-faculty must be different from the main faculty.'}); return; }
    try {
      await api.createSingleAllotment({ semester:allotSem||sub.semester_label, department:allotDept, section:allotSection, subject_name:sub.subject_name, subject_type:sub.subject_type, faculty_name:faculty?.name||allotFaculty, faculty_email:allotFaculty, academic_year: viewYear,
        ...(coFaculty ? { co_faculty_email: coFaculty.email, co_faculty_name: coFaculty.name || coFaculty.email } : {}) });
      qc.invalidateQueries({queryKey:['attendanceAllotments']});
      setAllotStatus({type:'success',message: coFaculty ? 'Lab allotted with co-faculty. Only the main faculty posts attendance; both get the lab hours in workload.' : 'Allotment created.'});
      setAllotSubjectId(''); setAllotFaculty(''); setAllotCoFaculty('');
    } catch(err:any) { setAllotStatus({type:'error',message:err.message||'Failed.'}); }
  };

  const handleDeleteAllotment = async (id:string) => {
    if(!window.confirm('Remove this allotment? Its timetable slots for this class are removed too.')) return;
    try {
      let r:any;
      try { r = await api.deleteAllotment(id); }
      catch (err:any) {
        if (err?.body?.code !== 'HAS_ATTENDANCE') throw err;
        // the subject already has attendance: deleting it deletes that attendance too, so ask for the subject name
        const a:any = rawAllotments.find((x:any)=>x.id===id);
        const typed = window.prompt(`${err.message}\n\nThis cannot be undone. Type the subject name (${a?.subject_name||''}) to delete it with its attendance:`);
        if (typed === null) return;
        if (typed.trim().toLowerCase() !== String(a?.subject_name||'').trim().toLowerCase()) { setAllotStatus({type:'error',message:'The subject name did not match, so nothing was deleted.'}); return; }
        r = await api.deleteAllotment(id, true);
      }
      qc.invalidateQueries({queryKey:['attendanceAllotments']});
      qc.invalidateQueries({queryKey:['orphanTimetableSlots']});
      qc.invalidateQueries({queryKey:['attendanceTimetable']});
      setAllotStatus({type:'success',message:r?.message||'Allotment removed.'});
    } catch(err:any) { setAllotStatus({type:'error',message:err.message||'Failed to delete allotment.'}); }
  };

  const handleBulkAllotUpload = (e:React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const wb = XLSX.read(evt.target?.result,{type:'binary'});
        const rows:any[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
        if(rows.length===0){setAllotStatus({type:'error',message:'No rows found in the uploaded file.'});return;}
        const result = await api.uploadAllotments(allotSem, rows.map(r=>({ subject_name:r['Subject Name']||r['subject_name']||'', subject_type:(r['Subject Type']||'Theory').toLowerCase().includes('lab')?'Lab':'Theory', faculty_email:r['Faculty Email']||r['faculty_email']||'', faculty_name:r['Faculty Name']||r['faculty_name']||'', section:r['Section']||allotSection, department:allotDept,
          co_faculty_email:r['Co-Faculty Email']||r['Co Faculty Email']||r['co_faculty_email']||'', co_faculty_name:r['Co-Faculty Name']||r['Co Faculty Name']||r['co_faculty_name']||'' })), viewYear);
        qc.invalidateQueries({queryKey:['attendanceAllotments']});
        // BUG-14 fix: show real imported/error counts from backend response
        const imported = result?.importedCount ?? result?.addedCount ?? rows.length;
        const errCount = result?.errorsCount ?? 0;
        setAllotStatus({type:errCount>0?'error':'success',message:`${imported} allotments imported${errCount>0?`, ${errCount} failed — check console for details`:'.'}` });
        if(errCount>0 && result?.errors) console.warn('[Allotment Upload Errors]', result.errors);
      } catch(err:any){setAllotStatus({type:'error',message:err.message||'Bulk upload failed.'});}
    };
    reader.readAsBinaryString(file);
  };

  // ── TAB 3: STUDENT ROSTER ──────────────────────────────────────────────────
  const [rosterAllotId, setRosterAllotId] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [studentName, setStudentName] = useState('');
  const [joiningDate, setJoiningDate] = useState('');
  const [rosterStatus, setRosterStatus] = useState<{type:string;message:string}|null>(null);

  const {data:rawRoster=[]} = useQuery({ queryKey:['attendanceRoster',rosterAllotId], queryFn:()=>rosterAllotId?api.getRoster(rosterAllotId).catch(()=>[]):Promise.resolve([]), enabled:Boolean(rosterAllotId) });
  const roster = Array.isArray(rawRoster)?rawRoster:[];

  const handleAddStudent = async (e:React.FormEvent) => {
    e.preventDefault();
    if(!rosterAllotId||!rollNo) { setRosterStatus({type:'error',message:'Select subject and enter roll number.'}); return; }
    try {
      await api.createSingleRosterStudent({ allotment_id:rosterAllotId, roll_number:rollNo.trim().toUpperCase(), student_name:studentName.trim(), joining_date:joiningDate||undefined });
      qc.invalidateQueries({queryKey:['attendanceRoster']});
      setRosterStatus({type:'success',message:`${rollNo.toUpperCase()} enrolled.`});
      setRollNo(''); setStudentName(''); setJoiningDate('');
    } catch(err:any) { setRosterStatus({type:'error',message:err.message||'Failed.'}); }
  };

  const handleBulkRosterUpload = (e:React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if(!file||!rosterAllotId) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const wb = XLSX.read(evt.target?.result,{type:'binary'});
        const rows:any[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
        if(rows.length===0){setRosterStatus({type:'error',message:'No rows found in the uploaded file.'});return;}
        const result = await api.uploadRoster(rosterAllotId, rows.map(r=>({ roll_number:String(r['Roll Number']||r['roll_number']||r['Roll No']||'').trim().toUpperCase(), student_name:r['Student Name']||r['student_name']||'', joining_date:r['Joining Date']||undefined })));
        qc.invalidateQueries({queryKey:['attendanceRoster']});
        // BUG-14 fix: show real added/error counts from backend response
        const added = result?.addedCount ?? rows.length;
        const errCount = result?.errorsCount ?? 0;
        setRosterStatus({type:errCount>0?'error':'success',message:`${added} students enrolled${errCount>0?`, ${errCount} failed — check console for details`:'.'}` });
        if(errCount>0 && result?.errors) console.warn('[Roster Upload Errors]', result.errors);
      } catch(err:any){setRosterStatus({type:'error',message:err.message||'Bulk roster upload failed.'});}
    };
    reader.readAsBinaryString(file);
  };

  // ── TAB 4: TIMETABLE ──────────────────────────────────────────────────────
  const [ttSem, setTtSem] = useState('');
  const [ttDept, setTtDept] = useState('CSE'); // synced to userDept for non-admin via useEffect

  // ── Dept scoping: only super-admin (dept='*') sees all departments ─────────
  React.useEffect(() => {
    if (!isSuperAdmin && userDept) {
      setSubDeptFilter(userDept);
      setAllotDept(userDept);
      setTtDept(userDept);
    }
  }, [isSuperAdmin, userDept]);

  const [ttSection, setTtSection] = useState('A');
  const [ttDay, setTtDay] = useState('Monday');
  const [ttPeriod, setTtPeriod] = useState(1);
  const [ttSubject, setTtSubject] = useState('');
  const [ttFacEmail, setTtFacEmail] = useState('');
  const [ttNumPeriods, setTtNumPeriods] = useState(1);
  const [ttRoom, setTtRoom] = useState('');
  const [ttStatus, setTtStatus] = useState<{type:string;message:string}|null>(null);
  const [clashResult, setClashResult] = useState<any>(null);
  const [clashLoading, setClashLoading] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');

  // BUG-11 fix: use a separate allotments query keyed on ttSem/ttDept (independent of Tab 2 state)
  const {data:rawTtAllotments=[]} = useQuery({ queryKey:['ttAllotments',ttSem,ttDept], queryFn:()=>api.getAllotments(ttSem||undefined,ttDept||undefined).catch(()=>[]) });
  const ttAllotments = Array.isArray(rawTtAllotments)?rawTtAllotments:[];

  const {data:rawTT=[]} = useQuery({ queryKey:['attendanceTimetable',ttSem,ttDept,ttSection], queryFn:()=>api.getTimetable({semester:ttSem||undefined,department:ttDept||undefined,section:ttSection||undefined}).catch(()=>[]) });
  const timetable = Array.isArray(rawTT)?rawTT:[];

  const ttGrid = useMemo(()=>{
    const grid:Record<string,Record<number,any>> = {};
    DAYS.forEach(d=>{ grid[d]={}; PERIODS.forEach(p=>{ grid[d][p]=null; }); });
    timetable
      .filter((t:any)=>(!ttSem||t.semester_label===ttSem)&&(!ttSection||t.section===ttSection))
      .forEach((t:any)=>{
        if(!grid[t.day_of_week]) return;
        const span = Math.max(1, parseInt(t.num_periods||1));
        // Store slot at period_start with its span
        grid[t.day_of_week][t.period_start] = { ...t, _span: span };
        // Mark subsequent spanned cells so renderer skips them
        for(let s=1; s<span; s++){
          const p = t.period_start + s;
          if(p<=7) grid[t.day_of_week][p] = { _spanned: true };
        }
      });
    return grid;
  },[timetable,ttSem,ttSection]);

  // Lab or theory, from the subject catalog (or the allotment) — labs are usually 3 hours
  const ttSubjectType: 'Lab' | 'Theory' = (() => {
    const m = masterSubjects.find((x: any) => x.subject_name === ttSubject && (!ttSem || x.semester_label === ttSem));
    const a = ttAllotments.find((x: any) => x.subject_name === ttSubject);
    return String(m?.subject_type || a?.subject_type || '').toLowerCase().includes('lab') ? 'Lab' : 'Theory';
  })();
  const handleSaveSlot = async (e:React.FormEvent) => {
    e.preventDefault();
    if(!ttSubject||!ttFacEmail) { setTtStatus({type:'error',message:'Subject and Faculty Email required.'}); return; }
    try {
      const r:any = await api.uploadTimetable(ttSem,ttSection,ttDept,[{ day_of_week:ttDay, period_start:ttPeriod, num_periods:ttNumPeriods, subject_name:ttSubject, subject_type:ttSubjectType, faculty_email:ttFacEmail, room_no:ttRoom }]);
      qc.invalidateQueries({queryKey:['attendanceTimetable']});
      const joined = (r?.merged || []).length ? ` Joined back-to-back periods into one class: ${r.merged.join('; ')}.` : '';
      const warn = (r?.warnings || []).length ? ` Check: ${r.warnings.join(' ')}` : '';
      setTtStatus({type: warn ? 'error' : 'success', message:`Slot saved: ${ttDay} P${ttPeriod}.${joined}${warn}`});
      setTtSubject(''); setTtFacEmail(''); setTtRoom('');
      // ATT-BUG-11 fix: clear stale clash result after successful save
      setClashResult(null);
      setOverrideReason('');
    } catch(err:any) { setTtStatus({type:'error',message:err.message||'Failed.'}); }
  };

  // Auto clash-check when faculty/day/period/room changes
  React.useEffect(() => {
    if (!ttSem || !ttDept || !ttSection || !ttDay || !ttPeriod || !ttFacEmail) {
      setClashResult(null);
      return;
    }
    const timer = setTimeout(async () => {
      setClashLoading(true);
      try {
        const result = await (api as any).checkTimetableClash({
          semester_label: ttSem,
          department: ttDept,
          section: ttSection,
          day_of_week: ttDay,
          period_start: Number(ttPeriod),
          num_periods: Number(ttNumPeriods) || 1,
          faculty_email: ttFacEmail,
          room_no: ttRoom || undefined,
        });
        setClashResult(result);
      } catch {
        setClashResult(null);
      } finally {
        setClashLoading(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [ttSem, ttDept, ttSection, ttDay, ttPeriod, ttNumPeriods, ttFacEmail, ttRoom]);

  const TABS: {id:TabId;label:string;icon:React.ReactNode}[] = [
    {id:'subjects',label:'📚 Subject Master',icon:<BookOpen className="w-3.5 h-3.5"/>},
    {id:'allotment',label:'👨‍🏫 Faculty Allotment',icon:<Users className="w-3.5 h-3.5"/>},
    {id:'roster',label:'👥 Student Roster',icon:<Users className="w-3.5 h-3.5"/>},
    {id:'timetable',label:'🕒 Timetable',icon:<Clock className="w-3.5 h-3.5"/>},
  ];

  return (
    <div className="space-y-5">
      {/* Tab Nav */}
      <div className="flex gap-1 border-b border-borderLine overflow-x-auto pb-0">
        {TABS.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all -mb-px ${tab===t.id?'border-brand-primary text-brand-primary bg-brand-soft':'border-transparent text-textSecondary hover:text-textPrimary hover:bg-surface-2'}`}>
            {t.icon}{t.label}
          </button>
        ))}
      </div>

      {/* ── TAB 1: SUBJECT MASTER ── */}
      {tab==='subjects' && (
        <div className="space-y-4">
          <form onSubmit={handleAddSubject} className="bg-surface border border-borderLine rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-textPrimary">{editingSubId?'Edit Subject':'Add Subject to Master Catalog'}</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <select value={subForm.semester_label} onChange={e=>setSubForm(f=>({...f,semester_label:e.target.value}))} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold" required>
                <option value="">Class *</option>{SEMESTERS.map(s=><option key={s}>{s}</option>)}
              </select>
              {isAdmin ? (
              <select value={subForm.department} onChange={e=>setSubForm(f=>({...f,department:e.target.value}))} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold" required>
                {DEPARTMENTS.map(d=><option key={d} value={d}>{d}</option>)}
              </select>
            ) : (
              <span className="px-3 py-1.5 text-xs font-bold rounded-xl bg-brand-primary/10 text-brand-primary border border-brand-primary/20">{userDept}</span>
            )}
              <input value={subForm.subject_code} onChange={e=>setSubForm(f=>({...f,subject_code:e.target.value}))} placeholder="Subject Code *" className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none" required/>
              <input value={subForm.subject_name} onChange={e=>setSubForm(f=>({...f,subject_name:e.target.value}))} placeholder="Subject Title *" className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none" required/>
              <input value={subForm.short_name} onChange={e=>setSubForm(f=>({...f,short_name:e.target.value}))} placeholder="Short Name" className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none"/>
              <select value={subForm.subject_type} onChange={e=>setSubForm(f=>({...f,subject_type:e.target.value as any}))} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold">
                <option>Theory</option><option>Lab</option>
              </select>
              <input value={subForm.regulation} onChange={e=>setSubForm(f=>({...f,regulation:e.target.value}))} placeholder="Regulation (e.g. R22)" className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none"/>
              <div className="flex gap-2">
                <button type="submit" className="flex-1 px-4 py-2 bg-brand-primary hover:opacity-90 text-white font-bold text-xs rounded-xl">{editingSubId?'Update':'Add Subject'}</button>
                {editingSubId&&<button type="button" onClick={()=>{setEditingSubId(null);setSubForm({semester_label:'',department:'CSE',subject_code:'',subject_name:'',short_name:'',subject_type:'Theory',regulation:'R22'});}} className="px-3 py-2 text-xs font-bold text-textSecondary border border-borderLine rounded-xl hover:bg-surface-2">Cancel</button>}
              </div>
            </div>
            <StatusMsg msg={subStatus}/>
          </form>

          <SubjectImport isSuperAdmin={isSuperAdmin} userDept={userDept} departments={DEPARTMENTS}
            onDone={()=>{ setSubSemFilter(''); setSubDeptFilter(''); setSubSearch(''); setMasterFetchTs(Date.now()); refetchMaster(); }} />

          {/* Filter + Table */}
          <div className="bg-surface border border-borderLine rounded-2xl overflow-hidden">
            <div className="p-3 border-b border-borderLine flex gap-2 flex-wrap items-center">
              <div className="relative"><Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-textMuted"/><input value={subSearch} onChange={e=>setSubSearch(e.target.value)} placeholder="Search subjects..." className="pl-8 pr-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none w-48"/></div>
              <select value={subSemFilter} onChange={e=>setSubSemFilter(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold">
                <option value="">All Classes</option>{SEMESTERS.map(s=><option key={s}>{s}</option>)}
              </select>
              {isAdmin ? (
                <select value={subDeptFilter} onChange={e=>setSubDeptFilter(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold">
                  <option value="">All Departments</option>{DEPARTMENTS.map(d=><option key={d} value={d}>{d}</option>)}
                </select>
              ) : (
                <span className="px-3 py-1.5 text-xs font-bold rounded-xl bg-brand-primary/10 text-brand-primary border border-brand-primary/20">{userDept}</span>
              )}
              <div className="ml-auto flex items-center gap-3 text-xs">
                <button type="button" onClick={()=>{setMasterFetchTs(Date.now());refetchMaster();}} className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-borderLine hover:bg-surface-2 text-textSecondary font-bold text-[11px]" title="Refresh Catalog">
                  <RotateCcw className={`w-3 h-3 ${isMasterLoading?'animate-spin text-brand-primary':''}`}/> Refresh
                </button>
                {isMasterLoading && <span className="text-blue-500 font-bold animate-pulse"><BouncingDots size="sm" className="text-brand-primary" label="Loading…" /></span>}
                {masterError && <span className="text-red-500 font-bold">Error: {String(masterError)}</span>}
                <span className="text-textMuted font-semibold">Total: <strong className="text-textPrimary">{masterSubjects.length}</strong> · Shown: <strong className="text-textPrimary">{filteredSubjects.length}</strong></span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-surface-2 border-b border-borderLine font-bold text-textSecondary uppercase text-[10px]">
                  <tr><th className="px-4 py-2.5">Class</th><th className="px-4 py-2.5">Dept</th><th className="px-4 py-2.5">Code</th><th className="px-4 py-2.5">Title</th><th className="px-4 py-2.5">Short</th><th className="px-4 py-2.5">Type</th><th className="px-4 py-2.5">Reg</th><th className="px-4 py-2.5 text-center">Actions</th></tr>
                </thead>
                <tbody className="divide-y divide-borderLine">
                  {filteredSubjects.length===0?<tr><td colSpan={8} className="p-8 text-center text-textMuted">No subjects found.</td></tr>:filteredSubjects.map((s:any)=>(
                    <tr key={s.id} className="hover:bg-surface-2 transition-colors">
                      <td className="px-4 py-2.5 font-bold">{s.semester_label}</td>
                      <td className="px-4 py-2.5">{s.department}</td>
                      <td className="px-4 py-2.5 font-mono">{s.subject_code}</td>
                      <td className="px-4 py-2.5 font-bold">{s.subject_name}</td>
                      <td className="px-4 py-2.5 text-textSecondary">{s.short_name}</td>
                      <td className="px-4 py-2.5"><span className={`px-2 py-0.5 rounded text-[10px] font-bold ${s.subject_type==='Lab'?'bg-purple-100 text-purple-700':'bg-blue-100 text-blue-700'}`}>{s.subject_type}</span></td>
                      <td className="px-4 py-2.5 text-textSecondary">{s.regulation}</td>
                      <td className="px-4 py-2.5 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button onClick={()=>{setEditingSubId(s.id);setSubForm({semester_label:s.semester_label,department:s.department,subject_code:s.subject_code,subject_name:s.subject_name,short_name:s.short_name||'',subject_type:s.subject_type,regulation:s.regulation||'R22'});setTab('subjects');}} className="text-brand-primary hover:opacity-70" title="Edit"><Edit2 className="w-3.5 h-3.5"/></button>
                          <button onClick={()=>handleDeleteSubject(s.id)} className="text-rose-500 hover:opacity-70" title="Delete"><Trash2 className="w-3.5 h-3.5"/></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: FACULTY ALLOTMENT ── */}
      {tab==='allotment' && (
        <div className="space-y-4">
          <div className="bg-surface border border-borderLine rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <AcademicYearPicker />
              <span className="text-[11px] text-textMuted">Allotments listed and added here are for <strong className="text-textPrimary tabular-nums">{viewYear}</strong>. Each year has its own rosters and attendance.</span>
            </div>
            <button type="button" disabled={copyingYear} onClick={async()=>{
                const from = shiftAY(viewYear,-1);
                if(!window.confirm(`Copy ${from}'s allotments into ${viewYear}${isAdmin && allotDept ? ` for ${allotDept}` : ''}? Same faculty, subjects and sections; nothing already allotted in ${viewYear} is duplicated. Student rosters are not copied.`)) return;
                setCopyingYear(true);
                try {
                  const r:any = await api.copyAllotmentsYear({ from, to: viewYear, department: allotDept || undefined, semester: allotSem || undefined });
                  qc.invalidateQueries({queryKey:['attendanceAllotments']});
                  setAllotStatus({type:'success',message:r?.created ? r.message : `Nothing to copy: every ${from} allotment${allotSem?` of ${allotSem}`:''} is already in ${viewYear}.`});
                } catch(err:any) { setAllotStatus({type:'error',message:err.message||'Copy failed.'}); }
                finally { setCopyingYear(false); }
              }}
              className="px-3 py-2 text-xs font-bold rounded-xl border border-borderLine text-textSecondary hover:bg-surface-2 disabled:opacity-50">
              {copyingYear ? 'Copying…' : `Copy ${shiftAY(viewYear,-1)} allotments into ${viewYear}`}
            </button>
          </div>
          <form onSubmit={handleAllot} className="bg-surface border border-borderLine rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-textPrimary">Allot Subject to Faculty</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <select value={allotSem} onChange={e=>setAllotSem(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none">
                <option value="">All Classes</option>{SEMESTERS.map(s=><option key={s}>{s}</option>)}
              </select>
{isAdmin ? (
                <select value={allotDept} onChange={e=>setAllotDept(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold">
                  <option value="">All Departments</option>{DEPARTMENTS.map(d=><option key={d} value={d}>{d}</option>)}
                </select>
              ) : (
                <span className="px-3 py-1.5 text-xs font-bold rounded-xl bg-brand-primary/10 text-brand-primary border border-brand-primary/20">{userDept}</span>
              )}
              <select value={allotSection} onChange={e=>setAllotSection(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none">
                {SECTIONS.map(s=><option key={s}>{s}</option>)}
              </select>
              <select value={allotSubjectId} onChange={e=>setAllotSubjectId(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none" required>
                <option value="">Select Subject *</option>
                {subjectsForAllot.map((s:any)=><option key={s.id} value={s.id}>{s.semester_label} — {s.subject_name}</option>)}
              </select>
              <select value={allotFaculty} onChange={e=>setAllotFaculty(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none" required>
                <option value="">Select Faculty *</option>
                {/* BUG-01 fix: show all departments' faculty with dept label */}
                {facultyList.map((f:any)=><option key={f.email} value={f.email}>{f.name||f.email} {f.department ? `(${f.department})` : ''}</option>)}
              </select>
              <button type="submit" className="px-4 py-2 bg-brand-primary text-white font-bold text-xs rounded-xl hover:opacity-90">Allot</button>
            </div>
            {masterSubjects.find((s:any)=>s.id===allotSubjectId)?.subject_type === 'Lab' && (
              <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-purple-500/5 border border-purple-500/20">
                <span className="text-xs font-bold text-purple-700 dark:text-purple-300">Lab co-faculty (optional)</span>
                <select value={allotCoFaculty} onChange={e=>setAllotCoFaculty(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none min-w-[220px]">
                  <option value="">No co-faculty</option>
                  {facultyList.filter((f:any)=>f.email!==allotFaculty).map((f:any)=><option key={f.email} value={f.email}>{f.name||f.email} {f.department ? `(${f.department})` : ''}</option>)}
                </select>
                <span className="text-[10px] text-textMuted">Co-faculty gets the lab hours in workload. Attendance is posted only by the main faculty.</span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-borderLine rounded-xl cursor-pointer hover:bg-surface-2 text-xs font-bold text-textSecondary">
                <Upload className="w-3.5 h-3.5"/>Bulk Excel Upload
                <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleBulkAllotUpload}/>
              </label>
              <span className="text-[10px] text-textMuted">Columns: Subject Name, Subject Type, Faculty Email, Faculty Name, Section, and optionally Co-Faculty Email, Co-Faculty Name (labs)</span>
            </div>
            <StatusMsg msg={allotStatus}/>
          </form>

          <div className="bg-surface border border-borderLine rounded-2xl overflow-hidden">
            <div className="p-3 border-b border-borderLine flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-xs text-textPrimary">Active Allotments ({allotments.length}{allotSearch.trim() ? ` of ${allAllotments.length}` : ''})</span>
              <input value={allotSearch} onChange={e=>setAllotSearch(e.target.value)} placeholder="Search faculty, subject, section…"
                className="px-3 py-1.5 text-xs rounded-lg border border-borderLine bg-background focus:outline-none w-60"/>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-surface-2 border-b border-borderLine font-bold text-textSecondary uppercase text-[10px]">
                  <tr><th className="px-4 py-2.5">Class</th><th className="px-4 py-2.5">Dept</th><th className="px-4 py-2.5">Section</th><th className="px-4 py-2.5">Subject</th><th className="px-4 py-2.5">Type</th><th className="px-4 py-2.5">Faculty (posts attendance)</th><th className="px-4 py-2.5">Lab Co-Faculty</th><th className="px-4 py-2.5 text-center">Remove</th></tr>
                </thead>
                <tbody className="divide-y divide-borderLine">
                  {allotments.length===0?<tr><td colSpan={8} className="p-8 text-center text-textMuted">{allotSearch.trim() ? 'No allotment matches this search for the selected semester / department.' : 'No allotments yet.'}</td></tr>:allotments.map((a:any)=>(
                    <tr key={a.id} className="hover:bg-surface-2">
                      <td className="px-4 py-2.5 font-bold">{a.semester_label}</td>
                      <td className="px-4 py-2.5">{a.department}</td>
                      <td className="px-4 py-2.5 font-bold">{a.section}</td>
                      <td className="px-4 py-2.5 font-bold">{a.subject_name}</td>
                      <td className="px-4 py-2.5"><span className={`px-2 py-0.5 rounded text-[10px] font-bold ${a.subject_type==='Lab'?'bg-purple-100 text-purple-700':'bg-blue-100 text-blue-700'}`}>{a.subject_type}</span></td>
                      <td className="px-4 py-2.5">{a.faculty_name}<br/><span className="text-textMuted text-[10px]">{a.faculty_email}</span></td>
                      <td className="px-4 py-2.5">
                        {a.subject_type==='Lab' ? (
                          <select
                            value={a.co_faculty_email||''}
                            onChange={async e=>{
                              const email = e.target.value;
                              const f = facultyList.find((x:any)=>x.email===email);
                              try {
                                await api.setAllotmentCoFaculty(a.id, email || null, f?.name);
                                qc.invalidateQueries({queryKey:['attendanceAllotments']});
                                setAllotStatus({type:'success',message: email ? `Co-faculty ${f?.name||email} added to ${a.subject_name} (${a.section}).` : `Co-faculty removed from ${a.subject_name} (${a.section}).`});
                              } catch(err:any) { setAllotStatus({type:'error',message:err.message||'Could not update co-faculty.'}); }
                            }}
                            className="px-2 py-1 text-[11px] rounded-lg border border-borderLine bg-background focus:outline-none max-w-[200px]"
                          >
                            <option value="">— None —</option>
                            {a.co_faculty_email && !facultyList.some((f:any)=>f.email===a.co_faculty_email) && <option value={a.co_faculty_email}>{a.co_faculty_name||a.co_faculty_email}</option>}
                            {facultyList.filter((f:any)=>f.email!==a.faculty_email).map((f:any)=><option key={f.email} value={f.email}>{f.name||f.email}</option>)}
                          </select>
                        ) : <span className="text-textMuted">—</span>}
                      </td>
                      <td className="px-4 py-2.5 text-center"><button onClick={()=>handleDeleteAllotment(a.id)} className="text-rose-500 hover:opacity-70"><Trash2 className="w-3.5 h-3.5"/></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {orphanSlots.length > 0 && (
            <div className="bg-surface border border-amber-300 rounded-2xl overflow-hidden">
              <div className="p-3 border-b border-amber-200 bg-amber-50 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-xs text-amber-900 dark:text-amber-200">Leftover timetable slots ({orphanSlots.length})</p>
                  <p className="text-[11px] text-amber-800 dark:text-amber-300">These subjects have no allotment for that class any more, but still show in the faculty's timetable, not-posted list and workload.</p>
                </div>
                <button disabled={orphanBusy} onClick={()=>removeOrphans(orphanSlots.map((o:any)=>o.id))}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold disabled:opacity-50">Remove all</button>
              </div>
              <div className="overflow-x-auto max-h-72">
                <table className="w-full text-xs text-left">
                  <thead className="bg-surface-2 border-b border-borderLine font-bold text-textSecondary uppercase text-[10px]">
                    <tr><th className="px-4 py-2">Faculty</th><th className="px-4 py-2">Subject</th><th className="px-4 py-2">Class</th><th className="px-4 py-2">Slot</th><th className="px-4 py-2 text-center">Remove</th></tr>
                  </thead>
                  <tbody className="divide-y divide-borderLine">
                    {orphanSlots.map((o:any)=>(
                      <tr key={o.id} className="hover:bg-surface-2">
                        <td className="px-4 py-2">{o.faculty_name||o.faculty_email}<br/><span className="text-textMuted text-[10px]">{o.faculty_email}</span></td>
                        <td className="px-4 py-2 font-bold">{o.subject_name} <span className="font-normal text-textMuted">({o.subject_type})</span></td>
                        <td className="px-4 py-2">{o.semester_label} · {o.department} · {o.section}</td>
                        <td className="px-4 py-2">{o.day_of_week}, P{o.period_start}{o.num_periods>1?`–${o.period_start+o.num_periods-1}`:''}</td>
                        <td className="px-4 py-2 text-center"><button disabled={orphanBusy} onClick={()=>removeOrphans([o.id])} className="text-rose-500 hover:opacity-70 disabled:opacity-40"><Trash2 className="w-3.5 h-3.5"/></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: STUDENT ROSTER ── */}
      {tab==='roster' && (
        <div className="space-y-4">
          <div className="bg-surface border border-borderLine rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-textPrimary">Enroll Students into Subject Roster</h3>
            <div>
              <label className="block text-[10px] font-bold text-textMuted uppercase mb-1">Select Allotted Subject</label>
              <select value={rosterAllotId} onChange={e=>setRosterAllotId(e.target.value)} className="w-full max-w-sm px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none">
                <option value="">— Choose a subject allotment —</option>
                {allotments.map((a:any)=><option key={a.id} value={a.id}>{a.semester_label} | Sec {a.section} | {a.subject_name} — {a.faculty_name}</option>)}
              </select>
            </div>
            {rosterAllotId && (
              <>
                <form onSubmit={handleAddStudent} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input value={rollNo} onChange={e=>setRollNo(e.target.value)} placeholder="Roll Number *" className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none" required/>
                  <input value={studentName} onChange={e=>setStudentName(e.target.value)} placeholder="Student Name" className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none"/>
                  <input type="date" value={joiningDate} onChange={e=>setJoiningDate(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none"/>
                  <button type="submit" className="flex items-center justify-center gap-1.5 px-4 py-2 bg-brand-primary text-white font-bold text-xs rounded-xl hover:opacity-90"><Plus className="w-3.5 h-3.5"/>Add Student</button>
                </form>
                <div className="flex items-center gap-3 flex-wrap">
                  <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-borderLine rounded-xl cursor-pointer hover:bg-surface-2 text-xs font-bold text-textSecondary w-fit">
                    <Upload className="w-3.5 h-3.5"/>Bulk Upload Excel
                    <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleBulkRosterUpload}/>
                  </label>
                  <button
                    type="button"
                    onClick={()=>{
                      const ws = XLSX.utils.json_to_sheet([
                        {'Roll Number':'22BD1A0501','Student Name':'Student One','Joining Date':''},
                        {'Roll Number':'22BD1A0502','Student Name':'Student Two','Joining Date':''},
                      ]);
                      const wb = XLSX.utils.book_new();
                      XLSX.utils.book_append_sheet(wb, ws, 'Roster');
                      XLSX.writeFile(wb, 'student_roster_template.xlsx');
                    }}
                    className="flex items-center gap-2 px-3 py-2 border border-emerald-400 text-emerald-700 dark:text-emerald-400 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-xs font-bold w-fit"
                  >
                    ⬇ Download Template
                  </button>
                </div>
                <StatusMsg msg={rosterStatus}/>
                <div className="overflow-x-auto border border-borderLine rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-surface-2 font-bold text-textSecondary uppercase text-[10px] border-b border-borderLine">
                      <tr><th className="px-4 py-2.5 w-10 text-center">#</th><th className="px-4 py-2.5">Roll No</th><th className="px-4 py-2.5">Name</th><th className="px-4 py-2.5">Joining Date</th><th className="px-4 py-2.5 text-center">Remove</th></tr>
                    </thead>
                    <tbody className="divide-y divide-borderLine">
                      {roster.length===0?<tr><td colSpan={5} className="p-6 text-center text-textMuted">No students enrolled yet.</td></tr>:roster.map((r:any,idx:number)=>(
                        <tr key={r.id} className="hover:bg-surface-2">
                          <td className="px-4 py-2.5 text-center text-textMuted">{idx+1}</td>
                          <td className="px-4 py-2.5 font-mono font-black">{r.roll_number}</td>
                          <td className="px-4 py-2.5 font-bold uppercase">{r.student_name||'—'}</td>
                          <td className="px-4 py-2.5 text-textSecondary">{r.joining_date||'—'}</td>
                          <td className="px-4 py-2.5 text-center"><button onClick={async()=>{if(!window.confirm('Remove student?'))return;await api.deleteRosterStudent(r.id);qc.invalidateQueries({queryKey:['attendanceRoster']});}} className="text-rose-500 hover:opacity-70"><Trash2 className="w-3.5 h-3.5"/></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 4: TIMETABLE ── */}
      {tab==='timetable' && (
        <div className="space-y-4">
          <form onSubmit={handleSaveSlot} className="bg-surface border border-borderLine rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-textPrimary">Add Timetable Slot</h3>
            <p className="text-[11px] text-textMuted">Back-to-back periods of the same subject, section and faculty are joined into one class automatically (for example P3 + P4 → a 2-hour class, P5–P7 → a 3-hour lab), so Take Attendance shows Hr1, Hr2 and Hr3. Classes never run across lunch.</p>
            {ttSubject && ttSubjectType === 'Lab' && ttNumPeriods === 1 && (
              <p role="alert" className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800">
                {ttSubject} is a lab but this slot is only 1 hour. Labs are usually 3 hours: choose "3 Hours (Lab)", or add the next periods for the same lab.</p>
            )}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
              <select value={ttSem} onChange={e=>setTtSem(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold">
                <option value="">Class *</option>{SEMESTERS.map(s=><option key={s} value={s}>{s}</option>)}
              </select>
              {isAdmin ? (
                <select value={ttDept} onChange={e=>setTtDept(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold">
                  <option value="">All Departments</option>{DEPARTMENTS.map(d=><option key={d} value={d}>{d}</option>)}
                </select>
              ) : (
                <span className="px-3 py-1.5 text-xs font-bold rounded-xl bg-brand-primary/10 text-brand-primary border border-brand-primary/20">{userDept}</span>
              )}
              <select value={ttSection} onChange={e=>setTtSection(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold">
                {SECTIONS.map(s=><option key={s} value={s}>Section {s}</option>)}
              </select>
              <select value={ttDay} onChange={e=>setTtDay(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold">
                {DAYS.map(d=><option key={d} value={d}>{d}</option>)}
              </select>
              <select value={ttPeriod} onChange={e=>setTtPeriod(Number(e.target.value))} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold">
                {PERIODS.map(p=><option key={p} value={p}>Period {p}</option>)}
              </select>
              <select value={ttNumPeriods} onChange={e=>setTtNumPeriods(Number(e.target.value))} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold">
                <option value={1}>1 Hour (Single)</option>
                <option value={2}>2 Hours (Double)</option>
                <option value={3}>3 Hours (Lab)</option>
              </select>
              {/* Subject dropdown from master catalog */}
              <select
                value={ttSubject}
                onChange={e => {
                  setTtSubject(e.target.value); setTtFacEmail('');
                  // labs default to 3 hours
                  const m = masterSubjects.find((x: any) => x.subject_name === e.target.value && (!ttSem || x.semester_label === ttSem));
                  if (String(m?.subject_type || '').toLowerCase().includes('lab') && ttNumPeriods === 1) setTtNumPeriods(3);
                }}
                className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold"
                required
              >
                <option value="">Select Subject *</option>
                {masterSubjects
                  .filter((s: any) => !ttSem || s.semester_label === ttSem)
                  .map((s: any) => (
                    <option key={s.id} value={s.subject_name}>
                      {s.subject_name} ({s.subject_code})
                    </option>
                  ))}
              </select>

              {/* Faculty dropdown — shows only faculty allotted to selected subject */}
              <select
                value={ttFacEmail}
                onChange={e => setTtFacEmail(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold"
                required
              >
                <option value="">
                  {ttSubject ? 'Select Faculty *' : '— Pick subject first —'}
                </option>
                {ttSubject
                  ? ttAllotments
                      .filter((a: any) =>
                        a.subject_name?.toLowerCase().trim() === ttSubject.toLowerCase().trim() &&
                        a.faculty_email
                      )
                      .filter((a: any, idx: number, arr: any[]) =>
                        arr.findIndex(x => x.faculty_email === a.faculty_email) === idx
                      )
                      .map((a: any) => (
                        <option key={a.faculty_email} value={a.faculty_email}>
                          {a.faculty_name || a.faculty_email} — Sec {a.section}
                        </option>
                      ))
                  : facultyList
                      .map((f: any) => (
                        <option key={f.email} value={f.email}>
                          {f.name} ({f.department})
                        </option>
                      ))
                }
              </select>

              <input
                value={ttRoom}
                onChange={e => setTtRoom(e.target.value)}
                placeholder="Room / Lab (optional)"
                className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold"
              />

              <button type="submit" disabled={clashLoading || (clashResult?.clashes?.some((c: any) => c.severity === 'hard') && !overrideReason)} className="col-span-2 md:col-span-4 lg:col-span-8 px-4 py-2.5 bg-brand-primary text-white font-bold text-xs rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50">Save Timetable Slot</button>
            </div>
            <StatusMsg msg={ttStatus}/>

              {/* Clash Detection Panel */}
              {clashLoading && (
                <div className="mt-3 p-3 rounded-xl border border-borderLine bg-surface text-xs text-muted flex items-center gap-2">
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg>
                  Checking for clashes…
                </div>
              )}
              {!clashLoading && clashResult && (
                <div className={`mt-3 p-3 rounded-xl border text-xs ${
                  clashResult.clashes?.some((c: any) => c.severity === 'hard')
                    ? 'border-red-300 bg-red-50 dark:bg-red-950/20'
                    : clashResult.clashes?.length > 0
                    ? 'border-amber-300 bg-amber-50 dark:bg-amber-950/20'
                    : 'border-green-300 bg-green-50 dark:bg-green-950/20'
                }`}>
                  {clashResult.clashes?.length === 0 ? (
                    <p className="text-green-700 dark:text-green-400 font-semibold">✓ No clashes — slot is free</p>
                  ) : (
                    <>
                      <p className="font-bold text-red-700 dark:text-red-400 mb-1">Clash Detected</p>
                      <ul className="space-y-1 mb-2">
                        {clashResult.clashes.map((c: any, i: number) => (
                          <li key={i} className={`flex gap-2 ${c.severity === 'hard' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`}>
                            <span>{c.severity === 'hard' ? '🔴' : '🟡'}</span>
                            <span><strong>{c.type}:</strong> {c.message}</span>
                          </li>
                        ))}
                      </ul>
                      {clashResult.clashes?.some((c: any) => c.severity === 'hard') && (
                        <div className="mt-2">
                          <p className="text-xs text-muted mb-1">Override reason (required to save despite warning):</p>
                          <input
                            value={overrideReason}
                            onChange={e => setOverrideReason(e.target.value)}
                            placeholder="Reason for override…"
                            className="w-full px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold"
                          />
                        </div>
                      )}
                    </>
                  )}
                  {clashResult.free_periods?.length > 0 && (
                    <p className="mt-2 text-xs text-muted">Free periods for this faculty today: {clashResult.free_periods.join(', ')}</p>
                  )}
                  {clashResult.free_faculty?.length > 0 && (
                    <p className="mt-1 text-xs text-muted">Free faculty for this slot: {clashResult.free_faculty.slice(0, 3).join(', ')}</p>
                  )}
                </div>
              )}
          </form>

          {/* Timetable Grid */}
          <div className="bg-surface border border-borderLine rounded-2xl overflow-hidden">
            <div className="p-3 border-b border-borderLine flex gap-3 flex-wrap">
              <select value={ttSem} onChange={e=>setTtSem(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold">
                <option value="">All Classes</option>{SEMESTERS.map(s=><option key={s}>{s}</option>)}
              </select>
              <select value={ttDept} onChange={e=>setTtDept(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold">
                {DEPARTMENTS.map(d=><option key={d} value={d}>{d}</option>)}
              </select>
              <select value={ttSection} onChange={e=>setTtSection(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-borderLine bg-background focus:outline-none font-semibold">
                {SECTIONS.map(s=><option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-surface-2 font-bold text-[10px] uppercase text-textSecondary">
                  <tr>
                    <th className="px-4 py-2.5 border-b border-r border-borderLine w-28">Day</th>
                    {PERIODS.map(p=>(
                      <th key={p} className="px-3 py-2.5 border-b border-r border-borderLine text-center min-w-[110px]">
                        <div>Period {p}</div>
                        <div className="text-[9px] font-normal text-textMuted">{PERIOD_TIMES[p]}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DAYS.map(day=>(
                    <tr key={day} className="border-b border-borderLine">
                      <td className="px-4 py-2.5 font-bold bg-surface-2 border-r border-borderLine">{day}</td>
                      {PERIODS.map(period=>{
                        const slot = ttGrid[day]?.[period];
                        // Skip cells that are covered by a multi-period colSpan
                        if(slot?._spanned) return null;
                        const span = slot?._span || 1;
                        return (
                          <td key={period} colSpan={span} className="px-2 py-2 border-r border-borderLine align-top">
                            {slot && !slot._spanned ? (
                              <div className="bg-brand-soft border border-brand-primary/20 rounded-xl p-2 space-y-1 relative group h-full">
                                <div className="text-[10px] font-black text-brand-primary truncate">{slot.subject_name}</div>
                                <div className="text-[9px] text-textSecondary truncate">{slot.faculty_email}</div>
                                {span > 1 && <div className="text-[9px] font-bold text-purple-600">Lab ({span} Hrs)</div>}
                                <button onClick={async()=>{if(!window.confirm('Delete slot?'))return;await api.deleteTimetableEntry(slot.id);qc.invalidateQueries({queryKey:['attendanceTimetable']});}} className="absolute top-1 right-1 text-rose-400 hover:text-rose-600 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <X className="w-3 h-3"/>
                                </button>
                              </div>
                            ) : <span className="text-[10px] text-textMuted opacity-30">—</span>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
