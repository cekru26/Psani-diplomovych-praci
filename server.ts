import { GoogleGenAI } from '@google/genai';
import {
  AlignmentType,
  Document,
  Footer,
  HeadingLevel,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  TextRun,
} from 'docx';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type {
  AcademicSource,
  Chapter,
  StyleProfile,
  ThesisProject,
} from './src/types.ts';

dotenv.config();

const PORT = 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY není nastaven v prostředí serveru.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractCitedUrls(interaction: { steps?: Array<Record<string, unknown>> }): Array<{ url: string; title?: string }> {
  const seen = new Set<string>();
  const urls: Array<{ url: string; title?: string }> = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            if (ann.type === 'url_citation' && typeof ann.url === 'string' && !seen.has(ann.url)) {
              seen.add(ann.url);
              urls.push({
                url: ann.url,
                title: typeof ann.title === 'string' ? ann.title : undefined,
              });
            }
          }
        }
      }
    }
  }
  return urls;
}

function buildMasterContext(
  project: Partial<ThesisProject>,
  chapters: Array<Partial<Chapter>> = [],
  sources: Array<Partial<AcademicSource>> = []
): string {
  const approvedSources = sources.filter((s) => s.approvalStatus === 'approved');
  const style = project.styleProfile;
  const aiPatterns = (project.aiPatternsRegistry ?? []).slice(0, 15);
  const bindingRules = project.bindingRules ?? [];

  const chapterSummaryBlock = chapters
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((ch) => {
      const preview = (ch.content ?? '').trim().slice(0, 600);
      return `- [${ch.numberLabel || ''} ${ch.title || ''}] (status: ${ch.status}, rozsah cíl: ${ch.targetExtent ?? 0}, uzamčeno: ${ch.locked ? 'ANO' : 'NE'})
  Účel: ${ch.purpose || 'neuveden'}
  Zahrnout: ${ch.includeTopics || 'neuvedeno'}
  Vynechat: ${ch.excludeTopics || 'neuvedeno'}
  Aktuální text (ukázka): ${preview ? preview : '(zatím prázdné)'}`;
    })
    .join('\n');

  const sourcesBlock = approvedSources
    .map((src) => {
      const passagesText = (src.passages ?? [])
        .map(
          (p) =>
            `    * Pasáž [sourceId=${src.id} | passageId=${p.id} | str. ${p.page} | ${p.section} | ${p.paragraph}]: "${p.quote}"`
        )
        .join('\n');
      return `- Zdroj [sourceId=${src.id}]: ${src.apa7Citation || src.title} (DOI: ${src.doi || 'neuvedeno'}, typ: ${src.studyType || 'odborný článek'})
  Shrnutí: ${src.summary || ''}
  Cíl: ${src.analysis?.goal || ''} | Metodologie: ${src.analysis?.methodology || ''} | Výsledky: ${src.analysis?.mainFindings || ''} | Limity: ${src.analysis?.limits || ''}
  Ověřené pasáže s čísly stran:
${passagesText || '    (žádné pasáže zatím nevytěženy)'}`;
    })
    .join('\n');

  return `=== ZÁKLADNÍ ZADÁNÍ PRÁCE (OKNO 1) ===
Název: ${project.title || ''}
Téma: ${project.topic || ''}
Typ práce: ${project.workType || 'diplomová'}
Jazyk: ${project.language || 'Čeština'}
Citační norma: ${project.citationStandard || 'APA 7'}
Požadovaný rozsah: ${project.targetExtentValue ?? 60} ${project.targetExtentUnit || 'normostrany'}
Oficiální zadání: ${project.officialAssignment || ''}
Hlavní cíl: ${project.mainGoal || ''}
Dílčí cíle: ${(project.subGoals ?? []).join(' | ')}
Výzkumné otázky: ${(project.researchQuestions ?? []).join(' | ')}
Požadavky vedoucího: ${project.supervisorRequirements || ''}
Metodické pokyny fakulty (${project.facultyGuidelinesName || 'neuvedeno'}): ${project.facultyGuidelinesSummary || ''}

=== STYL PSANÍ UŽIVATELE (OKNO 2) ===
Délka a struktura vět: ${style?.sentenceLength || ''}
Slovní zásoba: ${style?.vocabulary || ''}
Argumentace: ${style?.argumentation || ''}
Odbornost: ${style?.expertiseLevel || ''}
Propojování odstavců: ${style?.paragraphTransitions || ''}
Práce se zdroji: ${style?.sourceIntegration || ''}
Úvodní a závěrečné formulace: ${style?.introClosingPhrases || ''}
Vlastní úvahy: ${style?.personalReflection || ''}
Chyby ze vzorových prací, které NEOPAKOVAT: ${(style?.errorsToAvoid ?? []).join('; ')}
Vlastní poznámky ke stylu: ${style?.customNotes || ''}

=== TYPICKÉ ZNAKY AI TEXTŮ, KTERÝM SE AKTIVNĚ VYHÝBAT ===
${aiPatterns.map((p) => `- ${p.pattern} (vyhni se: "${p.exampleBad}") -> ${p.howToAvoid}`).join('\n') || 'Vyhýbej se klišé, nadužívání triád, prázdným frázím typu "V dnešní uspěchané době", "Je důležité poznamenat", mechanickým přechodům a symetrickým šablonovitým odstavcům.'}

=== ZÁVAZNÁ PRAVIDLA PRO AI ===
${bindingRules.map((r, i) => `${i + 1}. ${r}`).join('\n')}

=== GLOBÁLNÍ PAMĚŤ PROJEKTU (OSNOVA A KAPITOLY) ===
${chapterSummaryBlock || '(žádné kapitoly)'}

=== SCHVÁLENÉ ODBORNÉ ZDROJE (POUZE Z TĚCHTO LZE VYCHÁZET) ===
${sourcesBlock || '(žádné schválené zdroje)'}`;
}

