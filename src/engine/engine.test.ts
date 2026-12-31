import { describe, expect, it } from 'vitest';
import { skillsIn } from './find';
import { readJob } from './job';
import { analyze, fillerLines, longLines, personalData, repeatedOpening, traits } from './match';
import { englishLevel } from './english';
import { reportText } from './plaintext';
import { backwardsPeriod, experienceMonths, longestGap, oldestFirst, rangeStarts, readResume } from './resume';
import { SAMPLE_JOB, SAMPLE_RESUME } from './samples';

const ids = (line: string) => skillsIn(line).map((s) => s.id).sort();
const NOW = new Date(2026, 10, 7);

describe('finding skills in a line', () => {
  it('reads the usual spellings', () => {
    expect(ids('Node.js, NodeJS e node')).toEqual(['node']);
    expect(ids('ReactJS e React Native')).toEqual(['react', 'react-native']);
    expect(ids('C#, C++ e C')).toEqual(['c', 'cpp', 'csharp']);
    expect(ids('APIs RESTful com Express')).toEqual(['express', 'rest']);
    expect(ids('testes unitários e TDD')).toEqual(['tests']);
  });

  it("doesn't see skills inside other words or in plain English", () => {
    expect(ids('JavaScript')).toEqual(['javascript']);
    expect(ids('I go to the office to excel at the rest of the work')).toEqual([]);
    // the price of matching "Express" written the technical way: at the start of a sentence it counts
    expect(ids('express yourself, swift answers')).toEqual([]);
    expect(ids('Cientista de dados')).toEqual([]);
  });

  it('knows the data tools by their everyday names', () => {
    expect(ids('pipelines de dados com PySpark no Databricks e Airflow')).toEqual(['airflow', 'etl', 'spark']);
    expect(ids('modelos em dbt sobre o BigQuery')).toEqual(['dbt', 'warehouse']);
    expect(ids('Python e R para estatística')).toEqual(['python', 'r', 'statistics']);
  });

  it('knows the test tools of each stack', () => {
    expect(ids('JUnit 5 e Mockito no back, pytest nos scripts e Vitest no front')).toEqual(['junit', 'mockito', 'pytest', 'vitest']);
    expect(ids('servidores configurados com Ansible e Terraform')).toEqual(['ansible', 'terraform']);
  });

  it('a single letter only counts written as a name', () => {
    // "r" is a letter in plenty of places; "R" next to other tools is the language
    expect(ids('r. das flores, 120')).toEqual([]);
  });
});

describe('reading the job ad', () => {
  const job = readJob(SAMPLE_JOB);
  const weight = (id: string) => job.skills.find((s) => s.skill.id === id)?.weight;

  it('tells what is required from what is a plus', () => {
    expect(weight('react')).toBe('required');
    expect(weight('postgres')).toBe('required');
    expect(weight('tests')).toBe('required');
    expect(weight('kubernetes')).toBe('nice');
    expect(weight('graphql')).toBe('nice');
    // "metodologias ágeis" is in the description of the role, not in the requirements
    expect(weight('agile')).toBe('mentioned');
  });

  it("doesn't take the benefits as requirements", () => {
    expect(weight('english')).toBeUndefined();
  });

  it('finds the years and the level', () => {
    expect(job.years).toBe(3);
    expect(job.level).toBe('mid');
  });

  it('knows the other ways ads name their sections', () => {
    const ad = readJob([
      'Para essa vaga:', '- Java e Spring',
      'Será um plus:', '- Kafka',
      'Nice-to-have', '- Terraform',
      'O que temos pra você:', '- Aulas de inglês',
    ].join('\n'));
    const w = (id: string) => ad.skills.find((s) => s.skill.id === id)?.weight;
    expect([w('java'), w('spring')]).toEqual(['required', 'required']);
    expect([w('kafka'), w('terraform')]).toEqual(['nice', 'nice']);
    expect(w('english')).toBeUndefined();
  });

  it('a plus written inside the requirements is still a plus', () => {
    const inline = readJob('Requisitos:\n- Python\n- Docker (desejável)');
    expect(inline.skills.find((s) => s.skill.id === 'docker')?.weight).toBe('nice');
    expect(inline.skills.find((s) => s.skill.id === 'python')?.weight).toBe('required');
  });

  it('works in English too', () => {
    const en = readJob('Senior Backend Engineer\n\nRequirements\n- 5+ years of experience with Go\n\nNice to have\n- Kafka');
    expect(en.level).toBe('senior');
    expect(en.years).toBe(5);
    expect(en.skills.map((s) => [s.skill.id, s.weight])).toEqual([['go', 'required'], ['kafka', 'nice']]);
  });
});

