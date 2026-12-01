/** Alumni portal rules: sign-up checks, what an alum may say about helping, and the feedback summary. */
import { cleanSignup, cleanHelp, cleanCareer, cleanFeedback, summariseFeedback, tempPassword, helpOffered, FEEDBACK_RATINGS } from '../../src/lib/alumniPortal';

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
});
