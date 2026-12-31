import { readJob, type Job, type JobSkill, type Level, type Weight } from './job';
import { oldestFirst, readResume, type Evidence, type Gap, type Resume } from './resume';
import { spelledAs } from './find';
import { plain } from './text';
import { contentWords, lineFound, resumeWords } from './loose';
import { englishLevel, mentionsEnglish } from './english';
import { WORDS, type Lang, type Words } from './words';

export interface SkillResult extends JobSkill {
  /** where the resume shows it, or null when it doesn't */
  evidence: Evidence | null;
  /** in the resume, but only in a list of skills: never shown being used */
  onlyListed: boolean;
}

export interface Check {
  id: string;
  ok: boolean;
  /** what to do about it, in a sentence; empty when ok */
  advice: string;
}

export interface Report {
  /** 0 to 100 */
  score: number;
  verdict: string;
  skills: SkillResult[];
  missing: SkillResult[];
  years: { asked: number | null; have: number };
  level: Level | null;
  checks: Check[];
  /**
   * The requirements no known skill was found in, compared by their own words. Only filled
   * when most of the requirements are like that (an ad outside tech), otherwise empty.
   */
  loose: { line: string; found: boolean }[];
  job: Job;
  resume: Resume;
}

const WEIGHT: Record<Weight, number> = { required: 3, mentioned: 2, nice: 1 };
// a skill only listed counts less than one shown in a job or project: anyone can type a list
const LISTED_ONLY = 0.6;

const ACTION_VERBS = /^(desenvolvi|criei|construi|implementei|liderei|reduzi|aumentei|automatizei|migrei|otimizei|entreguei|projetei|refatorei|integrei|lancei|coordenei|built|led|created|developed|reduced|increased|automated|designed|migrated|shipped|improved|launched|implemented|refactored|integrated|wrote|owned)\b/;
const WEAK = /^(responsavel por|responsible for|auxiliei|auxiliar|ajudei|participei|participacao|tarefas|duties|worked on|helped)\b/;

export function analyze(resumeText: string, jobText: string, now = new Date(), lang: Lang = 'en'): Report {
  const W = WORDS[lang];
  const job = readJob(jobText);
  const resume = readResume(resumeText, now);

  const skills: SkillResult[] = job.skills.map((js) => {
    const evidence = resume.evidence.get(js.skill.id) ?? null;
    const used = !!evidence && (evidence.sections.has('experience') || evidence.sections.has('projects'));
    return { ...js, evidence, onlyListed: !!evidence && !used };
  });

  // a nutrition ad asks for "avaliação nutricional" and "cálculo de dietas" and maybe Excel.
  // Scoring only the Excel would say "has everything", so when most requirements are outside
  // the skill list they're compared by their words and counted too
  const unknown = job.requirements.filter((r) => !r.known && contentWords(r.line).length);
  const knownLines = job.requirements.length - job.requirements.filter((r) => !r.known).length;
  const words = resumeWords(resumeText);
  const loose = unknown.length > knownLines ? unknown.map((r) => ({ line: r.line, found: lineFound(r.line, words) })) : [];

  const total = skills.reduce((sum, s) => sum + WEIGHT[s.weight], 0) + loose.length * WEIGHT.required;
  const got = skills.reduce((sum, s) => sum + (s.evidence ? WEIGHT[s.weight] * (s.onlyListed ? LISTED_ONLY : 1) : 0), 0)
    + loose.filter((r) => r.found).length * WEIGHT.required;
  const score = total ? Math.round((100 * got) / total) : 0;
  const missing = skills.filter((s) => !s.evidence);
  const years = { asked: job.years, have: Math.floor(resume.months / 12) };

  return {
    score,
    verdict: loose.length
      ? W.loose(loose.filter((r) => r.found).length + skills.filter((s) => s.weight === 'required' && s.evidence).length,
        loose.length + skills.filter((s) => s.weight === 'required').length)
      : verdict(score, skills, missing, years, total, W),
    skills,
    missing,
    years,
    level: job.level,
    checks: [...checks(resume, skills, W, loose.length > 0), ...englishCheck(resumeText, jobText, W), ...personalCheck(resumeText, W), ...fillerCheck(resumeText, W), ...openingCheck(resume.doneLines, W), ...longLineCheck(resume.doneLines, W), ...orderCheck(resume.starts, W), ...gapCheck(resume.gap, W), ...traitsCheck(resumeText, jobText, W), ...datesCheck(resume.backwards, W)],
    loose,
    job,
    resume,
  };
}

