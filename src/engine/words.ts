// What the report says, in English and in Portuguese. Kept apart from the rules in match.ts,
// so changing a sentence can't change a score, and the two languages say the same thing.

export type Lang = 'en' | 'pt';

const list = (names: string[], and: string) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${and} ${names.at(-1)}`;

export interface Words {
  nothingToCompare: string;
  short(asked: number, have: number): string;
  strongListed(names: string[]): string;
  strongShown: string;
  oneMissing(name: string): string;
  manyMissing(count: number, names: string[], more: boolean): string;
  someListed(count: number): string;
  most: string;
  loose(found: number, of: number): string;

  contact(email: boolean, phone: boolean): string;
  links: string;
  linkedin: string;
  experience: string;
  tooLong(words: number): string;
  tooShort(words: number): string;
  numbers(have: number, of: number): string;
  weak(count: number, start: string): string;
  verbs: string;
  spelledPair(theirs: string, yours: string): string;
  spelling(pairs: string[]): string;
  shown(names: string[]): string;
  levels: Record<number, string>;
  englishBelow(asked: string, have: string): string;
  englishNoLevel(asked: string): string;
  englishMissing(asked: string): string;
  personalItems: { cpf: string; rg: string; marital: string; birth: string };
  personal(items: string[]): string;
  fillerItems: { references: string; objective: string };
  filler(items: string[]): string;
  opening(count: number, word: string): string;
  longLines(count: number, start: string): string;
  order: string;
  gap(months: number, from: string, to: string): string;
  dates(period: string): string;
  traits(words: string[]): string;
}

const en: Words = {
  nothingToCompare: "The ad doesn't mention any skill this knows yet, so there's nothing to compare.",
  short: (asked, have) => ` They ask for ${asked} years and the resume shows about ${have || 'less than one'}.`,
  strongListed: (names) => `A strong match: every requirement is in the resume, though ${names.join(', ')} only in a list.`,
  strongShown: 'A strong match: every requirement is in the resume, and shown in what you did.',
  oneMissing: (name) => `Close: one requirement isn't in the resume (${name}).`,
  manyMissing: (count, names, more) => `${count} requirements aren't in the resume: ${names.join(', ')}${more ? '…' : ''}.`,
  someListed: (count) => `Everything asked is there, but ${count} of it only in a list, never shown in a job or project.`,
  most: 'Most of what they ask is there.',
  loose: (found, of) => `Most of this ad isn't tech skills, which is what this knows best, so each requirement was compared by its own words: ${found} of ${of} show up in the resume. Take the score as a rough guide and read the ad yourself.`,

  contact: (email, phone) =>
    `Put ${list([!email && 'an email', !phone && 'a phone number'].filter(Boolean) as string[], 'and')} at the top. A recruiter who likes the resume needs a way to call.`,
  links: 'Add a LinkedIn or GitHub link. For a developer, a GitHub with real projects often says more than the resume.',
  linkedin: 'Add a LinkedIn link. A recruiter who likes the resume usually looks there next.',
  experience: 'There\'s no "Experience" or "Projects" section that this could find. Give what you did its own heading, so it stands out from the rest.',
  tooLong: (words) => `It's about ${words} words. One or two pages is what gets read; cut the oldest jobs to a line each.`,
  tooShort: (words) => `It's only about ${words} words. Say what you built, with what, and what came out of it.`,
  numbers: (have, of) => `Only ${have} of ${of} lines about your work have a number. "Cut the load time from 4 s to 1 s" or "used by 300 people a day" is what people remember.`,
  weak: (count, start) => `${count} line${count === 1 ? ' starts' : 's start'} like "${start}…". Say what you did instead: "built", "reduced", "automated".`,
  verbs: 'Few lines start with what you did. Start them with a verb in the past ("developed", "migrated", "led") so the reader sees the action first.',
  spelledPair: (theirs, yours) => `they write ${theirs}, you write ${yours}`,
  spelling: (pairs) => `${cap(pairs.join('; '))}. Some recruiting systems only match the exact word, so use theirs at least once.`,
  shown: (names) => {
    const one = names.length === 1;
    return `${names.join(', ')} ${one ? 'is' : 'are'} asked for but only appear${one ? 's' : ''} in a list. Mention ${one ? 'it' : 'them'} in a job or project where you actually used ${one ? 'it' : 'them'}.`;
  },
  levels: { 1: 'basic', 2: 'intermediate', 3: 'advanced', 4: 'fluent' },
  englishBelow: (asked, have) =>
    `They ask for ${asked} English and the resume says ${have}. If it's better than that today, update it; if not, say how you use it (reading docs, meetings) so it doesn't read as a no.`,
  englishNoLevel: (asked) => `They ask for ${asked} English and the resume names English without a level. Say which one, or the recruiter will guess low.`,
  englishMissing: (asked) => `They ask for ${asked} English and the resume doesn't mention languages. Add a line with your level.`,
  personalItems: { cpf: 'the CPF', rg: 'the RG', marital: 'the marital status', birth: 'the age or date of birth' },
  personal: (items) =>
    `Take out ${list(items, 'and')}. Nobody needs ${items.length === 1 ? 'it' : 'them'} to call you for an interview, and a resume goes through a lot of hands.`,
  fillerItems: { references: '"references on request" (it goes without saying)', objective: 'the objective that would fit anyone' },
  filler: (items) =>
    `Cut ${list(items, 'and')}. ${items.length === 1 ? 'That line' : 'Those lines'} could go in any resume; use the space for something you did, or turn the objective into the role you want ("Junior front-end developer").`,
  opening: (count, word) =>
    `${count} lines start with "${word}". Vary the verb ("built", "migrated", "cut", "set up") so each one reads as a different thing you did.`,
  longLines: (count, start) =>
    `${count === 1 ? 'One line' : `${count} lines`} about your work ${count === 1 ? 'runs' : 'run'} past 35 words (the longest starts "${start}..."). Split ${count === 1 ? 'it' : 'each'} into one thing you did and what came of it: a bullet that fills three rows gets skimmed.`,
  order: 'The jobs go from the oldest to the newest. Put the current one first: it is what gets read, and some readers stop there.',
  gap: (months, from, to) =>
    `There are ${months} months with nothing between two jobs (${from} to ${to}). The interviewer will ask about them anyway; a line on what you did then (a course, freelance work, a project, taking care of family) answers it first.`,
  dates: (period) =>
    `"${period}" ends before it starts, so one of the two dates is wrong. As it is, that job counts as no time at all.`,
  traits: (words) =>
    `${cap(list(words.map((w) => `"${w}"`), 'and'))} could be in anyone's resume, and nobody can check them. Keep the one that matters most and show it with something you did ("trained the two new hires" says more than "team player").`,
};

