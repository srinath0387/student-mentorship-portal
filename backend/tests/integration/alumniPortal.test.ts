/**
 * tests/integration/alumniPortal.test.ts — alumni sign-up, HOD approval, the alum's own profile and feedback,
 * and the staff dashboard, on a real Postgres. Runs only when FS_TEST_DATABASE_URL is set.
 */
import request from 'supertest';
import { Pool } from 'pg';

const URL = process.env.FS_TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;
jest.setTimeout(60000);
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { db } = require('../__mocks__/db');
process.env.SESSION_SIGNING_SECRET = 'alumni-test-secret';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const app = require('../../src/handlers/api').default;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { signSessionToken } = require('../../src/lib/sessionToken');
const HOD_DS = () => `Bearer ${signSessionToken({ role: 'hod', email: 'hodds@rgmcet.edu.in' })}`;
const HOD_ECE = () => `Bearer ${signSessionToken({ role: 'hod', email: 'hodece@rgmcet.edu.in' })}`;
const MEENA = () => `Bearer ${signSessionToken({ role: 'faculty', email: 'meena@rgmcet.edu.in' })}`;
const RAO = () => `Bearer ${signSessionToken({ role: 'faculty', email: 'rao@rgmcet.edu.in' })}`;
const PRINCIPAL = () => `Bearer ${signSessionToken({ role: 'principal', email: 'principal@rgmcet.edu.in' })}`;
const DS = 'CSE (Data Science)';
let pool: Pool;
const bearer = (t: string) => `Bearer ${t}`;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