function verdict(score: number, skills: SkillResult[], missing: SkillResult[], years: Report['years'], total: number, W: Words): string {
  if (!total) return W.nothingToCompare;
  const requiredMissing = missing.filter((s) => s.weight === 'required');
  const short = years.asked && years.have < years.asked ? W.short(years.asked, years.have) : '';
  const requiredListed = skills.filter((s) => s.weight === 'required' && s.onlyListed);
  if (score >= 75 && !requiredMissing.length) {
    if (requiredListed.length) return W.strongListed(requiredListed.map((s) => s.skill.name)) + short;
    return W.strongShown + short;
  }
  if (requiredMissing.length === 1) return W.oneMissing(requiredMissing[0].skill.name) + short;
  if (requiredMissing.length > 1) {
    return W.manyMissing(requiredMissing.length, requiredMissing.slice(0, 3).map((s) => s.skill.name), requiredMissing.length > 3) + short;
  }
  const listed = skills.filter((s) => s.onlyListed).length;
  if (listed) return W.someListed(listed) + short;
  return W.most + short;
}

function checks(resume: Resume, skills: SkillResult[], W: Words, outsideTech = false): Check[] {
  const out: Check[] = [];
  const add = (id: string, ok: boolean, advice: () => string) => out.push({ id, ok, advice: ok ? '' : advice() });

  const { contact } = resume;
  add('contact', contact.email && contact.phone, () => W.contact(contact.email, contact.phone));
  // a GitHub only matters to developers; for a nutrition internship it's just LinkedIn
  add('links', contact.linkedin || contact.github, () => (outsideTech ? W.linkedin : W.links));
  add('experience', resume.sections.has('experience') || resume.sections.has('projects'), () => W.experience);

  if (resume.words > 900) add('length', false, () => W.tooLong(resume.words));
  else if (resume.words < 150) add('length', false, () => W.tooShort(resume.words));
  else add('length', true, () => '');

  const done = resume.doneLines;
  if (done.length) {
    const numbers = done.filter((l) => /\d/.test(l.replace(/\b(19|20)\d{2}\b/g, ''))).length;
    add('numbers', numbers / done.length >= 0.25, () => W.numbers(numbers, done.length));
    const weak = done.filter((l) => WEAK.test(plain(l)));
    add('weak', weak.length === 0, () => W.weak(weak.length, (weak[0] ?? '').split(/\s+/).slice(0, 3).join(' ')));
    const strong = done.filter((l) => ACTION_VERBS.test(plain(l))).length;
    add('verbs', strong / done.length >= 0.3, () => W.verbs);
  }

  // a filter that looks for "PostgreSQL" may not count "Postgres": write it the way the ad does
  const spelled = skills.flatMap((s) => {
    if (!s.evidence || s.weight === 'nice') return [];
    const theirs = spelledAs(s.line, s.skill.id);
    const yours = spelledAs(s.evidence.line, s.skill.id);
    return theirs && yours && variants(theirs, yours) ? [W.spelledPair(shown(theirs, s.line), shown(yours, s.evidence.line))] : [];
  });
  add('spelling', spelled.length === 0, () => W.spelling(spelled.slice(0, 3)));

  const listed = skills.filter((s) => s.onlyListed && s.weight !== 'nice');
  add('shown', listed.length === 0, () => W.shown(listed.map((s) => s.skill.name)));
  return out;
}

// what a lot of resumes in Brazil still carry from old templates, and nobody asks for before
// an interview. Only shown when there's something: a resume without it doesn't need a pat
const PERSONAL: [keyof Words['personalItems'], RegExp][] = [
  ['cpf', /\bcpf\b|\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/],
  ['rg', /\brg\b\s*:?\s*\d/],
  ['marital', /\b(estado civil|marital status|casad[oa]|solteir[oa]|divorciad[oa])\b/],
  ['birth', /\b(data de nascimento|nascid[oa] em|date of birth|born on|\d{2} anos de idade|idade\s*:?\s*\d{2})\b/],
];