const pt: Words = {
  nothingToCompare: 'A vaga não cita nenhuma habilidade que isto conheça ainda, então não há o que comparar.',
  short: (asked, have) => ` Pedem ${asked} anos e o currículo mostra uns ${have || 'menos de um'}.`,
  strongListed: (names) => `Combina bem: todo requisito está no currículo, mas ${names.join(', ')} só numa lista.`,
  strongShown: 'Combina bem: todo requisito está no currículo, e aparece no que você fez.',
  oneMissing: (name) => `Perto: falta um requisito no currículo (${name}).`,
  manyMissing: (count, names, more) => `Faltam ${count} requisitos no currículo: ${names.join(', ')}${more ? '…' : ''}.`,
  someListed: (count) => `Tem tudo o que pedem, mas ${count} só numa lista, sem aparecer em nenhum trabalho ou projeto.`,
  most: 'A maior parte do que pedem está lá.',
  loose: (found, of) => `Quase nada desta vaga é habilidade de tecnologia, que é o que isto conhece melhor, então cada requisito foi comparado pelas próprias palavras: ${found} de ${of} aparecem no currículo. Use a nota como uma ideia geral e leia a vaga com calma.`,

  contact: (email, phone) =>
    `Coloque ${list([!email && 'um e-mail', !phone && 'um telefone'].filter(Boolean) as string[], 'e')} no topo. Quem gostar do currículo precisa ter como ligar.`,
  links: 'Coloque um link do LinkedIn ou do GitHub. Pra quem é dev, um GitHub com projetos de verdade muitas vezes diz mais que o currículo.',
  linkedin: 'Coloque o link do seu LinkedIn. Quem gostar do currículo normalmente vai olhar lá em seguida.',
  experience: 'Não achei uma seção de "Experiência" ou "Projetos". Dê ao que você fez um título próprio, pra se destacar do resto.',
  tooLong: (words) => `Tem umas ${words} palavras. Uma ou duas páginas é o que se lê; deixe os trabalhos mais antigos com uma linha cada.`,
  tooShort: (words) => `Tem só umas ${words} palavras. Diga o que você construiu, com o quê, e o que saiu disso.`,
  numbers: (have, of) => `Só ${have} de ${of} linhas sobre o seu trabalho têm um número. "Reduzi o carregamento de 4 s pra 1 s" ou "usado por 300 pessoas por dia" é o que fica na memória.`,
  weak: (count, start) => `${count} linha${count === 1 ? ' começa' : 's começam'} com "${start}…". Diga o que você fez: "desenvolvi", "reduzi", "automatizei".`,
  verbs: 'Poucas linhas começam com o que você fez. Comece com um verbo no passado ("desenvolvi", "migrei", "liderei"), pra quem lê ver a ação primeiro.',
  spelledPair: (theirs, yours) => `eles escrevem ${theirs}, você escreve ${yours}`,
  spelling: (pairs) => `${cap(pairs.join('; '))}. Alguns sistemas de recrutamento só reconhecem a palavra exata, então use a deles pelo menos uma vez.`,
  shown: (names) => {
    const one = names.length === 1;
    return `${names.join(', ')} ${one ? 'é pedido' : 'são pedidos'} mas só aparece${one ? '' : 'm'} numa lista. Cite ${one ? 'isso' : 'eles'} num trabalho ou projeto em que você usou de verdade.`;
  },
  levels: { 1: 'básico', 2: 'intermediário', 3: 'avançado', 4: 'fluente' },
  englishBelow: (asked, have) =>
    `Pedem inglês ${asked} e o currículo diz ${have}. Se hoje está melhor que isso, atualize; se não, diga como você usa (lendo documentação, em reuniões), pra não parecer um não.`,
  englishNoLevel: (asked) => `Pedem inglês ${asked} e o currículo cita inglês sem dizer o nível. Diga qual, senão quem lê chuta pra baixo.`,
  englishMissing: (asked) => `Pedem inglês ${asked} e o currículo não fala de idiomas. Coloque uma linha com o seu nível.`,
  personalItems: { cpf: 'o CPF', rg: 'o RG', marital: 'o estado civil', birth: 'a idade ou a data de nascimento' },
  personal: (items) =>
    `Tire ${list(items, 'e')} do currículo. Ninguém precisa disso pra te chamar pra entrevista, e o currículo passa por muitas mãos.`,
  fillerItems: { references: '"referências sob solicitação" (isso já se sabe)', objective: 'o objetivo que serve pra qualquer pessoa' },
  filler: (items) =>
    `Tire ${list(items, 'e')}. ${items.length === 1 ? 'Essa linha caberia' : 'Essas linhas caberiam'} em qualquer currículo; use o espaço pra algo que você fez, ou troque o objetivo pelo cargo que você quer ("Desenvolvedor front-end júnior").`,
  opening: (count, word) =>
    `${count} linhas começam com "${word}". Varie o verbo ("criei", "migrei", "reduzi", "montei"), pra cada uma soar como uma coisa diferente que você fez.`,
  longLines: (count, start) =>
    `${count === 1 ? 'Uma linha' : `${count} linhas`} sobre o seu trabalho ${count === 1 ? 'passa' : 'passam'} de 35 palavras (a maior começa com "${start}..."). Quebre ${count === 1 ? 'em' : 'cada uma em'} uma coisa que você fez e o que deu: item que ocupa três linhas é pulado na leitura.`,
  order: 'Os trabalhos estão do mais antigo pro mais novo. Coloque o atual primeiro: é ele que é lido, e tem gente que para por ali.',
  gap: (months, from, to) =>
    `Tem ${months} meses sem nada entre dois trabalhos (${from} a ${to}). Na entrevista vão perguntar de qualquer jeito; uma linha sobre o que você fez nesse tempo (curso, freela, projeto, cuidar da família) já responde antes.`,
  dates: (period) =>
    `"${period}" termina antes de começar, então uma das duas datas está errada. Do jeito que está, esse trabalho conta como tempo nenhum.`,
  traits: (words) =>
    `${cap(list(words.map((w) => `"${w}"`), 'e'))} cabem no currículo de qualquer pessoa, e ninguém tem como conferir. Fique com o que mais importa e mostre com algo que você fez ("treinei os dois novos da equipe" diz mais que "trabalho em equipe").`,
};

export const WORDS: Record<Lang, Words> = { en, pt };

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