describe('reading the resume', () => {
  const resume = readResume(SAMPLE_RESUME, NOW);

  it('knows where each skill shows up', () => {
    expect([...resume.evidence.get('react')!.sections]).toEqual(expect.arrayContaining(['experience', 'skills']));
    expect([...resume.evidence.get('aws')!.sections]).toEqual(['skills']);
    expect(resume.evidence.get('react')!.line).toContain('checkout');
  });

  it('adds up the experience without counting overlaps twice', () => {
    // mar 2023 - nov 2026 (45 months) + jan 2021 - feb 2023 (26 months)
    expect(resume.months).toBe(71);
    expect(experienceMonths('jan 2020 - dez 2021\n06/2021 - 03/2022', NOW)).toBe(27);
    expect(experienceMonths('2019 - 2020', NOW)).toBe(13);
    // the dashes Word and Google Docs put in by themselves
    expect(experienceMonths('01/2020 – 12/2021', NOW)).toBe(24);
    expect(experienceMonths('mar 2025 — atual', NOW)).toBe(21);
    expect(experienceMonths('jun 2026 - em andamento', NOW)).toBe(6);
  });

  it('knows other common names for the sections', () => {
    const other = readResume(
      'Trajetória profissional\nDev na Loja X, mar 2024 - atual, APIs em Node.js\n'
      + 'Hard skills:\nDocker, PostgreSQL\n'
      + 'Work history\nIntern at Y, 2022 - 2023, React\n',
      NOW,
    );
    expect([...other.sections].sort()).toEqual(['experience', 'skills']);
    expect([...other.evidence.get('node')!.sections]).toEqual(['experience']);
    expect([...other.evidence.get('docker')!.sections]).toEqual(['skills']);
    expect([...other.evidence.get('react')!.sections]).toEqual(['experience']);
  });

  it('finds the contact', () => {
    expect(resume.contact).toEqual({ email: true, phone: true, linkedin: true, github: true });
  });
});

describe('the match', () => {
  const report = analyze(SAMPLE_RESUME, SAMPLE_JOB, NOW);
  const result = (id: string) => report.skills.find((s) => s.skill.id === id)!;

  it('scores and names what is missing', () => {
    expect(report.missing.map((s) => s.skill.id)).toEqual(expect.arrayContaining(['kubernetes', 'graphql', 'next']));
    expect(report.score).toBeGreaterThan(60);
    expect(report.score).toBeLessThan(90);
    expect(report.years).toEqual({ asked: 3, have: 5 });
  });

  it('says when a requirement is there but only listed', () => {
    expect(report.verdict).toContain('AWS only in a list');
  });

  it('a skill only in the list counts less, and says so', () => {
    expect(result('aws').onlyListed).toBe(true);
    expect(result('react').onlyListed).toBe(false);
    const shown = report.checks.find((c) => c.id === 'shown')!;
    expect(shown.ok).toBe(false);
    expect(shown.advice).toContain('AWS');
  });

  it('points at the weak lines', () => {
    const weak = report.checks.find((c) => c.id === 'weak')!;
    expect(weak.ok).toBe(false);
    expect(weak.advice).toContain('2 lines');
    // quoted as written, accents and all
    expect(weak.advice).toContain('"Responsável por manter…"');
  });

  it('asks to write a skill the way the ad does', () => {
    const r = analyze('Experiência\n- Built the reports on Postgres and k8s', 'Requisitos:\n- PostgreSQL\n- Kubernetes', NOW);
    const spelling = r.checks.find((c) => c.id === 'spelling')!;
    expect(spelling.ok).toBe(false);
    expect(spelling.advice).toContain('They write "PostgreSQL", you write "Postgres"');
    expect(spelling.advice).toContain('"Kubernetes", you write "k8s"');
    const same = analyze('Experiência\n- Built it on postgresql', 'Requisitos:\n- PostgreSQL', NOW);
    expect(same.checks.find((c) => c.id === 'spelling')!.ok).toBe(true);
  });

  it('an empty ad says there is nothing to compare', () => {
    expect(analyze(SAMPLE_RESUME, 'Vaga de atendimento ao público').verdict).toContain('nothing to compare');
  });
});

