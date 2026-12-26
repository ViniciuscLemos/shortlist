import { skillsIn } from './find';
import type { Skill } from './skills';
import { lines, plain, words } from './text';

export type ResumeSection = 'summary' | 'experience' | 'projects' | 'education' | 'skills' | 'languages' | 'other';

export interface Evidence {
  skill: Skill;
  /** every section where it shows up */
  sections: Set<ResumeSection>;
  /** the first line that shows it being used (experience or projects), or just where it is */
  line: string;
}

export interface Resume {
  evidence: Map<string, Evidence>;
  sections: Set<ResumeSection>;
  words: number;
  contact: { email: boolean; phone: boolean; linkedin: boolean; github: boolean };
  /** lines under experience and projects: what was done */
  doneLines: string[];
  months: number;
  /** when each job in the experience started, in the order they're written */
  starts: number[];
  /** the longest stretch between two jobs with nothing in it, when it's 6 months or more */
  gap: Gap | null;
  /** a job that ends before it starts, as written: "mar 2023 - jan 2022" */
  backwards: string | null;
}

export interface Gap {
  months: number;
  /** months since year 0: the month after one job ended, and the month the next one started */
  from: number;
  to: number;
}

const SECTION_HEADERS: [ResumeSection, RegExp][] = [
  ['summary', /^(resumo( profissional)?|sobre( mim)?|perfil( profissional)?|objetivo|summary|about( me)?|profile|objective)$/],
  ['experience', /^(experiencias?( profissionais?)?|historico profissional|trajetoria profissional|atuacao profissional|experience|work experience|professional experience|employment( history)?|work history|career( history)?)$/],
  ['projects', /^(projetos( pessoais)?|projects|personal projects|portfolio)$/],
  ['education', /^(formacao( academica)?|educacao|escolaridade|education|academic background|academic education)$/],
  ['skills', /^(habilidades( tecnicas)?|competencias( tecnicas)?|conhecimentos( tecnicos)?|tecnologias|stack( tecnica)?|skills|technical skills|hard skills|tech stack|ferramentas|tools|technologies)$/],
  ['languages', /^(idiomas|languages)$/],
  ['other', /^(certificacoes|certificados|cursos|certifications|courses|atividades|voluntariado|volunteering|premios|awards)$/],
];

function sectionOf(line: string): ResumeSection | null {
  const flat = plain(line).replace(/[:\-–]+$/, '').trim();
  if (flat.length > 40) return null;
  for (const [section, pattern] of SECTION_HEADERS) if (pattern.test(flat)) return section;
  return null;
}

const MONTHS: Record<string, number> = {
  jan: 0, fev: 1, feb: 1, mar: 2, abr: 3, apr: 3, mai: 4, may: 4, jun: 5, jul: 6,
  ago: 7, aug: 7, set: 8, sep: 8, out: 9, oct: 9, nov: 10, dez: 11, dec: 11,
};
const MONTH = '(jan|fev|feb|mar|abr|apr|mai|may|jun|jul|ago|aug|set|sep|out|oct|nov|dez|dec)[a-z]*\\.?';
const POINT = `(?:(${MONTH})\\s*(?:de\\s*)?|(\\d{1,2})\\/)?(\\d{4})`;
const RANGE = new RegExp(`${POINT}\\s*(?:-|–|a|ate|to|until)\\s*(?:${POINT}|(atual|atualmente|presente|present|hoje|now|current|o momento|em andamento|today))`, 'g');

function monthIndex(name: string | undefined, number: string | undefined, year: string): number {
  const month = name ? MONTHS[name.slice(0, 3)] ?? 0 : number ? Math.min(Math.max(Number(number) - 1, 0), 11) : 0;
  return Number(year) * 12 + month;
}

/**
 * Months of experience from the date ranges in the experience section ("mar 2022 - atual",
 * "01/2020 – 12/2021"). Overlapping jobs count once: two jobs at the same time aren't
 * two years of experience.
 */
// every date range as [first month, month after the last), sorted by start. `wide` reads an
// end with only the year ("2019 - 2020") as December, not January, for when guessing short
// would invent a gap that isn't there
function experienceRanges(text: string, now: Date, wide = false): [number, number][] {
  const ranges: [number, number][] = [];
  const today = now.getFullYear() * 12 + now.getMonth();
  // plain() drops every dash but the ASCII one, and Word turns "2020 - 2021" into an en
  // dash on its own, so "01/2020 – 12/2021" used to count as no experience at all
  for (const m of plain(text.replace(/[–—]/g, '-')).matchAll(RANGE)) {
    const start = monthIndex(m[2], m[3], m[4]);
    // groups: 2-4 the start (month name, month number, year), 6-8 the end, 9 "until now"
    const yearOnly = !m[6] && !m[7];
    const end = m[9] ? today : monthIndex(m[6], m[7], m[8]) + (wide && yearOnly ? 11 : 0);
    if (end >= start && start > 1950 * 12) ranges.push([start, Math.min(end, today) + 1]);
  }
  return ranges.sort((a, b) => a[0] - b[0]);
}