export function personalData(resumeText: string): (keyof Words['personalItems'])[] {
  // plain() drops the dots of a CPF, so the number is looked for in the original text too
  const text = `${plain(resumeText)}\n${resumeText.toLowerCase()}`;
  return PERSONAL.filter(([, pattern]) => pattern.test(text)).map(([item]) => item);
}

// lines that take space and say nothing: references "on request" (they always are) and the
// objective that fits any person and any job. An objective that names the role is fine
const FILLER: [keyof Words['fillerItems'], RegExp][] = [
  ['references', /\b(referencias|references)\b.{0,40}\b(solicitacao|pedido|request|requested)\b|\breferences available\b/],
  ['objective', /^(objetivo|objective)\b.{0,80}\b(oportunidade|crescimento|desenvolvimento profissional|crescer|opportunity|growth|grow|challenging)\b/],
];

export function fillerLines(resumeText: string): (keyof Words['fillerItems'])[] {
  const found = resumeText.split('\n').map(plain);
  // the objective often comes as a heading with the sentence on the next line
  const joined = found.map((line, i) => (/^(objetivo|objective)$/.test(line) ? `${line} ${found[i + 1] ?? ''}` : line));
  return FILLER.filter(([, pattern]) => joined.some((line) => pattern.test(line))).map(([item]) => item);
}

// "Desenvolvi... Desenvolvi... Desenvolvi..." down the whole experience: every line starts the
// same and they blur into one. Only words of four letters or more, so "a" or "o" don't count,
// and only when one word opens at least three lines and a third of them
export function repeatedOpening(doneLines: string[]): { word: string; count: number } | null {
  const firsts = doneLines
    .filter((line) => line.split(/\s+/).length >= 3)
    .map((line) => ({ key: plain(line).split(/\s+/)[0] ?? '', word: line.split(/\s+/)[0]!.replace(/[^\p{L}]/gu, '') }))
    .filter((f) => f.key.length >= 4);
  const counts = new Map<string, { word: string; count: number }>();
  for (const f of firsts) {
    const seen = counts.get(f.key);
    counts.set(f.key, { word: seen?.word ?? f.word, count: (seen?.count ?? 0) + 1 });
  }
  const top = [...counts.values()].sort((a, b) => b.count - a.count)[0];
  return top && top.count >= 3 && top.count * 3 >= doneLines.length ? top : null;
}

// a bullet that runs on for 40 words is a paragraph, and paragraphs get skimmed. Counted per line
// about the work, and the advice quotes how the longest one starts so it can be found
export const LONG_LINE = 35;

export function longLines(doneLines: string[]): { count: number; start: string } | null {
  const long = doneLines.map((line) => line.trim().split(/\s+/)).filter((words) => words.length > LONG_LINE);
  if (!long.length) return null;
  const longest = long.reduce((a, b) => (b.length > a.length ? b : a));
  return { count: long.length, start: longest.slice(0, 4).join(' ').replace(/^[-•*–\s]+/, '') };
}

// "proativo, dinâmico, trabalho em equipe": everyone writes them and nobody can check them.
// One or two can pass; from three on it's a list that takes the space of something real.
// The feminine and the plural count as the same one
const TRAITS: RegExp[] = [
  /\b(proativ[oa]s?|pro-ativ[oa]s?|proatividade|proactive)\b/,
  /\b(dinamic[oa]s?|dinamismo|dynamic)\b(?! (programming|content|pages?|import|types?))/,
  /\b(trabalho em equipe|trabalhar em equipe|teamwork|team player)\b/,
  /\b(comunicativ[oa]s?|boa comunicacao|good communication|communication skills|good communicator)\b/,
  /\b(organizad[oa]s?|well[- ]organized|highly organized)\b/,
  /\b(responsavel(?! (por|pel[oa]s?)\b)|comprometid[oa]s?|comprometimento|dedicated|committed)\b/,
  /\b(facilidade (de|em|para|pra) aprende\w*|aprendo rapido|aprendizado rapido|fast learner|quick learner)\b/,
  /\b(motivad[oa]s?|automotivad[oa]s?|self[- ]motivated|motivated)\b/,
  /\b(focad[oa] em resultados?|results[- ](driven|oriented))\b/,
  /\b(perfeccionista|perfectionist|hard[- ]?working|hard worker|detail[- ]oriented)\b/,
];