describe('the report as text', () => {
  const text = reportText(analyze(SAMPLE_RESUME, SAMPLE_JOB, NOW), { shown: 'Skills shown' });

  it('lists every skill with a mark', () => {
    expect(text).toMatch(/^\d+\/100\. /);
    expect(text).toContain('✓ React');
    expect(text).toContain('~ AWS (only in a list)');
    expect(text).toContain('✗ Kubernetes (missing)');
  });

  it('ends with what to fix, numbered', () => {
    expect(text).toMatch(/To fix:\n  1\. /);
    expect(text).toContain('Skills shown. Agile, AWS');
  });
});

describe('in Portuguese', () => {
  const report = analyze(SAMPLE_RESUME, SAMPLE_JOB, NOW, 'pt');

  it('says the same thing, with the same score', () => {
    expect(report.score).toBe(analyze(SAMPLE_RESUME, SAMPLE_JOB, NOW).score);
    expect(report.verdict).toBe('Combina bem: todo requisito está no currículo, mas AWS só numa lista.');
  });

  it('the advice reads naturally, singular and plural', () => {
    const weak = report.checks.find((c) => c.id === 'weak')!;
    expect(weak.advice).toContain('2 linhas começam com "Responsável por manter…"');
    const shown = report.checks.find((c) => c.id === 'shown')!;
    expect(shown.advice).toContain('Agile, AWS são pedidos mas só aparecem numa lista');
    const r = analyze('Experiência\n- Built the reports on Postgres', 'Requisitos:\n- PostgreSQL', NOW, 'pt');
    expect(r.checks.find((c) => c.id === 'spelling')!.advice).toContain('Eles escrevem "PostgreSQL", você escreve "Postgres"');
  });
});


describe('a line to start from', () => {
  it('has the skill in it and brackets to fill, in both languages', async () => {
    const { suggestLine } = await import('./suggest');
    const { SKILLS } = await import('./skills');
    for (const skill of SKILLS) {
      for (const lang of ['en', 'pt'] as const) {
        const line = suggestLine(skill, lang);
        expect(line.toLowerCase()).toContain(skill.name.toLowerCase());
        expect(line).toMatch(/\[[^\]]+\]/);
      }
    }
    expect(suggestLine(SKILLS.find((s) => s.id === 'react')!, 'pt')).toMatch(/^Construí .* com React/);
  });
});

describe('several ads against one resume', () => {
  it('ranks them by score and says what each one misses', async () => {
    const { keepAd, rankAds, adTitle } = await import('./ads');
    const { SAMPLE_JOB, SAMPLE_RESUME } = await import('./samples');
    const java = 'Backend developer (Java)\nRequirements:\n- Java\n- Spring Boot\n- Kafka\n- 5+ years';
    let ads = keepAd([], SAMPLE_JOB, 'a');
    ads = keepAd(ads, java, 'b');
    // the same ad again, with different spacing, isn't kept twice
    expect(keepAd(ads, `  ${java.replace(/\n/g, '\n\n')} `, 'c')).toHaveLength(2);
    const ranked = rankAds(SAMPLE_RESUME, ads);
    expect(ranked.map((r) => r.ad.id)).toEqual(['a', 'b']);
    expect(ranked[0]!.score).toBeGreaterThan(ranked[1]!.score);
    expect(ranked[1]!.missing).toEqual(expect.arrayContaining(['Java', 'Kafka']));
    expect(ranked[1]!.required.total).toBeGreaterThanOrEqual(3);
    expect(adTitle(java)).toBe('Backend developer (Java)');
    expect(adTitle('x'.repeat(200))).toHaveLength(70);
  });
});