export function experienceMonths(text: string, now = new Date()): number {
  const ranges = experienceRanges(text, now);
  let total = 0;
  let reach = -Infinity;
  for (const [start, end] of ranges) {
    if (end <= reach) continue;
    total += end - Math.max(start, reach);
    reach = end;
  }
  return total;
}

/**
 * The longest time between two jobs that nothing covers. A recruiter will ask about it
 * anyway, so it's better answered in the resume. Only between jobs: the time after the last
 * one isn't a gap in the resume, it's where the person is now. A job that ends with only the
 * year is read as lasting until December, so "2019 - 2020" then "2021 - atual" isn't a gap
 */
export function longestGap(text: string, now = new Date()): Gap | null {
  const ranges = experienceRanges(text, now, true);
  let best: Gap | null = null;
  let reach = -Infinity;
  for (const [start, end] of ranges) {
    if (reach !== -Infinity && start - reach >= 6 && (!best || start - reach > best.months)) {
      best = { months: start - reach, from: reach, to: start };
    }
    reach = Math.max(reach, end);
  }
  return best;
}

/** the start of every date range, as written from top to bottom, in months since year 0 */
export function rangeStarts(text: string): number[] {
  return [...plain(text.replace(/[–—]/g, '-')).matchAll(RANGE)]
    .map((m) => monthIndex(m[2], m[3], m[4]))
    .filter((start) => start > 1950 * 12);
}

/**
 * Jobs written from the oldest to the newest. Recruiters read the top and skip the rest, so
 * the current job is the one that should be there. Two equal starts don't count as order
 */
export function oldestFirst(starts: number[]): boolean {
  return starts.length >= 2 && starts.every((s, i) => i === 0 || s >= starts[i - 1]!) && starts.at(-1)! > starts[0]!;
}

/**
 * A period that ends before it starts, almost always a typo in the year ("mar 2023 - jan 2022").
 * It can't be added up, so the job counts as no time at all, here and in a company's filter.
 * An end with only the year goes until December, so "mar 2022 - 2022" is fine. Long lines are
 * skipped: "cut the response from 2000 to 1950 ms" isn't a job
 */
export function backwardsPeriod(lines: string[], now = new Date()): string | null {
  const today = now.getFullYear() * 12 + now.getMonth();
  const isYear = (year: string) => Number(year) > 1950 && Number(year) < 2100;
  for (const line of lines) {
    if (line.split(/\s+/).length > 10) continue;
    for (const m of plain(line.replace(/[–—]/g, '-')).matchAll(RANGE)) {
      if (!isYear(m[4]!) || (!m[9] && !isYear(m[8]!))) continue;
      const start = monthIndex(m[2], m[3], m[4]!);
      const end = m[9] ? today : monthIndex(m[6], m[7], m[8]!) + (!m[6] && !m[7] ? 11 : 0);
      if (end < start) return m[0].trim();
    }
  }
  return null;
}

export function readResume(text: string, now = new Date()): Resume {
  const evidence = new Map<string, Evidence>();
  const sections = new Set<ResumeSection>();
  const doneLines: string[] = [];
  const experienceText: string[] = [];
  let section: ResumeSection = 'summary';

  for (const line of lines(text)) {
    const header = sectionOf(line);
    if (header) {
      section = header;
      sections.add(header);
      continue;
    }
    if (section === 'experience' || section === 'projects') doneLines.push(line);
    if (section === 'experience') experienceText.push(line);
    for (const skill of skillsIn(line)) {
      const seen = evidence.get(skill.id);
      const used = section === 'experience' || section === 'projects';
      if (!seen) evidence.set(skill.id, { skill, sections: new Set([section]), line });
      else {
        // prefer a line where it was used over one where it's only listed
        if (used && !seen.sections.has('experience') && !seen.sections.has('projects')) seen.line = line;
        seen.sections.add(section);
      }
    }
  }

  const flat = text.toLowerCase();
  return {
    evidence,
    sections,
    words: words(text),
    contact: {
      email: /[\w.+-]+@[\w-]+\.[\w.]+/.test(text),
      phone: /(\+?\d{2}\s*)?\(?\d{2}\)?\s*9?\d{4}[-\s]?\d{4}/.test(text),
      linkedin: flat.includes('linkedin.com/'),
      github: /github\.com\/|gitlab\.com\//.test(flat),
    },
    doneLines,
    months: experienceMonths(experienceText.join('\n'), now),
    starts: rangeStarts(experienceText.join('\n')),
    gap: longestGap(experienceText.join('\n'), now),
    backwards: backwardsPeriod(experienceText, now),
  };
}
