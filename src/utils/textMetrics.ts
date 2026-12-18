import type { StyleProfile } from '../types';

export const DEFAULT_BINDING_RULES: string[] = [
  'Nikdy nevymýšlet odborné zdroje, autory, DOI ani výsledky výzkumů.',
  'Při psaní odborného textu vycházet pouze ze schválených zdrojů.',
  'Neprezentovat informace z abstraktu jako poznatky ověřené v plném textu.',
  'Ke každému odbornému tvrzení uchovávat odkaz na konkrétní zdrojovou pasáž.',
  'Pokud zdroje neposkytují dostatek informací, výslovně na to upozornit.',
  'Rozlišovat mezi výsledky výzkumu, interpretací autorů a vlastní syntézou.',
  'Respektovat schválenou osnovu a požadovaný rozsah.',
  'Zachovávat individuální styl psaní uživatele a vyhýbat se typickým znakům AI textů.',
  'Bez souhlasu neměnit již schválený a uzamčený text.',
];

export const ALL_REVIEW_CRITERIA: string[] = [
  'Ověření jednotlivých tvrzení přímo v originálních PDF a zdrojových pasážích',
  'Správnost interpretace zdrojů (zkreslení, zobecňování, záměna korelace a kauzality)',
  'Relevance odborných zdrojů vzhledem k tématu kapitoly',
  'Citace a seznam literatury (správnost dle APA 7 a vzájemný soulad)',
  'Obsahová správnost (odborné nepřesnosti, nepodložená tvrzení, rozpory)',
  'Struktura a návaznost kapitol, odstavců a argumentů',
  'Opakování informací a obsahové duplicity napříč celou prací',
  'Styl psaní (soulad s individuálním autorským profilem a eliminace AI frází)',
  'Jazyková kontrola (gramatika, pravopis a akademická stylistika)',
  'Splnění zadání (soulad s cíli z okna 1, osnovou z okna 3 a požadavky vedoucího)',
];

export const EMPTY_STYLE_PROFILE: StyleProfile = {
  sentenceLength:
    'Středně dlouhá, věcná souvětí (14–24 slov) s vyváženým střídáním kratších definičních vět.',
  vocabulary:
    'Přesná odborná terminologie bez zbytečných cizích slov tam, kde existuje ustálený český ekvivalent.',
  argumentation:
    'Postup od vymezení pojmu k empirickému dokladu, s explicitním oddělením limitů studie.',
  expertiseLevel:
    'Univerzitní odborný styl na úrovni magisterské práce, bez publicistických klišé.',
  paragraphTransitions:
    'Logické obsahové navázání na předchozí myšlenku namísto mechanických spojek typu „Navíc“ nebo „Závěrem“.',
  sourceIntegration:
    'Parafrázování s průběžným uváděním autorů v textu, přímé citace pouze u definic.',
  introClosingPhrases:
    'Stručné vymezení cíle kapitoly v úvodu a věcné shrnutí hlavního zjištění bez patosu.',
  personalReflection:
    'Zdrženlivý autorský komentář v 1. osobě množného čísla nebo neosobní formě („Lze tedy usuzovat…“).',
  errorsToAvoid: [],
  customNotes: '',
  sampleFilenames: [],
};

export function stripCitationMarkers(text: string): string {
  return text.replace(
    /\[\[cite:([^:\]]+):([^|\]]+)\|([^\]]+)\]\]/g,
    (_m, _s, _p, label: string) => `(${label})`
  );
}

export function countWordsAndNormostrany(rawText: string): {
  words: number;
  charsWithSpaces: number;
  normostrany: number;
} {
  const clean = stripCitationMarkers(rawText).trim();
  if (!clean) {
    return { words: 0, charsWithSpaces: 0, normostrany: 0 };
  }
  const words = clean.split(/\s+/).filter(Boolean).length;
  const charsWithSpaces = clean.length;
  const normostrany = Number((charsWithSpaces / 1800).toFixed(1));
  return { words, charsWithSpaces, normostrany };
}

export interface TextSegment {
  type: 'text' | 'citation';
  content: string;
  sourceId?: string;
  passageId?: string;
  label?: string;
}

export function parseTextWithCitations(rawText: string): TextSegment[] {
  const regex = /\[\[cite:([^:\]]+):([^|\]]+)\|([^\]]+)\]\]/g;
  const segments: TextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(rawText)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        content: rawText.slice(lastIndex, match.index),
      });
    }
    segments.push({
      type: 'citation',
      content: match[0],
      sourceId: match[1],
      passageId: match[2],
      label: match[3],
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < rawText.length) {
    segments.push({
      type: 'text',
      content: rawText.slice(lastIndex),
    });
  }

  return segments;
}

export function extractCitedSourceIds(texts: string[]): Set<string> {
  const ids = new Set<string>();
  const regex = /\[\[cite:([^:\]]+):([^|\]]+)\|([^\]]+)\]\]/g;
  for (const text of texts) {
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      ids.add(match[1]);
    }
  }
  return ids;
}