describe('an ad outside tech', () => {
  const ad = `Estágio em Nutrição
Requisitos:
- Cursando Nutrição a partir do 5º semestre
- Conhecimento em avaliação nutricional
- Cálculo de dietas e cardápios
- Atendimento ambulatorial
- Pacote Office (Excel)`;
  const nutrition = `Experiência
- Estágio em nutrição clínica no Hospital São Lucas (03/2025 - atual): avaliação nutricional de pacientes internados e elaboração de dietas e cardápios
Formação
- Nutrição, Universidade Mackenzie, 6º semestre
Habilidades
- Excel`;
  const dev = `Experiência
- Desenvolvi APIs em Node.js e React (2022 - atual)
Habilidades
- Excel, TypeScript`;

  it("doesn't call it a full match because Excel was the only skill it knew", () => {
    const r = analyze(dev, ad, NOW, 'pt');
    expect(r.loose.length).toBe(4);
    expect(r.loose.every((l) => !l.found)).toBe(true);
    expect(r.score).toBeLessThan(30);
    expect(r.verdict).toContain('pelas próprias palavras');
    expect(r.verdict).not.toContain('Tem tudo');
  });

  it('compares each requirement by its words', () => {
    const r = analyze(nutrition, ad, NOW);
    const found = (start: string) => r.loose.find((l) => l.line.startsWith(start))!.found;
    expect(found('Conhecimento em avaliação')).toBe(true);
    expect(found('Cálculo de dietas')).toBe(true);
    expect(found('Cursando Nutrição')).toBe(true);
    expect(found('Atendimento ambulatorial')).toBe(false);
    expect(r.score).toBeGreaterThan(60);
    expect(r.verdict).toContain('4 of 5');
  });

  it('a tech ad with a line or two outside the list is scored as before', () => {
    const r = analyze(SAMPLE_RESUME, SAMPLE_JOB, NOW);
    expect(r.loose).toEqual([]);
  });

  it("doesn't suggest a GitHub for a job outside tech", () => {
    const links = analyze(nutrition, ad, NOW).checks.find((c) => c.id === 'links')!;
    expect(links.advice).toContain('LinkedIn');
    expect(links.advice).not.toContain('GitHub');
  });

  it('the text copy lists those lines too', () => {
    expect(reportText(analyze(nutrition, ad, NOW), {})).toContain('✗ Atendimento ambulatorial');
  });
});

describe('personal data in the resume', () => {
  it('finds the CPF, RG, marital status and age the old templates ask for', () => {
    expect(personalData('Camila Duarte\nCPF: 123.456.789-09 | RG: 12.345.678-9\nBrasileira, solteira, 24 anos de idade')).toEqual(['cpf', 'rg', 'marital', 'birth']);
    expect(personalData('Data de nascimento: 03/04/2001')).toEqual(['birth']);
    expect(personalData('Ana\n123.456.789-09')).toEqual(['cpf']);
    // years of experience aren't an age, and "single page app" isn't a marital status
    expect(personalData('5 anos de experiência com React\nSingle page apps')).toEqual([]);
  });

  it('says what to take out, and is only there when there is something', () => {
    const job = 'Requisitos:\n- React';
    const check = analyze('Experiência\n- React\nEstado civil: casado\nCPF 12345678909', job, NOW, 'pt').checks.find((c) => c.id === 'personal');
    expect(check!.advice).toBe('Tire o CPF e o estado civil do currículo. Ninguém precisa disso pra te chamar pra entrevista, e o currículo passa por muitas mãos.');
    expect(analyze('Experiência\n- React', job, NOW).checks.find((c) => c.id === 'personal')).toBeUndefined();
  });
});