d('Alumni portal (real Postgres)', () => {
  beforeAll(async () => {
    const admin = new Pool({ connectionString: URL });
    await admin.query('DROP SCHEMA IF EXISTS alum_test CASCADE; CREATE SCHEMA alum_test');
    await admin.end();
    pool = new Pool({ connectionString: URL, options: '-c search_path=alum_test' });
    await pool.query(`
      CREATE TABLE hod_credentials (email TEXT PRIMARY KEY, department TEXT, password_changed_at TIMESTAMPTZ);
      INSERT INTO hod_credentials VALUES ('hodds@rgmcet.edu.in', '${DS}', NULL), ('hodece@rgmcet.edu.in', 'ECE', NULL);
      CREATE TABLE students (roll_number TEXT PRIMARY KEY, name TEXT, email TEXT, phone TEXT, department TEXT, batch TEXT, linkedin_url TEXT);
      INSERT INTO students VALUES ('19091A3201', 'Ravi Kumar', '19091a3201@rgmcet.edu.in', '9000000001', '${DS}', '2019-2023', NULL);
      CREATE TABLE faculty (faculty_id TEXT, name TEXT, email TEXT, department TEXT);
      INSERT INTO faculty VALUES ('F1', 'Dr. Meena', 'meena@rgmcet.edu.in', '${DS}'), ('F2', 'Mr. Rao', 'rao@rgmcet.edu.in', 'ECE');`);
    db.query.mockReset();
    db.query.mockImplementation(async (sql: string, params: any[] = []) => {
      if (sql.includes('FROM super_admin_credentials')) return { rows: [], rowCount: 0 };
      try { return await pool.query(sql, params); } catch (e: any) { if (e.code === '42P01' && !/alumni/.test(sql)) return { rows: [], rowCount: 0 }; throw e; }
    });
    db.transaction.mockImplementation(async (cb: any) => {
      const c = await pool.connect();
      try { await c.query('BEGIN'); const r = await cb(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    });
  });
  afterAll(async () => { await pool?.end(); });

  const signup = { roll_number: '19091a3201', name: 'Ravi Kumar', email: 'Ravi.K@gmail.com', password: 'career2025', phone: '9000000009' };
  let token = '';

  it('takes a sign-up request, which waits for the HOD of that department', async () => {
    expect((await request(app).post('/alumni-auth/register').send({ ...signup, password: 'short' })).status).toBe(400);
    const r = await request(app).post('/alumni-auth/register').send(signup);
    expect(r.status).toBe(200);
    expect(r.body.message).toBe(`Your request has gone to the HOD of ${DS}. You can sign in once it is approved.`);
    expect((await request(app).post('/alumni-auth/register').send(signup)).status).toBe(409);
    // same roll, another email
    expect((await request(app).post('/alumni-auth/register').send({ ...signup, email: 'other@gmail.com' })).body.error).toContain('An account for 19091A3201 already exists');
    const login = await request(app).post('/alumni-auth/login').send({ email: 'ravi.k@gmail.com', password: 'career2025' });
    expect(login.status).toBe(403);
    expect(login.body.error).toContain('waiting for HOD approval');
    expect((await request(app).post('/alumni-auth/login').send({ email: 'ravi.k@gmail.com', password: 'wrong-pass1' })).status).toBe(401);
  });

  it('shows the request only to the HOD of that department, who approves it', async () => {
    expect((await request(app).get('/alumni-accounts').set('Authorization', HOD_ECE())).body.accounts).toEqual([]);
    const list = await request(app).get('/alumni-accounts').set('Authorization', HOD_DS());
    expect(list.body.accounts).toEqual([expect.objectContaining({ roll_number: '19091A3201', matched: true, record_name: 'Ravi Kumar', record_batch: '2019-2023', status: 'pending' })]);
    const id = list.body.accounts[0].id;
    expect((await request(app).post(`/alumni-accounts/${id}/decision`).set('Authorization', HOD_ECE()).send({ decision: 'approve' })).status).toBe(403);
    const ok = await request(app).post(`/alumni-accounts/${id}/decision`).set('Authorization', HOD_DS()).send({ decision: 'approve' });
    expect(ok.body.message).toBe('Ravi Kumar can now sign in with ravi.k@gmail.com.');
    // the alumni record was created from the student record
    expect((await pool.query(`SELECT name, department, batch, email FROM alumni WHERE roll_number = '19091A3201'`)).rows[0])
      .toEqual({ name: 'Ravi Kumar', department: DS, batch: '2019-2023', email: 'ravi.k@gmail.com' });
    const login = await request(app).post('/alumni-auth/login').send({ email: 'ravi.k@gmail.com', password: 'career2025' });
    expect(login.status).toBe(200);
    expect(login.body.alumni).toMatchObject({ name: 'Ravi Kumar', roll_number: '19091A3201', department: DS });
    token = login.body.token;
  });

  it('lets the alum keep their own record, without package, and say how they can help', async () => {
    const me = await request(app).get('/alumni-me').set('Authorization', bearer(token));
    expect(me.status).toBe(200);
    expect(me.body.record).not.toHaveProperty('package_lpa');
    const put = await request(app).put('/alumni-me').set('Authorization', bearer(token)).send({
      status: 'Employed', organization: 'Infosys', role_title: 'Senior Engineer', location: 'Pune', package_lpa: 99, name: 'Hacker',
      career: { timeline: [{ org: 'TCS', role: 'Engineer', from: '2023', to: '2025' }, { org: '', role: '' }], skills: 'Cloud, Kubernetes' },
      help: { lecture: { yes: true, mode: 'Online', freq: 'Once a semester' }, referrals: { yes: true }, mentoring: { yes: false }, topics: 'Cloud native apps' },
    });
    expect(put.status).toBe(200);
    const row = (await pool.query(`SELECT name, organization, package_lpa, source, career, help FROM alumni WHERE roll_number = '19091A3201'`)).rows[0];
    expect(row).toMatchObject({ name: 'Ravi Kumar', organization: 'Infosys', package_lpa: null, source: 'self' });
    expect(row.career.timeline).toEqual([{ org: 'TCS', role: 'Engineer', from: '2023', to: '2025' }]);
    expect(row.help.lecture).toEqual({ yes: true, mode: 'Online', freq: 'Once a semester' });
    // staff-only pages stay closed to alumni
    expect((await request(app).get('/alumni').set('Authorization', bearer(token))).status).toBe(403);
    expect((await request(app).get('/alumni-dashboard').set('Authorization', bearer(token))).status).toBe(403);
    // and so does every route outside the alumni portal, even those open to any signed-in user
    for (const path of ['/students', '/students/19091A3201', '/notifications/my', '/faculty/full-profile/hodds@rgmcet.edu.in', '/student-placements']) {
      const r = await request(app).get(path).set('Authorization', bearer(token));
      expect([path, r.status, r.body.error]).toEqual([path, 403, 'This page is not part of the alumni portal.']);
    }
  });

  it('takes the yearly feedback once per academic year', async () => {
    const q = await request(app).get('/alumni-me/feedback').set('Authorization', bearer(token));
    expect(q.body.questions.ratings).toHaveLength(17);
    const ratings = Object.fromEntries(q.body.questions.ratings.map((x: any, i: number) => [x.key, String((i % 5) + 1)]));
    expect((await request(app).put('/alumni-me/feedback').set('Authorization', bearer(token)).send({ answers: { ratings: { PO1: '5' } } })).status).toBe(400);
    expect((await request(app).put('/alumni-me/feedback').set('Authorization', bearer(token)).send({ answers: { ratings, add: 'More cloud and DevOps labs' } })).status).toBe(200);
    expect((await request(app).put('/alumni-me/feedback').set('Authorization', bearer(token)).send({ answers: { ratings: { ...ratings, PO1: '4' }, add: 'More cloud and DevOps labs' } })).status).toBe(200);
    expect((await pool.query('SELECT COUNT(*)::int AS n FROM alumni_feedback')).rows[0].n).toBe(1);
  });

  it('gives staff the dashboard: coverage, outcomes, who can help and the feedback', async () => {
    const r = await request(app).get('/alumni-dashboard').set('Authorization', PRINCIPAL());
    expect(r.status).toBe(200);
    expect(r.body.totals).toEqual({ alumni: 1, accounts: 1, updated: 1, helpers: 1 });
    expect(r.body.batches[0]).toMatchObject({ batch: '2019-2023', total: 1, accounts: 1, updated: 1, Employed: 1 });
    expect(r.body.top_companies).toEqual([{ name: 'Infosys', n: 1 }]);
    expect(r.body.pool[0]).toMatchObject({ name: 'Ravi Kumar', where: 'Senior Engineer, Infosys', topics: 'Cloud native apps', skills: 'Cloud, Kubernetes' });
    expect(r.body.pool[0].offers.map((o: any) => o.key)).toEqual(['lecture', 'referrals']);
    expect(r.body.feedback.responses).toBe(1);
    expect(r.body.feedback.ratings.find((x: any) => x.key === 'PO1')).toMatchObject({ responses: 1, average: 4 });
    expect(r.body.feedback.comments.find((c: any) => c.key === 'add').answers).toEqual([{ text: 'More cloud and DevOps labs', batch: '2019-2023' }]);
    expect((await request(app).get('/alumni-dashboard').set('Authorization', HOD_ECE())).body.totals.alumni).toBe(0);
    const list = await request(app).get('/alumni').set('Authorization', HOD_DS());
    expect(list.body.alumni[0].account_status).toBe('approved');
  });

  it('lets faculty invite the alum for a session; the alum accepts or says they are not available, with a reason', async () => {
    const inDays = (n: number) => new Date(Date.now() + 5.5 * 3600000 + n * 86400000).toISOString().slice(0, 10);
    // faculty of the alum's department see the alum and what they offered, without contact details
    const list = await request(app).get('/alumni-sessions/alumni').set('Authorization', MEENA());
    expect(list.status).toBe(200);
    expect(list.body.alumni).toEqual([expect.objectContaining({ name: 'Ravi Kumar', batch: '2019-2023' })]);
    expect(list.body.alumni[0].email).toBeUndefined();
    expect(list.body.alumni[0].phone).toBeUndefined();
    expect((await request(app).get('/alumni-sessions/alumni').set('Authorization', RAO())).body.alumni).toEqual([]);
    const alumniId = list.body.alumni[0].id;
    const body = { alumni_id: alumniId, kind: 'lecture', topic: 'Data pipelines in industry', session_date: inDays(10), session_time: '10:30', duration_mins: 90, mode: 'Online', audience: 'III CSE (DS) A, 64 students' };
    expect((await request(app).post('/alumni-sessions').set('Authorization', MEENA()).send({ ...body, session_date: inDays(-1) })).body.error).toBe('The session date has already passed.');
    expect((await request(app).post('/alumni-sessions').set('Authorization', RAO()).send(body)).status).toBe(404);   // another department
    const sent = await request(app).post('/alumni-sessions').set('Authorization', MEENA()).send(body);
    expect(sent.status).toBe(200);
    expect((await request(app).post('/alumni-sessions').set('Authorization', MEENA()).send(body)).status).toBe(409);   // same date again
    const second = await request(app).post('/alumni-sessions').set('Authorization', MEENA()).send({ ...body, kind: 'mock_interviews', topic: 'Mock interviews for placements', session_date: inDays(20) });
    // the alum sees both, waiting for a reply, with who asked
    const mine = await request(app).get('/alumni-me/sessions').set('Authorization', bearer(token));
    expect(mine.body.waiting).toBe(2);
    expect(mine.body.requests.find((r: any) => r.id === sent.body.id)).toMatchObject({ kind_label: 'Guest lecture', topic: 'Data pipelines in industry', status: 'pending', from: { name: 'Dr. Meena', email: 'meena@rgmcet.edu.in', department: DS } });
    // "not available" needs a reason; it can suggest another date
    const noReason = await request(app).post(`/alumni-me/sessions/${second.body.id}/reply`).set('Authorization', bearer(token)).send({ answer: 'decline' });
    expect(noReason.status).toBe(400);
    expect(noReason.body.error).toContain('why you are not available');
    expect((await request(app).post(`/alumni-me/sessions/${second.body.id}/reply`).set('Authorization', bearer(token))
      .send({ answer: 'decline', note: 'I am travelling for work that week', alt_date: inDays(30) })).body.status).toBe('declined');
    expect((await request(app).post(`/alumni-me/sessions/${sent.body.id}/reply`).set('Authorization', bearer(token)).send({ answer: 'accept', note: 'Happy to!' })).body.status).toBe('accepted');
    expect((await request(app).post(`/alumni-me/sessions/${sent.body.id}/reply`).set('Authorization', bearer(token)).send({ answer: 'accept' })).status).toBe(409);
    // faculty see the replies; contact details only for the accepted one
    const reqs = (await request(app).get('/alumni-sessions').set('Authorization', MEENA())).body.requests;
    const acc = reqs.find((r: any) => r.id === sent.body.id); const dec = reqs.find((r: any) => r.id === second.body.id);
    expect(acc).toMatchObject({ status: 'accepted', reply_note: 'Happy to!', contact: { email: 'ravi.k@gmail.com', phone: '9000000009' } });
    expect(dec).toMatchObject({ status: 'declined', reply_note: 'I am travelling for work that week', alt_date: inDays(30), contact: null });
    // other faculty don't see Meena's requests; the HOD of the department does
    expect((await request(app).get('/alumni-sessions').set('Authorization', RAO())).body.requests).toEqual([]);
    expect((await request(app).get('/alumni-sessions').set('Authorization', HOD_DS())).body.requests).toHaveLength(2);
    expect((await request(app).post(`/alumni-sessions/${sent.body.id}/cancel`).set('Authorization', RAO())).status).toBe(403);
    // after accepting, the alum can still say they can't make it; a cancelled request needs no reply
    expect((await request(app).post(`/alumni-me/sessions/${sent.body.id}/reply`).set('Authorization', bearer(token)).send({ answer: 'decline', note: 'Urgent release at work' })).body.status).toBe('declined');
    const third = await request(app).post('/alumni-sessions').set('Authorization', MEENA()).send({ ...body, session_date: inDays(40) });
    expect((await request(app).post(`/alumni-sessions/${third.body.id}/cancel`).set('Authorization', MEENA())).status).toBe(200);
    expect((await request(app).post(`/alumni-me/sessions/${third.body.id}/reply`).set('Authorization', bearer(token)).send({ answer: 'accept' })).status).toBe(409);
    // alumni can't reach the staff routes
    expect((await request(app).get('/alumni-sessions').set('Authorization', bearer(token))).status).toBe(403);
  });

  it('ends older sign-ins when the password changes, and when the HOD switches the account off', async () => {
    await wait(1100);
    const ch = await request(app).put('/alumni-me/password').set('Authorization', bearer(token)).send({ current_password: 'career2025', new_password: 'newcareer2026' });
    expect(ch.status).toBe(200);
    expect((await request(app).get('/alumni-me').set('Authorization', bearer(token))).status).toBe(401);
    expect((await request(app).get('/alumni-me').set('Authorization', bearer(ch.body.token))).status).toBe(200);
    const id = (await pool.query('SELECT id FROM alumni_accounts')).rows[0].id;
    await wait(1100);
    const reset = await request(app).post(`/alumni-accounts/${id}/reset-password`).set('Authorization', HOD_DS());
    expect(reset.body.password).toMatch(/^[a-z]{6}[2-9]{3}$/);
    expect((await request(app).post('/alumni-auth/login').send({ email: 'ravi.k@gmail.com', password: reset.body.password })).status).toBe(200);
    const fresh = (await request(app).post('/alumni-auth/login').send({ email: 'ravi.k@gmail.com', password: reset.body.password })).body.token;
    await request(app).post(`/alumni-accounts/${id}/decision`).set('Authorization', HOD_DS()).send({ decision: 'disable' });
    expect((await request(app).get('/alumni-me').set('Authorization', bearer(fresh))).status).toBe(401);
    expect((await request(app).post('/alumni-auth/login').send({ email: 'ravi.k@gmail.com', password: reset.body.password })).body.error).toContain('switched off');
  });

  it('sends a request back only with a reason, and the alum can ask again', async () => {
    await request(app).post('/alumni-auth/register').send({ roll_number: '18091A3299', name: 'Unknown Person', email: 'u@gmail.com', password: 'abcdefg12', department: DS });
    const acc = (await request(app).get('/alumni-accounts').set('Authorization', HOD_DS())).body.accounts[0];
    expect(acc).toMatchObject({ roll_number: '18091A3299', matched: false, record_name: null });
    const noReason = await request(app).post(`/alumni-accounts/${acc.id}/decision`).set('Authorization', HOD_DS()).send({ decision: 'reject' });
    expect(noReason.status).toBe(400);
    expect(noReason.body.error).toContain('reason');
    await request(app).post(`/alumni-accounts/${acc.id}/decision`).set('Authorization', HOD_DS()).send({ decision: 'reject', note: 'Roll number not in our records' });
    expect((await request(app).post('/alumni-auth/login').send({ email: 'u@gmail.com', password: 'abcdefg12' })).body.error)
      .toBe('Your HOD sent your request back: Roll number not in our records. Correct your details and send a new request under "Request access", or contact the department.');
    expect((await request(app).post('/alumni-auth/register').send({ roll_number: '18091A3299', name: 'Unknown Person', email: 'u@gmail.com', password: 'abcdefg12', department: DS })).status).toBe(200);
    expect((await request(app).get('/alumni-accounts').set('Authorization', HOD_DS())).body.accounts.map((a: any) => a.status)).toEqual(['pending']);
  });
});
