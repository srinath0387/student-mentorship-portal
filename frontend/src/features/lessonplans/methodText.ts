/** Teaching methods as text: several methods are joined with " cum " ("PPT cum Demonstration"). */
export const TEACHING_METHODS = ['Chalk & Talk', 'PPT', 'Demonstration', 'Hands-on / Lab', 'Flipped Class', 'Case Study', 'Group Discussion', 'Quiz / Activity', 'Video'];

const SEP = /\s+cum\s+|\s*[,;+]\s*/i;
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** "PPT cum Demonstration" → ['PPT', 'Demonstration']; known names take their usual spelling */
export function splitMethods(v: string | null | undefined, known: string[] = TEACHING_METHODS): string[] {
  const out: string[] = [];
  for (const raw of String(v ?? '').split(SEP)) {
    const s = raw.replace(/\s+/g, ' ').trim();
    if (!s || /^other$/i.test(s)) continue;
    const m = known.find(k => key(k) === key(s)) || s;
    if (!out.some(o => key(o) === key(m))) out.push(m);
  }
  return out;
}
export const joinMethods = (list: string[]) => list.join(' cum ');
