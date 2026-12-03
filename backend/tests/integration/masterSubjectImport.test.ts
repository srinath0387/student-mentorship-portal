/**
 * tests/integration/masterSubjectImport.test.ts — importing the master subject catalog from a workbook,
 * on a real Postgres. Runs only when FS_TEST_DATABASE_URL is set.
 */
import request from 'supertest';
import { Pool } from 'pg';

const URL = process.env.FS_TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;
jest.setTimeout(60000);
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { db } = require('../__mocks__/db');
process.env.SESSION_SIGNING_SECRET = 'subjects-test-secret';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const app = require('../../src/handlers/api').default;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { signSessionToken } = require('../../src/lib/sessionToken');
const HOD_DS = () => `Bearer ${signSessionToken({ role: 'hod', email: 'hodds@rgmcet.edu.in' })}`;
const FACULTY = () => `Bearer ${signSessionToken({ role: 'faculty', email: 'meena@rgmcet.edu.in' })}`;
const DS = 'CSE (Data Science)';
let pool: Pool;

d('Master subject import (real Postgres)', () => {
  beforeAll(async () => {
    const admin = new Pool({ connectionString: URL });
    await admin.query('DROP SCHEMA IF EXISTS subj_test CASCADE; CREATE SCHEMA subj_test');
    await admin.end();
    pool = new Pool({ connectionString: URL, options: '-c search_path=subj_test,public' });
    await pool.query(`
      CREATE TABLE hod_credentials (email TEXT PRIMARY KEY, department TEXT, password_changed_at TIMESTAMPTZ);
      INSERT INTO hod_credentials VALUES ('hodds@rgmcet.edu.in', '${DS}', NULL);`);
    db.query.mockReset();
    db.query.mockImplementation(async (sql: string, params: any[] = []) => {
      if (sql.includes('FROM super_admin_credentials')) return { rows: [], rowCount: 0 };
      try { return await pool.query(sql, params); } catch (e: any) { if (e.code === '42P01' && !/master_subjects/.test(sql)) return { rows: [], rowCount: 0 }; throw e; }
    });
    db.transaction.mockImplementation(async (cb: any) => {
      const c = await pool.connect();
      try { await c.query('BEGIN'); const r = await cb(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    });
  });
  afterAll(async () => { await pool?.end(); });

  const sheets = [{ name: 'R23 subjects', cells: [
    ['CSE (Data Science) — Subjects'],
    ['Class', 'Subject Code', 'Subject Title', 'Short Name', 'Type', 'Department'],
    ['1-1', '23A0001', 'Linear Algebra', 'LA', 'Theory', 'ECE'],
    ['1-1', '23A0502', 'Python Programming Lab', 'PP Lab', 'Lab'],
    ['9-9', '23A0003', 'Bad class'],
  ] }];

  it('previews, then adds every subject to the HOD\'s own department', async () => {
    expect((await request(app).post('/subjects/master/import').set('Authorization', FACULTY()).send({ sheets })).status).toBe(403);
    expect((await request(app).post('/subjects/master/import').set('Authorization', HOD_DS()).send({ sheets: [] })).status).toBe(400);
    const none = await request(app).post('/subjects/master/import').set('Authorization', HOD_DS()).send({ sheets: [{ name: 'x', cells: [['Name', 'Email']] }] });
    expect(none.status).toBe(400);
    expect(none.body.error).toMatch(/No subject table found/);

    const preview = await request(app).post('/subjects/master/import').set('Authorization', HOD_DS()).send({ sheets, defaults: { regulation: 'R23' }, dry_run: true });
    expect(preview.status).toBe(200);
    expect(preview.body.saved).toBe(false);
    expect(preview.body.counts).toEqual({ new: 2, update: 0, same: 0, problems: 1, duplicates: 0 });
    expect(preview.body.rows.map((r: any) => [r.subject_code, r.department, r.subject_type, r.regulation])).toEqual([['23A0001', DS, 'Theory', 'R23'], ['23A0502', DS, 'Lab', 'R23']]);
    expect((await pool.query('SELECT COUNT(*)::int AS n FROM master_subjects')).rows[0].n).toBe(0);

    const saved = await request(app).post('/subjects/master/import').set('Authorization', HOD_DS()).send({ sheets, defaults: { regulation: 'R23' } });
    expect(saved.status).toBe(200);
    expect(saved.body.message).toBe('Added 2 subjects. 1 row was left out; see the list.');
    const list = await request(app).get('/subjects/master').set('Authorization', HOD_DS());
    expect(list.body.map((s: any) => [s.semester_label, s.subject_code, s.subject_name, s.short_name, s.subject_type, s.department, s.regulation])).toEqual([
      ['1-1', '23A0001', 'Linear Algebra', 'LA', 'Theory', DS, 'R23'],
      ['1-1', '23A0502', 'Python Programming Lab', 'PP Lab', 'Lab', DS, 'R23'],
    ]);
  });

  it('updates subjects already in the catalog instead of adding them twice', async () => {
    const again = [{ name: '1-1', cells: [['Code', 'Title', 'Short'], ['23a0001', 'Linear Algebra & Calculus', ''], ['23A0502', 'Python Programming Lab', 'PP Lab'], ['23A0004', 'Chemistry', 'CHEM']] }];
    const preview = await request(app).post('/subjects/master/import').set('Authorization', HOD_DS()).send({ sheets: again, defaults: { regulation: 'R23' }, dry_run: true });
    expect(preview.body.counts).toMatchObject({ new: 1, update: 1, same: 1 });
    expect(preview.body.rows.find((r: any) => r.subject_code === '23a0001')).toMatchObject({ status: 'update', changes: ['title'] });

    const saved = await request(app).post('/subjects/master/import').set('Authorization', HOD_DS()).send({ sheets: again, defaults: { regulation: 'R23' } });
    expect(saved.body.message).toBe('Added 1 subject, updated 1, 1 already in the catalog.');
    const rows = (await pool.query('SELECT subject_code, subject_name, short_name FROM master_subjects ORDER BY subject_code')).rows;
    expect(rows).toEqual([
      { subject_code: '23A0001', subject_name: 'Linear Algebra & Calculus', short_name: 'LA' },
      { subject_code: '23A0004', subject_name: 'Chemistry', short_name: 'CHEM' },
      { subject_code: '23A0502', subject_name: 'Python Programming Lab', short_name: 'PP Lab' },
    ]);

    const same = await request(app).post('/subjects/master/import').set('Authorization', HOD_DS()).send({ sheets: again, defaults: { regulation: 'R23' } });
    expect(same.body.message).toBe('Nothing to change: every subject in the file is already in the catalog.');
  });
});