// lower case without accents, one character for each one of the line, so a match can be cut
// out of the original with its accents (plain() also merges spaces, and the positions move)
const unaccented = (text: string) => [...text].map((c) => c.normalize('NFD')[0]!.toLowerCase()).join('');

/** The words about how the person is, as written. The ones the ad asks for are left out: a filter may look for them */
export function traits(resumeText: string, jobText = ''): string[] {
  const text = resumeText.normalize('NFC');
  const flat = unaccented(text);
  const ad = unaccented(jobText.normalize('NFC'));
  return TRAITS.flatMap((pattern) => {
    const m = pattern.exec(flat);
    return m && !pattern.test(ad) ? [{ at: m.index, word: text.slice(m.index, m.index + m[0].length).toLowerCase() }] : [];
  }).sort((a, b) => a.at - b.at).map((t) => t.word);
}

function traitsCheck(resumeText: string, jobText: string, W: Words): Check[] {
  const found = traits(resumeText, jobText);
  return found.length >= 3 ? [{ id: 'traits', ok: false, advice: W.traits(found) }] : [];
}

function longLineCheck(doneLines: string[], W: Words): Check[] {
  const found = longLines(doneLines);
  return found ? [{ id: 'long', ok: false, advice: W.longLines(found.count, found.start) }] : [];
}

function orderCheck(starts: number[], W: Words): Check[] {
  return oldestFirst(starts) ? [{ id: 'order', ok: false, advice: W.order }] : [];
}

// "03/2021", the way most resumes here write the month
const monthText = (index: number) => `${String((index % 12) + 1).padStart(2, '0')}/${Math.floor(index / 12)}`;

function gapCheck(gap: Gap | null, W: Words): Check[] {
  // "to" is the month the next job started; the gap's last month is the one before
  return gap ? [{ id: 'gap', ok: false, advice: W.gap(gap.months, monthText(gap.from), monthText(gap.to - 1)) }] : [];
}

function datesCheck(period: string | null, W: Words): Check[] {
  return period ? [{ id: 'dates', ok: false, advice: W.dates(period) }] : [];
}

function openingCheck(doneLines: string[], W: Words): Check[] {
  const found = repeatedOpening(doneLines);
  return found ? [{ id: 'opening', ok: false, advice: W.opening(found.count, found.word) }] : [];
}

function fillerCheck(resumeText: string, W: Words): Check[] {
  const found = fillerLines(resumeText);
  return found.length ? [{ id: 'filler', ok: false, advice: W.filler(found.map((item) => W.fillerItems[item])) }] : [];
}

function personalCheck(resumeText: string, W: Words): Check[] {
  const found = personalData(resumeText);
  return found.length ? [{ id: 'personal', ok: false, advice: W.personal(found.map((item) => W.personalItems[item])) }] : [];
}

// only when the ad asks for a level: most ads don't, and then there's nothing to compare
function englishCheck(resumeText: string, jobText: string, W: Words): Check[] {
  const asked = englishLevel(jobText);
  if (!asked) return [];
  const have = englishLevel(resumeText);
  if (have && have >= asked) return [{ id: 'english', ok: true, advice: '' }];
  const advice = have ? W.englishBelow(W.levels[asked], W.levels[have])
    : mentionsEnglish(resumeText) ? W.englishNoLevel(W.levels[asked]) : W.englishMissing(W.levels[asked]);
  return [{ id: 'english', ok: false, advice }];
}

// two ways of writing the same name ("Postgres" and "PostgreSQL", "k8s" and "Kubernetes"),
// not two related things under one skill ("Scrum" and "agile methods")
function variants(a: string, b: string): boolean {
  const [x, y] = [a, b].map((s) => plain(s).replace(/[\s.\-/]/g, '')).sort((p, q) => p.length - q.length);
  if (x === y) return false;
  return y.startsWith(x) || x.length <= 3;
}

// the loose match comes back in plain form: find it again in the original line to quote it as written
function shown(match: string, line: string): string {
  const at = plain(line).indexOf(match);
  const same = at >= 0 && line.length === plain(line).length ? line.slice(at, at + match.length) : match;
  return `"${same}"`;
}