describe('lines that fit any resume', () => {
  it('finds references on request and the objective that says nothing', () => {
    expect(fillerLines('Experiência\n- React\nReferências disponíveis sob solicitação')).toEqual(['references']);
    expect(fillerLines('Objetivo: busco uma oportunidade de crescimento profissional')).toEqual(['objective']);
    // the heading on one line and the sentence on the next
    expect(fillerLines('OBJECTIVE\nSeeking a challenging position where I can grow\nReferences available upon request'))
      .toEqual(['references', 'objective']);
  });

  it('leaves an objective that names the role alone', () => {
    expect(fillerLines('Objetivo: Desenvolvedora front-end júnior')).toEqual([]);
    expect(fillerLines('Experiência\n- Atendi pedidos de referência bibliográfica')).toEqual([]);
  });

  it('is a check only when there is something', () => {
    const job = 'Requisitos:\n- React';
    const check = analyze('Experiência\n- React\nReferências sob pedido', job, NOW, 'pt').checks.find((c) => c.id === 'filler');
    expect(check!.advice).toContain('Tire "referências sob solicitação"');
    expect(analyze('Experiência\n- React', job, NOW).checks.find((c) => c.id === 'filler')).toBeUndefined();
  });
});

describe('lines that all start the same', () => {
  it('finds the verb that opens most of them, as it was written', () => {
    const lines = [
      'Desenvolvi a tela de checkout em React',
      'Desenvolvi a API de pedidos em Node',
      'Migrei o banco pra PostgreSQL',
      'desenvolvi testes de ponta a ponta com Playwright',
    ];
    expect(repeatedOpening(lines)).toEqual({ word: 'Desenvolvi', count: 3 });
  });

  it('leaves alone a resume that varies, short words and a long list with a few repeats', () => {
    expect(repeatedOpening(['Built the checkout', 'Migrated the database', 'Cut load time by half'])).toBeNull();
    expect(repeatedOpening(['O sistema de estoque', 'O app de entregas', 'O painel do admin'])).toBeNull();
    // three "Built" in ten lines is under a third
    const others = ['Migrated', 'Wrote', 'Designed', 'Automated', 'Reduced', 'Launched', 'Mentored'];
    expect(repeatedOpening([...['a', 'b', 'c'].map((x) => `Built the ${x} service`), ...others.map((v) => `${v} the thing`)])).toBeNull();
  });

  it('turns into a check with the count', () => {
    const resume = 'Experiência\n- Desenvolvi a tela de checkout\n- Desenvolvi a API de pedidos\n- Desenvolvi o painel do admin';
    const check = analyze(resume, 'Requisitos:\n- React', NOW, 'pt').checks.find((c) => c.id === 'opening');
    expect(check!.advice).toContain('3 linhas começam com "Desenvolvi"');
  });
});

describe('jobs from the oldest to the newest', () => {
  it('reads the starts in the order they are written', () => {
    expect(rangeStarts('Estágio\njan 2020 – dez 2021\nPleno\n03/2022 - atual')).toEqual([2020 * 12, 2022 * 12 + 2]);
  });

  it('only flags a list that goes up the whole way', () => {
    expect(oldestFirst(rangeStarts('2018 - 2019\n2019 - 2021\nmar 2022 - atual'))).toBe(true);
    expect(oldestFirst(rangeStarts('mar 2022 - atual\n2019 - 2021\n2018 - 2019'))).toBe(false);
    expect(oldestFirst(rangeStarts('2019 - 2021\n2018 - 2019\nmar 2022 - atual'))).toBe(false);
    // one job, or two that started together, say nothing about the order
    expect(oldestFirst(rangeStarts('2019 - 2021'))).toBe(false);
    expect(oldestFirst(rangeStarts('jan 2020 - 2021\njan 2020 - atual'))).toBe(false);
  });

  it('turns into a check, looking only at the experience section', () => {
    const order = (resume: string) => analyze(resume, 'Requisitos:\n- React', NOW, 'pt').checks.find((c) => c.id === 'order');
    const oldFirst = 'Experiência\nEstagiário, Loja X\n2019 - 2020\nDev React, Empresa Y\nmar 2021 - atual';
    expect(order(oldFirst)!.advice).toContain('do mais antigo pro mais novo');
    expect(order('Experiência\nDev React, Empresa Y\nmar 2021 - atual\nEstagiário, Loja X\n2019 - 2020')).toBeUndefined();
    // the education going up doesn't matter
    expect(order('Experiência\nDev, Y\n2021 - atual\nFormação\nTécnico 2015 - 2016\nFaculdade 2017 - 2021')).toBeUndefined();
  });
});

