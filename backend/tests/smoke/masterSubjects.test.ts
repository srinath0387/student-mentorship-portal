/**
 * tests/smoke/masterSubjects.test.ts — reading a filled workbook into master catalog rows.
 */
import { findHeader, readClass, readDepartment, readSubjectSheets, readType } from '../../src/lib/masterSubjects';

describe('master subject import rules', () => {
  it('reads the class the ways people write it', () => {
    const cases: [string, string | null][] = [
      ['1-1', '1-1'], ['2 - 2', '2-2'], ['3/1', '3-1'], ['I-II', '1-2'], ['IV-I', '4-1'], ['III B.Tech I Sem', '3-1'],
      ['II Year II Semester', '2-2'], ['Sem 5', '3-1'], ['5', '3-1'], ['8', '4-2'], ['Semester VI', '3-2'],
      ['2-Jan', '2-1'], ['1-Feb', '1-2'], ['Jan-3', '3-1'], ['03-Feb-26', '3-2'],
      ['III', null], ['5-1', null], ['', null], ['Final year', null], ['9', null],
    ];
    for (const [v, want] of cases) expect([v, readClass(v)]).toEqual([v, want]);
  });

  it('tells lab subjects from theory', () => {
    expect(readType('Lab', 'Python')).toBe('Lab');
    expect(readType('Practical', 'Python')).toBe('Lab');
    expect(readType('P', 'Python')).toBe('Lab');
    expect(readType('Theory', 'Python Lab')).toBe('Theory');
    expect(readType('', 'Python Programming Lab')).toBe('Lab');
    expect(readType('', 'Engineering Workshop')).toBe('Lab');
    expect(readType('', 'Labour Economics')).toBe('Theory');
  });

  it('matches department names to the college list', () => {
    expect(readDepartment('cse (data science)')).toBe('CSE (Data Science)');
    expect(readDepartment('CSE-DS')).toBe('CSE (Data Science)');
    expect(readDepartment('AIML')).toBe('CSE (AI & ML)');
    expect(readDepartment('ece')).toBe('ECE');
    expect(readDepartment('Biotech')).toBeNull();
  });

  it('finds the header row under a title block', () => {
    const cells = [['RGMCET — Subjects R23'], [], ['S.No', 'Sem', 'Course Code', 'Course Title', 'Abbr'], [1, '1-1', 'A0001', 'Maths']];
    expect(findHeader(cells)).toEqual({ row: 2, cols: { class: 1, code: 2, title: 3, short: 4 } });
    expect(findHeader([['Name', 'Email']])).toBeNull();
  });

  it('turns sheets into rows, with problems and repeats listed', () => {
    const DS = 'CSE (Data Science)';
    const out = readSubjectSheets([
      { name: 'Catalog', cells: [
        ['Class', 'Subject Code', 'Subject Name', 'Short Name', 'Type', 'Regulation', 'Department'],
        ['1-1', 'A0001', ' Linear  Algebra ', 'LA', 'Theory', '', 'ECE'],
        ['1-1', 'A0002', 'Python Programming Lab', 'PP Lab', '', 'R20', ''],
        ['', 'A0003', 'Chemistry'],
        ['7-1', 'A0004', 'Physics'],
        ['1-1', '', 'No code here'],
        [],
        ['1-1', 'a 0001', 'Linear Algebra & Calculus', 'LAC'],
      ] },
      { name: '2-1', cells: [['Code', 'Title'], ['B0001', 'Data Structures']] },
      { name: 'Notes', cells: [['Prepared by the HOD']] },
    ], { regulation: 'R23' }, DS);

    expect(out.rows.map(r => [r.semester_label, r.subject_code, r.subject_name, r.short_name, r.subject_type, r.department, r.regulation])).toEqual([
      ['1-1', 'a 0001', 'Linear Algebra & Calculus', 'LAC', 'Theory', DS, 'R23'],
      ['1-1', 'A0002', 'Python Programming Lab', 'PP Lab', 'Lab', DS, 'R20'],
      ['2-1', 'B0001', 'Data Structures', '', 'Theory', DS, 'R23'],
    ]);
    expect(out.problems.map(p => [p.line, p.problem])).toEqual([
      [4, 'No class: add a Class column, name the sheet like "3-1", or choose a class for rows without one.'],
      [5, 'Class "7-1" is not one of 1-1 … 4-2.'],
      [6, 'Subject code is empty.'],
    ]);
    expect(out.duplicates.map(d => [d.line, d.problem])).toEqual([[2, 'Listed again on line 8; that line is used.']]);
    expect(out.skippedSheets).toEqual(['Notes']);

    // a chosen class fills rows without one
    expect(readSubjectSheets([{ cells: [['Code', 'Title'], ['X1', 'Ethics']] }], { semester_label: '4-2' }, DS).rows[0].semester_label).toBe('4-2');
  });

  it('uses each row\'s department only for a college-wide admin', () => {
    const sheets = [{ cells: [['Sem', 'Code', 'Title', 'Dept'], ['1-1', 'E1', 'Circuits', 'ECE'], ['1-1', 'E2', 'Signals', 'Biotech'], ['1-1', 'E3', 'Fields', '']] }];
    const admin = readSubjectSheets(sheets, { department: 'EEE' }, null);
    expect(admin.rows.map(r => r.department)).toEqual(['ECE', 'EEE']);
    expect(admin.problems[0].problem).toBe('Department "Biotech" is not recognised.');
    const noDefault = readSubjectSheets(sheets, {}, null);
    expect(noDefault.problems.map(p => p.problem)).toContain('No department: add a Department column or choose one for rows without it.');
  });
});
