import { lines, plain } from './text';

// "Inglês avançado" in the ad and "Inglês: intermediário" in the resume is the kind of gap a
// recruiter sees in a second, and the skill list only knows that both mention English.

/** 1 basic, 2 intermediate, 3 advanced, 4 fluent or native */
export type EnglishLevel = 1 | 2 | 3 | 4;

const LEVELS: [EnglishLevel, RegExp][] = [
  [4, /\b(fluente|fluencia|fluent|fluency|nativo|native|bilingue|bilingual|c2)\b/],
  [3, /\b(avancado|advanced|c1|proficiente|proficient)\b/],
  [2, /\b(intermediario|intermediate|conversacao|conversational|b1|b2)\b/],
  [1, /\b(basico|basic|elementar|elementary|a1|a2)\b/],
];

/** The English level a text states, from the first line that names English and a level. */
export function englishLevel(text: string): EnglishLevel | null {
  for (const line of lines(text)) {
    const flat = plain(line);
    if (!/\b(ingles|english)\b/.test(flat)) continue;
    const level = LEVELS.find(([, pattern]) => pattern.test(flat));
    if (level) return level[0];
  }
  return null;
}

/** Whether the resume names English at all, with a level or not. */
export const mentionsEnglish = (text: string) => /\b(ingles|english)\b/.test(plain(text));