describe('the English level', () => {
  const ad = 'Requisitos:\n- React\n- Inglês avançado para reuniões com o time de fora';
  const check = (resume: string, job = ad) => analyze(resume, job, NOW).checks.find((c) => c.id === 'english');

  it('reads the level from either side, in either language', () => {
    expect(englishLevel('Idiomas\n- Inglês: intermediário (B2)')).toBe(2);
    expect(englishLevel('Languages\n- English - fluent')).toBe(4);
    expect(englishLevel('Advanced React and basic Spanish')).toBeNull();
  });

  it('says when the resume shows less than they ask', () => {
    expect(check('Idiomas\n- Inglês intermediário')!.advice).toContain('advanced English and the resume says intermediate');
    expect(check('Idiomas\n- Inglês')!.advice).toContain('without a level');
    expect(check('Experiência\n- React')!.advice).toContain("doesn't mention languages");
    expect(check('Idiomas\n- English: fluent')!.ok).toBe(true);
  });

  it('stays out of the way when the ad asks for no level', () => {
    expect(check('Idiomas\n- Inglês básico', 'Requisitos:\n- React\n- Inglês')).toBeUndefined();
  });
});

describe('words anyone could write about themselves', () => {
  it('finds them as written, each kind once, in the order they show up', () => {
    expect(traits('Sou proativa,  dinâmica e comunicativa. Proatividade é tudo.')).toEqual(['proativa', 'dinâmica', 'comunicativa']);
    expect(traits('Team player, fast learner and detail-oriented')).toEqual(['team player', 'fast learner', 'detail-oriented']);
  });

  it('leaves alone the same words when they mean something else, or when the ad asks for them', () => {
    expect(traits('Responsável por manter o deploy\nSolved it with dynamic programming')).toEqual([]);
    expect(traits('Proativo, organizado, trabalho em equipe', 'Requisitos:\n- Pessoa organizada')).toEqual(['proativo', 'trabalho em equipe']);
  });

  it('turns into a check from three on, in both languages', () => {
    const check = (resume: string, lang: 'en' | 'pt') =>
      analyze(resume, 'Requisitos:\n- React', NOW, lang).checks.find((c) => c.id === 'traits');
    const resume = 'Resumo\nProfissional proativo, dinâmico e com facilidade de aprender.\nExperiência\n- Criei telas em React';
    expect(check(resume, 'en')!.advice).toMatch(/^"proativo", "dinâmico" and "facilidade de aprender" could be in anyone's resume/);
    expect(check(resume, 'pt')!.advice).toMatch(/^"proativo", "dinâmico" e "facilidade de aprender" cabem no currículo/);
    expect(check('Resumo\nProativo e dinâmico', 'pt')).toBeUndefined();
    expect(analyze(SAMPLE_RESUME, SAMPLE_JOB, NOW).checks.find((c) => c.id === 'traits')).toBeUndefined();
  });
});

describe('lines too long to read', () => {
  const words = (n: number, first = 'Responsável') => [first, ...Array.from({ length: n - 1 }, (_, i) => `palavra${i}`)].join(' ');

  it('counts the lines past 35 words and quotes how the longest starts', () => {
    const lines = [words(40, '- Fiquei'), 'Built the checkout in React', words(50)];
    expect(longLines(lines)).toEqual({ count: 2, start: 'Responsável palavra0 palavra1 palavra2' });
    expect(longLines(['Built the checkout in React', words(35)])).toBeNull();
    expect(longLines([words(36, '•')])?.start).toBe('palavra0 palavra1 palavra2');
  });

  it('turns into a check in both languages', () => {
    const resume = `Experiência\nDev Pleno\nmar 2023 - atual\n${words(42)}\nFormação\n${words(60)}`;
    const en = analyze(resume, 'Requirements:\n- React', NOW).checks.find((c) => c.id === 'long');
    expect(en?.advice).toMatch(/^One line about your work runs past 35 words \(the longest starts "Responsável palavra0/);
    const pt = analyze(resume, 'Requisitos:\n- React', NOW, 'pt').checks.find((c) => c.id === 'long');
    expect(pt?.advice).toMatch(/^Uma linha sobre o seu trabalho passa de 35 palavras/);
    // the sample resume keeps its lines short
    expect(analyze(SAMPLE_RESUME, SAMPLE_JOB, NOW).checks.find((c) => c.id === 'long')).toBeUndefined();
  });
});

describe('a period that ends before it starts', () => {
  const find = (...lines: string[]) => backwardsPeriod(lines, new Date(2026, 11, 26));

  it('is quoted as it was written', () => {
    expect(find('Dev Pleno, Empresa X', 'mar 2023 – jan 2022')).toBe('mar 2023 - jan 2022');
    expect(find('Dev, Empresa X | 05/2024 - 02/2024')).toBe('05/2024 - 02/2024');
    // still there, but starting years from now
    expect(find('mar 2032 - atual')).toBe('mar 2032 - atual');
  });

  it('leaves good dates and numbers that are not dates alone', () => {
    expect(find('jan 2022 - mar 2023', '2019 - 2020', 'dez 2025 - atual')).toBeNull();
    // the same month, and an end with only the year, which can be December
    expect(find('mar 2022 - mar 2022', 'mar 2022 - 2022')).toBeNull();
    expect(find('Cut the response from 2000 to 1200 ms')).toBeNull();
    expect(find('Moved the reports that the whole sales team used every day from 2020 to 2019 servers')).toBeNull();
  });

  it('turns into a check, only for the experience', () => {
    const dates = (resume: string, lang: 'en' | 'pt') =>
      analyze(resume, 'Requisitos:\n- React', NOW, lang).checks.find((c) => c.id === 'dates');
    const wrong = 'Experiência\nDev React, Empresa Y\nmar 2023 - jan 2022';
    expect(dates(wrong, 'en')!.advice).toMatch(/^"mar 2023 - jan 2022" ends before it starts/);
    expect(dates(wrong, 'pt')!.advice).toMatch(/^"mar 2023 - jan 2022" termina antes de começar/);
    expect(dates('Experiência\nDev React\n2021 - atual\nFormação\n2021 - 2017', 'en')).toBeUndefined();
  });
});

describe('time between jobs', () => {
  const now = new Date(2026, 11, 18);

  it('finds the longest stretch with nothing in it', () => {
    const gap = longestGap('Pleno\nmar 2023 - atual\nJúnior\n01/2020 – 06/2022', now);
    // July 2022 to February 2023
    expect(gap).toEqual({ months: 8, from: 2022 * 12 + 6, to: 2023 * 12 + 2 });
    // the biggest one, when there are two
    expect(longestGap('jan 2024 - atual\njan 2022 - jun 2023\njan 2020 - mai 2021', now)?.months).toBe(7);
  });

  it('leaves short breaks, overlapping jobs and the time since the last job alone', () => {
    expect(longestGap('jun 2022 - atual\njan 2020 - jan 2022', now)).toBeNull();
    expect(longestGap('jan 2021 - atual\njan 2020 - dez 2022', now)).toBeNull();
    expect(longestGap('jan 2020 - mar 2022', now)).toBeNull();
    // a job inside a longer one doesn't open a gap after it
    expect(longestGap('jan 2018 - dez 2022\nmar 2019 - abr 2019\njan 2023 - atual', now)).toBeNull();
    // only the years: 2020 could have gone until December
    expect(longestGap('2021 - atual\n2018 - 2020', now)).toBeNull();
  });

  it('turns into a check with the months written out', () => {
    const resume = 'Experiência\nDev Pleno\nmar 2023 - atual\nDev Júnior\n01/2020 – 06/2022\nFormação\n2015 - 2019';
    const en = analyze(resume, 'Requirements:\n- React', NOW).checks.find((c) => c.id === 'gap');
    expect(en?.advice).toMatch(/^There are 8 months with nothing between two jobs \(07\/2022 to 02\/2023\)/);
    const pt = analyze(resume, 'Requisitos:\n- React', NOW, 'pt').checks.find((c) => c.id === 'gap');
    expect(pt?.advice).toMatch(/^Tem 8 meses sem nada entre dois trabalhos \(07\/2022 a 02\/2023\)/);
    // school dates aren't jobs
    const study = analyze('Experiência\nmar 2023 - atual\nFormação\n2015 - 2019', 'Requisitos:\n- React', NOW);
    expect(study.checks.find((c) => c.id === 'gap')).toBeUndefined();
  });
});