function parseJsonSafe<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced && fenced[1]) {
      try {
        return JSON.parse(fenced[1].trim()) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '28mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // 1. Window 1: Extract summary from uploaded faculty guidelines (PDF or text)
  app.post('/api/ai/parse-guidelines', async (req, res) => {
    try {
      const { filename, textContent, pdfBase64 } = req.body as {
        filename?: string;
        textContent?: string;
        pdfBase64?: string;
      };
      const ai = getAiClient();
      const inputBlocks: Array<Record<string, unknown>> = [];
      if (pdfBase64 && typeof pdfBase64 === 'string') {
        inputBlocks.push({
          type: 'document',
          mime_type: 'application/pdf',
          data: pdfBase64,
        });
      }
      inputBlocks.push({
        type: 'text',
        text: `Analyzuj přiložené metodické pokyny fakulty (${filename || 'dokument'}) a vytvoř stručné, přesné shrnutí formálních a obsahových požadavků (rozsah, citační norma, struktura, formátování, povinné náležitosti), kterým se má řídit psaní práce.\n${textContent ? `\nText pokynů:\n${textContent.slice(0, 30000)}` : ''}`,
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: inputBlocks as never,
        system_instruction: 'Odpověz česky, věcně, strukturovaně a bez zbytečné omáčky.',
        store: false,
      });

      res.json({ summary: interaction.output_text?.trim() || '' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Chyba při zpracování metodických pokynů.';
      res.status(500).json({ error: message });
    }
  });

  // 2. Window 2: Analyze personal writing style from uploaded samples
  app.post('/api/ai/analyze-style', async (req, res) => {
    try {
      const { samples, filenames } = req.body as {
        samples?: Array<{ name: string; text?: string; pdfBase64?: string }>;
        filenames?: string[];
      };
      if (!samples || samples.length === 0) {
        res.status(400).json({ error: 'Nahrajte alespoň jednu ukázkovou práci nebo text.' });
        return;
      }

      const ai = getAiClient();
      const inputBlocks: Array<Record<string, unknown>> = [];
      for (const s of samples.slice(0, 4)) {
        if (s.pdfBase64) {
          inputBlocks.push({
            type: 'document',
            mime_type: 'application/pdf',
            data: s.pdfBase64,
          });
        }
        if (s.text) {
          inputBlocks.push({
            type: 'text',
            text: `Ukázková práce (${s.name}):\n${s.text.slice(0, 20000)}`,
          });
        }
      }

      inputBlocks.push({
        type: 'text',
        text: `Analyzuj styl psaní autora výhradně jako vzor vyjadřování (nikoliv jako odborný zdroj nové práce). Popiš česky každý z uvedených parametrů a odděl od osobního stylu skutečné gramatické či stylistické chyby, které se nemají přebírat.`,
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: inputBlocks as never,
        system_instruction:
          'Jsi lingvista a stylistický analytik akademických textů. Rozeznávej autentický autorský rukopis od gramatických nebo stylistických chyb.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              sentenceLength: { type: 'string' },
              vocabulary: { type: 'string' },
              argumentation: { type: 'string' },
              expertiseLevel: { type: 'string' },
              paragraphTransitions: { type: 'string' },
              sourceIntegration: { type: 'string' },
              introClosingPhrases: { type: 'string' },
              personalReflection: { type: 'string' },
              errorsToAvoid: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'sentenceLength',
              'vocabulary',
              'argumentation',
              'expertiseLevel',
              'paragraphTransitions',
              'sourceIntegration',
              'introClosingPhrases',
              'personalReflection',
              'errorsToAvoid',
            ],
          },
        },
      });

      const parsed = parseJsonSafe<Partial<StyleProfile>>(interaction.output_text, {});
      res.json({
        styleProfile: {
          sentenceLength: parsed.sentenceLength || '',
          vocabulary: parsed.vocabulary || '',
          argumentation: parsed.argumentation || '',
          expertiseLevel: parsed.expertiseLevel || '',
          paragraphTransitions: parsed.paragraphTransitions || '',
          sourceIntegration: parsed.sourceIntegration || '',
          introClosingPhrases: parsed.introClosingPhrases || '',
          personalReflection: parsed.personalReflection || '',
          errorsToAvoid: Array.isArray(parsed.errorsToAvoid) ? parsed.errorsToAvoid.slice(0, 25) : [],
          customNotes: '',
          sampleFilenames: filenames ?? samples.map((s) => s.name),
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Analýza stylu selhala.';
      res.status(500).json({ error: message });
    }
  });

  // 3. Window 2: Web-grounded research of typical AI-generated writing traits (Wikipedia, linguistic articles)
  app.post('/api/ai/research-ai-patterns', async (req, res) => {
    try {
      const { language } = req.body as { language?: string };
      const ai = getAiClient();

      // Step 1: Google Search grounded research
      const searchInteraction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Vyhledej na internetu odborné články, stránky Wikipedie (např. Wikipedia: Signs of AI writing, AI slop, výzkumy stylistických znaků textů generovaných LLM) a lingvistické studie popisující nejčastější charakteristické znaky textů generovaných AI v akademickém psaní (${language || 'Čeština'} a angličtina). Identifikuj konkrétní stylistické nedostatky, šablonovité formulace, opakující se jazykové vzorce (např. trojčleny, nadužívání "klíčové", "zásadní", "v dnešní době", mechanické přechody) a nepřirozené větné konstrukce.`,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const groundedUrls = extractCitedUrls(
        searchInteraction as unknown as { steps?: Array<Record<string, unknown>> }
      );

      // Step 2: Structure into concrete anti-AI checklist items with real grounded URLs
      const structured = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Na základě tohoto vyhledaného materiálu vytvoř systematický seznam 8–12 konkrétních znaků AI textů, kterým se má systém při psaní akademické práce vyhýbat. Ke každému přiřaď nejrelevantnější skutečnou URL ze zjištěných zdrojů.\n\nNalezené texty:\n${searchInteraction.output_text || ''}\n\nNalezené URL citace:\n${JSON.stringify(groundedUrls)}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                pattern: { type: 'string' },
                exampleBad: { type: 'string' },
                howToAvoid: { type: 'string' },
                sourceTitle: { type: 'string' },
                sourceUrl: { type: 'string' },
              },
              required: ['id', 'pattern', 'exampleBad', 'howToAvoid', 'sourceTitle', 'sourceUrl'],
            },
          },
        },
      });

      const patterns = parseJsonSafe<Array<Record<string, string>>>(structured.output_text, []);
      res.json({
        patterns: patterns.slice(0, 20),
        groundedSources: groundedUrls,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Vyhledání znaků AI textů selhalo.';
      res.status(500).json({ error: message });
    }
  });

  // 4. Window 3: Outline diagnostics (overlaps, illogical order, missing topics, extent mismatch)
  app.post('/api/ai/check-outline', async (req, res) => {
    try {
      const { project, chapters } = req.body as {
        project: ThesisProject;
        chapters: Chapter[];
      };
      const ai = getAiClient();
      const context = buildMasterContext(project, chapters, []);

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `${context}\n\nProveď důkladnou kontrolu osnovy práce. Zkontroluj:\n1) překrývání témat mezi kapitolami,\n2) nelogickou strukturu nebo pořadí kapitol,\n3) chybějící témata vzhledem k oficiálnímu zadání, hlavním/dílčím cílům a výzkumným otázkám,\n4) neodpovídající rozsah (součet cílových rozsahů kapitol vs. požadovaný celkový rozsah ${project.targetExtentValue} ${project.targetExtentUnit}).`,
        system_instruction:
          'Jsi metodologický oponent bakalářských a diplomových prací. Hledej reálné mezery, duplicity a nesoulad v osnově.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                severity: { type: 'string', enum: ['error', 'warning', 'info'] },
                area: { type: 'string' },
                message: { type: 'string' },
                suggestion: { type: 'string' },
              },
              required: ['severity', 'area', 'message', 'suggestion'],
            },
          },
        },
      });

      const diagnostics = parseJsonSafe(interaction.output_text, []);
      res.json({ diagnostics });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Kontrola osnovy selhala.';
      res.status(500).json({ error: message });
    }
  });

  // 5. Window 4: Grounded search for real academic sources via Google Search
  app.post('/api/ai/search-sources', async (req, res) => {
    try {
      const { project, queryText, targetChapterLabel, maxAgeYears, includeSeminal } = req.body as {
        project: ThesisProject;
        queryText: string;
        targetChapterLabel?: string;
        maxAgeYears?: number;
        includeSeminal?: boolean;
      };
      const ai = getAiClient();
      const currentYear = new Date().getFullYear();
      const minYear = maxAgeYears ? currentYear - maxAgeYears : currentYear - 5;

      const searchPrompt = `Vyhledej skutečně existující recenzované odborné články, empirické studie, systematické přehledy a metaanalýzy (případně zásadní teoretické práce) k tomuto dotazu:
Dotaz: "${queryText}"
Kontext práce: ${project.title} (${project.topic})
Doporučená kapitola: ${targetChapterLabel || 'libovolná'}
Preferované stáří zdrojů: od roku ${minYear} do ${currentYear}${includeSeminal ? ' (včetně starších zásadních teoretických publikací, pokud jsou klíčové)' : ''}.

POŽADAVEK: Najdi pouze skutečně existující publikace se skutečným DOI nebo přímým odkazem na odbornou databázi (PubMed, Crossref, ScienceDirect, Springer, Wiley, Taylor & Francis, APA PsycNet, Google Scholar apod.). Uveď přesný název, autory, rok, časopis, DOI, URL a zda je dostupný plný text.`;

      const searchInteraction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: searchPrompt,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const groundedUrls = extractCitedUrls(
        searchInteraction as unknown as { steps?: Array<Record<string, unknown>> }
      );

      const structured = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Z výše nalezených REÁLNÝCH vědeckých publikací vytvoř strukturovaný seznam 4–6 nejrelevantnějších kandidátů.
NIKDY nevymýšlej DOI, autory, rok ani URL, které nebyly nalezeny ve výsledcích vyhledávání níže. Pokud DOI nebylo v textu potvrzeno, uveď prázdný řetězec "".
Ke každému zdroji vytvoř kompletní záznam dle normy ${project.citationStandard || 'APA 7'}.

Výsledek vyhledávání:
${searchInteraction.output_text || ''}

Ověřené URL z vyhledávání:
${JSON.stringify(groundedUrls)}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                authors: { type: 'string' },
                year: { type: 'integer' },
                journal: { type: 'string' },
                doi: { type: 'string' },
                url: { type: 'string' },
                apa7Citation: { type: 'string' },
                studyType: { type: 'string' },
                fullTextAvailable: { type: 'boolean' },
                isSeminal: { type: 'boolean' },
                summary: { type: 'string' },
                relevanceReason: { type: 'string' },
                recommendedChapter: { type: 'string' },
              },
              required: [
                'title',
                'authors',
                'year',
                'journal',
                'doi',
                'url',
                'apa7Citation',
                'studyType',
                'fullTextAvailable',
                'isSeminal',
                'summary',
                'relevanceReason',
                'recommendedChapter',
              ],
            },
          },
        },
      });

      const candidates = parseJsonSafe<Array<Record<string, unknown>>>(structured.output_text, []);
      res.json({ candidates, groundedUrls });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Vyhledávání zdrojů selhalo.';
      res.status(500).json({ error: message });
    }
  });

  // 6. Window 5: Analyze uploaded PDF source -> card + structured analysis + exact page-indexed passages + duplicate check
  app.post('/api/ai/analyze-pdf', async (req, res) => {
    try {
      const { filename, pdfBase64, textFallback, existingSources } = req.body as {
        filename: string;
        pdfBase64?: string;
        textFallback?: string;
        existingSources?: Array<{ id: string; title: string; doi: string; year: number }>;
      };

      if (!pdfBase64 && !textFallback) {
        res.status(400).json({ error: 'Chybí obsah nahraného PDF nebo textu.' });
        return;
      }

      const ai = getAiClient();
      const inputBlocks: Array<Record<string, unknown>> = [];
      if (pdfBase64) {
        inputBlocks.push({
          type: 'document',
          mime_type: 'application/pdf',
          data: pdfBase64,
        });
      }
      inputBlocks.push({
        type: 'text',
        text: `Analyzuj tento nahraný odborný dokument (${filename}).
1. Vytěž přesné bibliografické údaje (název, autoři, rok, časopis, DOI, URL, citace dle APA 7, typ studie).
2. Vypracuj strukturovanou analýzu v češtině: Cíl studie, Teoretická východiska, Výzkumný soubor, Metodologie, Hlavní výsledky, Limity studie.
3. Vytěž 5 až 10 PŘESNÝCH DOSLOVNÝCH pasáží (citací v originálním jazyce dokumentu) včetně přesného čísla strany (page), názvu sekce (section, např. Introduction, Methods, Discussion) a odstavce (paragraph), aby bylo možné každé budoucí tvrzení přímo prokliknout a ověřit v PDF.
4. Zkontroluj případné duplicity nebo nesrovnalosti vůči existujícím zdrojům v knihovně: ${JSON.stringify(existingSources ?? [])}.
${textFallback ? `\nText dokumentu:\n${textFallback.slice(0, 40000)}` : ''}`,
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: inputBlocks as never,
        system_instruction:
          'Jsi přísný akademický analytik PDF zdrojů. Nikdy nevymýšlej pasáže ani čísla stran – uváděj výhradně doslovné citace skutečně přítomné v dokumentu.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              authors: { type: 'string' },
              year: { type: 'integer' },
              journal: { type: 'string' },
              doi: { type: 'string' },
              url: { type: 'string' },
              apa7Citation: { type: 'string' },
              studyType: { type: 'string' },
              summary: { type: 'string' },
              duplicateWarning: { type: 'string' },
              analysis: {
                type: 'object',
                properties: {
                  goal: { type: 'string' },
                  theoreticalBackground: { type: 'string' },
                  sample: { type: 'string' },
                  methodology: { type: 'string' },
                  mainFindings: { type: 'string' },
                  limits: { type: 'string' },
                },
                required: [
                  'goal',
                  'theoreticalBackground',
                  'sample',
                  'methodology',
                  'mainFindings',
                  'limits',
                ],
              },
              passages: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    page: { type: 'integer' },
                    section: { type: 'string' },
                    paragraph: { type: 'string' },
                    quote: { type: 'string' },
                    note: { type: 'string' },
                  },
                  required: ['id', 'page', 'section', 'paragraph', 'quote', 'note'],
                },
              },
            },
            required: [
              'title',
              'authors',
              'year',
              'journal',
              'doi',
              'url',
              'apa7Citation',
              'studyType',
              'summary',
              'duplicateWarning',
              'analysis',
              'passages',
            ],
          },
        },
      });

      const parsed = parseJsonSafe<Record<string, unknown>>(interaction.output_text, {});
      res.json({ parsed });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Analýza PDF zdroje selhala.';
      res.status(500).json({ error: message });
    }
  });

  // 7. Window 5: Synthesize approved sources before writing a chapter
  app.post('/api/ai/synthesize-chapter', async (req, res) => {
    try {
      const { project, chapter, chapters, sources } = req.body as {
        project: ThesisProject;
        chapter: Chapter;
        chapters: Chapter[];
        sources: AcademicSource[];
      };
      const ai = getAiClient();
      const context = buildMasterContext(project, chapters, sources);

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `${context}\n\nVytvoř pro kapitolu "${chapter.numberLabel} ${chapter.title}" (účel: ${chapter.purpose}) odbornou SYNTÉZU schválených zdrojů v češtině.\nNepředkládej prostý výčet shrnutí jednotlivých studií po sobě! Místo toho logicky strukturuj:\n1. Společná zjištění a konsenzus v literatuře\n2. Rozdíly a rozpory mezi studiemi\n3. Metodologické odlišnosti (vzorky, design, limity)\n4. Mezery v dosavadním poznání\n5. Doporučenou argumentační linii pro tuto kapitolu (s uvedením přesných citací a čísel stran schválených zdrojů).`,
        system_instruction:
          'Vycházej výhradně ze schválených zdrojů v kontextu. Pokud schválené zdroje pro některou část nestačí, výslovně na to upozorni.',
        store: false,
      });

      res.json({ synthesis: interaction.output_text?.trim() || '' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Syntéza zdrojů selhala.';
      res.status(500).json({ error: message });
    }
  });

  // 8. Window 6: Writing assistant (selection-scoped proposal OR local/global chat)
  app.post('/api/ai/writing-assist', async (req, res) => {
    try {
      const {
        project,
        chapters,
        sources,
        activeChapter,
        selectedText,
        instruction,
        mode,
        chatScope,
      } = req.body as {
        project: ThesisProject;
        chapters: Chapter[];
        sources: AcademicSource[];
        activeChapter: Chapter;
        selectedText?: string;
        instruction: string;
        mode: 'proposal' | 'chat' | 'verify';
        chatScope?: 'local' | 'global';
      };

      if (activeChapter?.locked && mode === 'proposal') {
        res.status(400).json({
          error: 'Tato kapitola je uzamčená. Pro úpravy ji nejprve odemkněte v osnově nebo hlavičce editoru.',
        });
        return;
      }

      const ai = getAiClient();
      const context = buildMasterContext(project, chapters, sources);

      if (mode === 'chat') {
        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: `${context}\n\nRežim chatu: ${chatScope === 'global' ? 'Globální chat nad celou prací' : `Lokální chat ke kapitole ${activeChapter?.numberLabel} ${activeChapter?.title}`}.\nAktuální text kapitoly:\n${activeChapter?.content || '(prázdné)'}\n\nDotaz uživatele: ${instruction}`,
          system_instruction:
            'Jsi akademický odborný konzultant. Řiď se závaznými pravidly pro AI, individuálním stylem autora a vyhýbej se AI stylistickým klišé. Nikdy nevymýšlej zdroje ani výsledky.',
          store: false,
        });
        res.json({ reply: interaction.output_text?.trim() || '' });
        return;
      }

      const promptText = `${context}

Aktuální kapitola: ${activeChapter?.numberLabel || ''} ${activeChapter?.title || ''}
Účel kapitoly: ${activeChapter?.purpose || ''}
Témata k zahrnutí: ${activeChapter?.includeTopics || ''}
Témata k vynechání: ${activeChapter?.excludeTopics || ''}

${selectedText ? `OZNAČENÝ ÚSEK TEXTU K ÚPRAVĚ / OVĚŘENÍ:\n"""\n${selectedText}\n"""` : `CELÝ TEXT KAPITOLY:\n"""\n${activeChapter?.content || ''}\n"""`}

POŽADAVEK UŽIVATELE (${mode === 'verify' ? 'Ověření tvrzení ve schválených zdrojích' : 'Návrh úpravy textu'}):
${instruction}

POVINNÝ FORMÁT CITOVÁNÍ V NÁVRHU TEXTU:
Pro každé odborné tvrzení vycházející ze schváleného zdroje vlož do návrhu textu přesný proklikávací marker ve formátu:
[[cite:SOURCE_ID:PASSAGE_ID|Autor, Rok, s. X]]
např. [[cite:src1:p1|Fazel et al., 2022, s. 17]] — použij skutečná sourceId a passageId ze seznamu schválených zdrojů výše!
Pokud schválené zdroje neposkytují dostatek podkladů pro některé tvrzení, výslovně to uveď v insufficientSourcesWarning a tvrzení si nevymýšlej.
U nepřímých závěrů vysvětli v indirectInferenceNote, jak jsi k nim ze zdrojů dospěl(a).`;

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: promptText,
        system_instruction:
          'Piš výhradně ve stylu uživatele popsaném v Okně 2 a přísně se vyhýbej všem znakům AI psaní. Nikdy nepřidávej vymyšlené zdroje ani citační údaje.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              explanation: { type: 'string' },
              proposedText: { type: 'string' },
              indirectInferenceNote: { type: 'string' },
              insufficientSourcesWarning: { type: 'string' },
              usedPassages: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    sourceId: { type: 'string' },
                    passageId: { type: 'string' },
                    label: { type: 'string' },
                    quote: { type: 'string' },
                    page: { type: 'integer' },
                    section: { type: 'string' },
                    complianceNote: { type: 'string' },
                  },
                  required: [
                    'sourceId',
                    'passageId',
                    'label',
                    'quote',
                    'page',
                    'section',
                    'complianceNote',
                  ],
                },
              },
            },
            required: [
              'explanation',
              'proposedText',
              'indirectInferenceNote',
              'insufficientSourcesWarning',
              'usedPassages',
            ],
          },
        },
      });

      const proposal = parseJsonSafe(interaction.output_text, {
        explanation: 'Návrh nebyl vygenerován.',
        proposedText: selectedText || '',
        indirectInferenceNote: '',
        insufficientSourcesWarning: '',
        usedPassages: [],
      });
      res.json({ proposal });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Asistent psaní selhal.';
      res.status(500).json({ error: message });
    }
  });

  // 9. Opponent Review & Audit ("Kontrola a revize")
  app.post('/api/ai/review', async (req, res) => {
    try {
      const { project, chapters, sources, scope, activeChapter, selectedText, enabledCriteria } =
        req.body as {
          project: ThesisProject;
          chapters: Chapter[];
          sources: AcademicSource[];
          scope: string;
          activeChapter?: Chapter;
          selectedText?: string;
          enabledCriteria: string[];
        };

      const ai = getAiClient();
      const context = buildMasterContext(project, chapters, sources);

      let textToAudit = '';
      if (scope === 'Vybraný text' && selectedText) {
        textToAudit = `Kapitola ${activeChapter?.numberLabel || ''} ${activeChapter?.title || ''}:\n${selectedText}`;
      } else if (scope === 'Celá závěrečná práce') {
        textToAudit = chapters
          .slice()
          .sort((a, b) => a.order - b.order)
          .map((c) => `### ${c.numberLabel} ${c.title} (ID: ${c.id})\n${c.content || '(prázdné)'}`)
          .join('\n\n');
      } else {
        textToAudit = `### ${activeChapter?.numberLabel || ''} ${activeChapter?.title || ''} (ID: ${activeChapter?.id || ''})\n${activeChapter?.content || '(prázdné)'}`;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `${context}\n\nVystupuj přísně jako ODBORNÝ OPONENT práce. Nepřepisuj práci automaticky – hledej nedostatky, nepřesnosti, nesoulad se zdroji a porušení zadání.\n\nRozsah kontroly: ${scope}\nAktivní kontrolní kritéria:\n${enabledCriteria.map((c) => `- ${c}`).join('\n')}\n\nKONTROLOVANÝ TEXT:\n${textToAudit}\n\nVrať seznam konkrétních nálezů (závažné chyby i doporučení). U každého nálezu uveď přesnou citaci problémového úryvku (excerpt) z kontrolovaného textu, detailní zdůvodnění (reason), odkaz na zdroj a číslo strany (sourceRefLabel), doslovnou pasáž ze zdroje (sourcePassageQuote) a konkrétní návrh opravy (suggestedFix).`,
        system_instruction:
          'Jsi přísný univerzitní oponent diplomových prací. Kontroluješ fakta vůči schváleným zdrojům, interpretaci (korelaci vs. kauzalitu), APA 7 citace, duplicitu informací, styl autora, znaky AI textu a splnění zadání.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                chapterId: { type: 'string' },
                chapterTitle: { type: 'string' },
                severity: { type: 'string', enum: ['major', 'recommendation'] },
                category: { type: 'string' },
                excerpt: { type: 'string' },
                reason: { type: 'string' },
                sourceId: { type: 'string' },
                sourceRefLabel: { type: 'string' },
                sourcePassageQuote: { type: 'string' },
                suggestedFix: { type: 'string' },
              },
              required: [
                'chapterId',
                'chapterTitle',
                'severity',
                'category',
                'excerpt',
                'reason',
                'sourceId',
                'sourceRefLabel',
                'sourcePassageQuote',
                'suggestedFix',
              ],
            },
          },
        },
      });

      const findings = parseJsonSafe<Array<Record<string, unknown>>>(interaction.output_text, []);
      res.json({ findings });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Oponentská kontrola selhala.';
      res.status(500).json({ error: message });
    }
  });

  // 10. Export to formatted Microsoft Word (.docx)
  app.post('/api/export/docx', async (req, res) => {
    try {
      const { project, chapters, sources } = req.body as {
        project: ThesisProject;
        chapters: Chapter[];
        sources: AcademicSource[];
      };

      const citedSourceIds = new Set<string>();
      const cleanInlineCitations = (rawText: string): string => {
        return rawText.replace(
          /\[\[cite:([^:\]]+):([^|\]]+)\|([^\]]+)\]\]/g,
          (_match, sourceId: string, _passageId: string, displayLabel: string) => {
            citedSourceIds.add(sourceId);
            // Strip internal ", s. X" page locator for final clean academic export unless needed
            const cleaned = displayLabel.replace(/,\s*s\.\s*\d+[–-]?\d*/i, '').trim();
            return `(${cleaned})`;
          }
        );
      };

      const sortedChapters = (chapters ?? []).slice().sort((a, b) => a.order - b.order);

      const children: Paragraph[] = [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 1200, after: 400 },
          children: [
            new TextRun({
              text: `${(project.workType || 'diplomová').toUpperCase()} PRÁCE`,
              bold: true,
              size: 28,
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 300 },
          children: [
            new TextRun({
              text: project.title || 'Bez názvu',
              bold: true,
              size: 36,
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 1800 },
          children: [
            new TextRun({
              text: project.topic || '',
              italics: true,
              size: 24,
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text: `Jazyk práce: ${project.language || 'Čeština'} · Citační norma: ${project.citationStandard || 'APA 7'}`,
              size: 20,
            }),
          ],
        }),
        new Paragraph({ children: [new PageBreak()] }),
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          children: [new TextRun({ text: 'Obsah', bold: true })],
        }),
      ];

      for (const ch of sortedChapters) {
        children.push(
          new Paragraph({
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: `${ch.numberLabel} ${ch.title}`,
                size: 22,
              }),
            ],
          })
        );
      }

      children.push(new Paragraph({ children: [new PageBreak()] }));

      for (const ch of sortedChapters) {
        const isSubchapter = Boolean(ch.parentId) || ch.numberLabel.includes('.');
        children.push(
          new Paragraph({
            heading: isSubchapter ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_1,
            spacing: { before: 320, after: 160 },
            children: [
              new TextRun({
                text: `${ch.numberLabel} ${ch.title}`,
                bold: true,
              }),
            ],
          })
        );

        const cleanedBody = cleanInlineCitations(ch.content || '');
        const paragraphs = cleanedBody
          .split(/\n{2,}/)
          .map((p) => p.trim())
          .filter(Boolean);

        if (paragraphs.length === 0) {
          children.push(
            new Paragraph({
              spacing: { after: 180 },
              children: [new TextRun({ text: '(Kapitola zatím neobsahuje text.)', italics: true })],
            })
          );
        } else {
          for (const para of paragraphs) {
            children.push(
              new Paragraph({
                alignment: AlignmentType.JUSTIFIED,
                spacing: { after: 200, line: 360 },
                children: [new TextRun({ text: para, size: 24 })],
              })
            );
          }
        }
      }

      // Automatic Bibliography containing ONLY actually cited sources
      const citedSources = (sources ?? [])
        .filter((s) => citedSourceIds.has(s.id))
        .sort((a, b) => (a.apa7Citation || a.title).localeCompare(b.apa7Citation || b.title, 'cs'));

      children.push(new Paragraph({ children: [new PageBreak()] }));
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          spacing: { after: 240 },
          children: [new TextRun({ text: 'Seznam použité literatury', bold: true })],
        })
      );

      if (citedSources.length === 0) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: 'V textu zatím nebyly vloženy žádné citace schválených zdrojů.',
                italics: true,
              }),
            ],
          })
        );
      } else {
        for (const src of citedSources) {
          children.push(
            new Paragraph({
              spacing: { after: 160 },
              indent: { left: 720, hanging: 720 },
              children: [
                new TextRun({
                  text: src.apa7Citation || `${src.authors} (${src.year}). ${src.title}. ${src.journal}.`,
                  size: 22,
                }),
              ],
            })
          );
        }
      }

      const doc = new Document({
        sections: [
          {
            footers: {
              default: new Footer({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({
                        children: [PageNumber.CURRENT],
                        size: 20,
                      }),
                    ],
                  }),
                ],
              }),
            },
            children,
          },
        ],
      });

      const buffer = await Packer.toBuffer(doc);
      const safeFileTitle = (project.title || 'prace').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileTitle}.docx"`);
      res.send(buffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Export do Wordu selhal.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ThesisAI server running at http://localhost:${PORT}`);
  });
}

startServer();
