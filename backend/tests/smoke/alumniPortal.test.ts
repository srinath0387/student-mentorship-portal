/** Alumni portal rules: sign-up checks, what an alum may say about helping, and the feedback summary. */
import { cleanSignup, cleanHelp, cleanCareer, cleanFeedback, summariseFeedback, tempPassword, helpOffered, FEEDBACK_RATINGS, cleanSessionRequest, cleanSessionReply } from '../../src/lib/alumniPortal';

describe('alumni portal rules', () => {
  it('checks the sign-up form', () => {
    const ok = { roll_number: ' 19091a3201 ', name: 'Ravi Kumar', email: 'Ravi@Gmail.com', password: 'career2025' };
    expect(cleanSignup(ok)).toMatchObject({ ok: true, v: { roll_number: '19091A3201', email: 'ravi@gmail.com' } });
    expect(cleanSignup({ ...ok, roll_number: '123' })).toMatchObject({ ok: false });
    expect(cleanSignup({ ...ok, email: 'ravi@' })).toMatchObject({ ok: false });
    expect(cleanSignup({ ...ok, password: 'onlyletters' })).toMatchObject({ ok: false, error: expect.stringContaining('letters and numbers') });
  });
  it('keeps only known help options, modes and frequencies', () => {
    const h = cleanHelp({ lecture: { yes: true, mode: 'Online', freq: 'Daily' }, hacking: { yes: true }, referrals: { yes: 'yes' }, topics: '  Cloud  ' });
    expect(h.lecture).toEqual({ yes: true, mode: 'Online', freq: '' });
    expect(h.referrals.yes).toBe(false);
    expect(h).not.toHaveProperty('hacking');
    expect(h.topics).toBe('Cloud');
    expect(helpOffered(h)).toEqual(['lecture']);
  });
  it('drops empty jobs from the career timeline', () => {
    expect(cleanCareer({ timeline: [{ org: 'TCS' }, { org: '', role: '' }] }).timeline).toEqual([{ org: 'TCS', role: '', from: '', to: '' }]);
  });
  it('keeps only 1–5 ratings and averages them per question', () => {
    expect(cleanFeedback({ ratings: { PO1: '5', PO2: '9', X: '3' } }).ratings).toEqual({ PO1: '5' });
    const s = summariseFeedback([{ answers: { ratings: { PO1: '5' }, add: 'More labs' }, batch: '2019-2023' }, { answers: { ratings: { PO1: '2' } } }]);
    expect(s.responses).toBe(2);
    expect(s.ratings.find(r => r.key === 'PO1')).toMatchObject({ responses: 2, average: 3.5 });
    expect(s.ratings.find(r => r.key === 'PO2')).toMatchObject({ responses: 0, average: null });
    expect(s.comments.find(c => c.key === 'add')!.answers).toEqual([{ text: 'More labs', batch: '2019-2023' }]);
    expect(FEEDBACK_RATINGS).toHaveLength(17);
  });
  it('makes temporary passwords without look-alike characters', () => {
    let i = 0;
    expect(tempPassword(n => (i++) % n)).toMatch(/^[a-hj-km-np-z]{6}[2-9]{3}$/);
  });
  it('checks a session request and the alum\'s reply', () => {
    const today = '2026-12-02';
    const ok = { kind: 'lecture', topic: 'Cloud careers', session_date: '2026-12-20', session_time: '10:30', duration_mins: '90', mode: 'Online' };
    expect(cleanSessionRequest(ok, today).value).toMatchObject({ kind: 'lecture', session_time: '10:30', duration_mins: 90, mode: 'Online', audience: null });
    expect(cleanSessionRequest({ ...ok, kind: 'referrals' }, today).error).toBe('Choose what kind of session this is.');
    expect(cleanSessionRequest({ ...ok, topic: ' ' }, today).error).toBe('Enter the topic of the session.');
    expect(cleanSessionRequest({ ...ok, session_date: '2026-12-01' }, today).error).toBe('The session date has already passed.');
    expect(cleanSessionRequest({ ...ok, session_time: '25:00', duration_mins: 5, mode: 'Hybrid' }, today).value).toMatchObject({ session_time: null, duration_mins: null, mode: null });
    expect(cleanSessionReply({ answer: 'accept', alt_date: '2026-12-30' }, today).value).toEqual({ answer: 'accept', note: null, alt_date: null });
    expect(cleanSessionReply({ answer: 'decline', note: '' }, today).error).toContain('why you are not available');
    expect(cleanSessionReply({ answer: 'decline', note: 'Travelling', alt_date: '2026-11-30' }, today).error).toContain('already passed');
    expect(cleanSessionReply({ answer: 'decline', note: 'Travelling', alt_date: '2026-12-30' }, today).value).toEqual({ answer: 'decline', note: 'Travelling', alt_date: '2026-12-30' });
    expect(cleanSessionReply({ answer: 'reject' }, today).error).toBeDefined();
  });
});
