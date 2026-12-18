import { createChapterDoc, createNoteDoc, createProjectDoc, createReviewDoc, createSourceDoc } from '../firebase';
import { DEFAULT_BINDING_RULES, EMPTY_STYLE_PROFILE } from './textMetrics';

export async function createBlankProject(
  uid: string,
  title: string,
  workType: 'bakalářská' | 'diplomová' | 'seminární',
  topic: string
): Promise<string> {
  const projectId = await createProjectDoc(uid, {
    title,
    topic,
    workType,
    officialAssignment: '',
    mainGoal: '',
    subGoals: [],
    researchQuestions: [],
    targetExtentValue: workType === 'seminární' ? 12 : workType === 'bakalářská' ? 40 : 65,
    targetExtentUnit: 'normostrany',
    citationStandard: 'APA 7',
    language: 'Čeština',
    supervisorRequirements: '',
    facultyGuidelinesName: '',
    facultyGuidelinesSummary: '',
    styleProfile: EMPTY_STYLE_PROFILE,
    aiPatternsRegistry: [],
    bindingRules: DEFAULT_BINDING_RULES,
  });

  await createChapterDoc(uid, projectId, {
    order: 1,
    parentId: '',
    numberLabel: '1',
    title: 'Úvod',
    purpose: 'Uvést téma práce, vymezit cíl, výzkumné otázky a strukturu práce.',
    includeTopics: 'Kontext problému, motivace, cíle práce',
    excludeTopics: 'Podrobné empirické výsledky',
    targetExtent: workType === 'seminární' ? 2 : 4,
    continuityNotes: 'Navazuje přímo na oficiální zadání z Okna 1.',
    supervisorNotes: '',
    content: '',
    locked: false,
    status: 'planned',
    progressPercent: 0,
    synthesisSummary: '',
  });

  await createChapterDoc(uid, projectId, {
    order: 2,
    parentId: '',
    numberLabel: '2',
    title: 'Teoretická východiska',
    purpose: 'Vymezit klíčové pojmy a shrnout dosavadní odborné poznání.',
    includeTopics: 'Základní definice, relevantní teorie, přehled literatury',
    excludeTopics: 'Vlastní empirické šetření',
    targetExtent: workType === 'seminární' ? 6 : 22,
    continuityNotes: 'Připravuje pojmový aparát pro metodologii.',
    supervisorNotes: '',
    content: '',
    locked: false,
    status: 'planned',
    progressPercent: 0,
    synthesisSummary: '',
  });

  await createChapterDoc(uid, projectId, {
    order: 3,
    parentId: '',
    numberLabel: '3',
    title: 'Závěr',
    purpose: 'Shrnout odpovědi na výzkumné otázky a formulovat doporučení.',
    includeTopics: 'Odpovědi na VO, limity práce, přínosy',
    excludeTopics: 'Nové dosud neuvedené studie',
    targetExtent: workType === 'seminární' ? 2 : 4,
    continuityNotes: 'Zrcadlí cíle a otázky z Úvodu.',
    supervisorNotes: '',
    content: '',
    locked: false,
    status: 'planned',
    progressPercent: 0,
    synthesisSummary: '',
  });

  return projectId;
}

export async function seedSampleThesisProject(uid: string): Promise<string> {
  const projectId = await createProjectDoc(uid, {
    title: 'Duševní poruchy a kriminální chování',
    topic: 'Vztah vybraných duševních poruch, komorbidity a rizika násilného kriminálního jednání',
    workType: 'diplomová',
    officialAssignment:
      'Práce analyzuje vztah mezi závažnými duševními poruchami, poruchami užívání návykových látek a rizikem kriminálního chování na základě aktuálních metaanalýz a klasifikace MKN-11 (ICD-11).',
    mainGoal:
      'Kriticky posoudit míru souvislosti mezi specifickými diagnostickými kategoriemi duševních poruch a rizikem násilné kriminality při zohlednění konfundujících faktorů.',
    subGoals: [
      'Vymezit diagnostickou klasifikaci duševních poruch dle ICD-11 a DSM-5.',
      'Porovnat riziko kriminality u psychotických poruch, poruch osobnosti a komorbidního abúzu látek.',
      'Identifikovat protektivní faktory a doporučení pro forenzní praxi.',
    ],
    researchQuestions: [
      'VO1: Jakou roli hraje komorbidní užívání návykových látek při vysvětlení vztahu mezi psychózou a násilným chováním?',
      'VO2: Které kategorie duševních poruch vykazují nejvyšší relativní riziko recidivy dle dostupných systematických přehledů?',
    ],
    targetExtentValue: 65,
    targetExtentUnit: 'normostrany',
    citationStandard: 'APA 7',
    language: 'Čeština',
    supervisorRequirements:
      'Důsledně rozlišovat korelaci od kauzality, opírat se o metaanalýzy z posledních 5 let a MKN-11.',
    facultyGuidelinesName: 'Metodika_diplomovych_praci_FF.pdf',
    facultyGuidelinesSummary:
      'Minimální rozsah 60 normostran (108 000 znaků), řádkování 1,5, písmo Times New Roman 12 pt, citační norma APA 7, povinný abstrakt v ČJ a AJ.',
    styleProfile: {
      ...EMPTY_STYLE_PROFILE,
      sampleFilenames: ['Seminarni_prace_forenzni_psychologie_2025.pdf'],
      errorsToAvoid: [
        'Neopakovat nadužívání spojky „avšak“ na začátku každého druhého odstavce.',
        'Vyhnout se kolokviálním obratům typu „jak je vidět na první pohled“.',
      ],
      customNotes:
        'Preferuji věcný, analytický styl bez zbytečné emotivity. U každé studie stručně uvést velikost vzorku nebo design.',
    },
    aiPatternsRegistry: [
      {
        id: 'ai-1',
        pattern: 'Prázdné úvodní klišé a nadčasové fráze',
        exampleBad: 'V dnešním rychle se měnícím světě představuje tato problematika klíčovou výzvu.',
        howToAvoid: 'Začít přímo konkrétním vymezením problému nebo empirickým faktem.',
        sourceTitle: 'Wikipedia: Signs of AI writing',
        sourceUrl: 'https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing',
      },
      {
        id: 'ai-2',
        pattern: 'Mechanické trojčleny a symetrické seznamy',
        exampleBad: 'Tento jev je komplexní, mnohovrstevnatý a zásadní pro praxi, teorii i legislativu.',
        howToAvoid: 'Střídat rytmus vět a uvádět jen konkrétně doložené aspekty.',
        sourceTitle: 'Wikipedia: AI slop',
        sourceUrl: 'https://en.wikipedia.org/wiki/AI_slop',
      },
      {
        id: 'ai-3',
        pattern: 'Šablonovité přechodové výrazy',
        exampleBad: 'Navíc je důležité zdůraznit... Závěrem lze konstatovat...',
        howToAvoid: 'Propojovat odstavce věcnou návazností pojmů a argumentů.',
        sourceTitle: 'Wikipedia: Signs of AI writing',
        sourceUrl: 'https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing',
      },
    ],
    bindingRules: DEFAULT_BINDING_RULES,
  });

  // Sources
  const srcWhoId = await createSourceDoc(uid, projectId, {
    title: 'ICD-11: International Classification of Diseases (11th Revision)',
    authors: 'World Health Organization',
    year: 2022,
    journal: 'World Health Organization',
    doi: '',
    url: 'https://icd.who.int/',
    apa7Citation: 'World Health Organization. (2022). International Classification of Diseases (11th Revision). https://icd.who.int/',
    studyType: 'Klasifikační manuál',
    fullTextAvailable: true,
    isSeminal: true,
    approvalStatus: 'approved',
    summary:
      'Oficiální jedenáctá revize Mezinárodní klasifikace nemocí vymezující diagnostická kritéria duševních poruch a poruch chování.',
    relevanceReason: 'Základní pojmový rámec pro definici duševních poruch v kapitole 2.1.',
    recommendedChapters: ['2.1 Duševní poruchy'],
    analysis: {
      goal: 'Stanovit jednotná mezinárodní diagnostická kritéria pro duševní poruchy a poruchy chování.',
      theoreticalBackground: 'Deskriptivní a syndromologický přístup k duševnímu zdraví a funkčnímu postižení.',
      sample: 'Mezinárodní klinický konsenzus pracovních skupin WHO.',
      methodology: 'Expertní revize a terénní klinické ověřování v členských státech.',
      mainFindings: 'Definuje duševní poruchy jako klinicky významné syndromy spojené s tísní nebo narušením fungování.',
      limits: 'Kategorizace nezohledňuje automaticky kauzální etiologii ani individuální sociální kontext.',
    },
    passages: [
      {
        id: 'p-who-17',
        page: 17,
        section: 'Kapitola 6 · 6C00–6C4Z',
        paragraph: 'odstavec 2',
        quote:
          'Mental disorders are clinically significant syndromes characterized by disturbances in cognition, emotional regulation or behaviour, that are associated with significant distress or impairment in personal, social, or occupational functioning.',
        note: 'Základní definice duševní poruchy v MKN-11.',
      },
    ],
    pdfFilename: 'WHO_ICD11_Mental_Disorders.pdf',
    duplicateWarning: '',
  });

  const srcFazelId = await createSourceDoc(uid, projectId, {
    title: 'Violence and schizophrenia: A systematic review and meta-analysis',
    authors: 'Fazel, S., Wolf, A., Palm, C., & Lichtenstein, P.',
    year: 2022,
    journal: 'JAMA Psychiatry',
    doi: '10.1001/jamapsychiatry.2021.3723',
    url: 'https://doi.org/10.1001/jamapsychiatry.2021.3723',
    apa7Citation:
      'Fazel, S., Wolf, A., Palm, C., & Lichtenstein, P. (2022). Violence and schizophrenia: A systematic review and meta-analysis. JAMA Psychiatry, 79(2), 120–129. https://doi.org/10.1001/jamapsychiatry.2021.3723',
    studyType: 'Metaanalýza',
    fullTextAvailable: true,
    isSeminal: false,
    approvalStatus: 'approved',
    summary:
      'Systematický přehled a metaanalýza hodnotící relativní riziko násilného chování u osob se schizofrenií a význam komorbidního abúzu látek.',
    relevanceReason: 'Klíčová metaanalýza pro kapitolu 2.3 a diskusi role komorbidity.',
    recommendedChapters: ['2.3 Vztah mezi duševními poruchami a kriminalitou'],
    analysis: {
      goal: 'Kvantifikovat míru rizika násilného jednání u jedinců se schizofrenií oproti běžné populaci.',
      theoreticalBackground: 'Epidemiologie forenzního duševního zdraví a vliv užívání návykových látek.',
      sample: '24 epidemiologických studií zahrnujících přes 51 000 jedinců.',
      methodology: 'Metaanalýza observačních kohortových a případových studií se stratified analýzou.',
      mainFindings:
        'Riziko násilí je zvýšené především při současné komorbiditě poruchy užívání návykových látek.',
      limits: 'Heterogenita v definici násilných činů napříč různými národními registry.',
    },
    passages: [
      {
        id: 'p-fazel-8',
        page: 8,
        section: 'Results · Subgroup analysis',
        paragraph: 'odstavec 1',
        quote:
          'Excess risk of violent outcomes in schizophrenia spectrum disorders was substantially attenuated when adjusting for comorbid substance use disorders.',
        note: 'Dokládá klíčovou úlohu komorbidity návykových látek, nikoliv prostou přímou kauzalitu diagnózy.',
      },
      {
        id: 'p-fazel-12',
        page: 12,
        section: 'Discussion',
        paragraph: 'odstavec 3',
        quote:
          'Absolute rates of violent offending remain low among individuals without substance misuse, underscoring the need to avoid stigmatizing generalizations.',
        note: 'Upozornění na nízký absolutní podíl a riziko generalizace.',
      },
    ],
    pdfFilename: 'Fazel_2022_Metaanalysis.pdf',
    duplicateWarning: '',
  });

  // Chapters
  await createChapterDoc(uid, projectId, {
    order: 1,
    parentId: '',
    numberLabel: '1',
    title: 'Úvod',
    purpose: 'Vymezit problematiku duševních poruch v kontextu kriminality a představit výzkumné otázky.',
    includeTopics: 'Společenský kontext, cíle práce, výzkumné otázky',
    excludeTopics: 'Detailní epidemiologická data',
    targetExtent: 4,
    continuityNotes: 'Uvozuje teoretickou část.',
    supervisorNotes: 'Zkontrolovat návaznost na hlavní cíl práce.',
    content:
      'Otázka vztahu mezi duševním onemocněním a kriminálním jednáním patří v soudobé forenzní psychologii k tématům zatíženým řadou mediálních zjednodušení. Cílem této diplomové práce je proto oddělit doloženou empirickou evidenci od zjednodušujících představ o přímé souvislosti mezi psychiatrickou diagnózou a násilným chováním.',
    locked: true,
    status: 'approved',
    progressPercent: 100,
    synthesisSummary: '',
  });

  const ch2Id = await createChapterDoc(uid, projectId, {
    order: 2,
    parentId: '',
    numberLabel: '2',
    title: 'Teoretická východiska',
    purpose: 'Představit klasifikaci duševních poruch a současné teoretické modely kriminality.',
    includeTopics: 'Klasifikace ICD-11, kriminologické teorie',
    excludeTopics: 'Vlastní statistické výpočty',
    targetExtent: 20,
    continuityNotes: 'Nadřazená kapitola pro 2.1, 2.2 a 2.3.',
    supervisorNotes: '',
    content: '',
    locked: false,
    status: 'draft',
    progressPercent: 45,
    synthesisSummary: '',
  });

  const ch21Id = await createChapterDoc(uid, projectId, {
    order: 3,
    parentId: ch2Id,
    numberLabel: '2.1',
    title: 'Duševní poruchy',
    purpose: 'Vymezit pojem a představit klasifikaci duševních poruch.',
    includeTopics: 'Definice dle ICD-11, hlavní diagnostické okruhy',
    excludeTopics: 'Terapeutické intervence ve výkonu trestu',
    targetExtent: 5,
    continuityNotes: 'Navazuje na úvodní definici pojmů a předchází podkapitole 2.2.',
    supervisorNotes: 'Doplnit přímou citaci MKN-11 s číslem strany pro kontrolu.',
    content: `Duševní poruchy představují heterogenní skupinu stavů, které se vyznačují významnými změnami v prožívání, myšlení, emocích a chování jedince. Podle Mezinárodní klasifikace nemocí (ICD-11) se jedná o klinicky významné syndromy, jež jsou spojeny s obtížemi v osobním, sociálním nebo pracovním fungování [[cite:${srcWhoId}:p-who-17|World Health Organization, 2022, s. 17]].

V odborné literatuře je zdůrazňováno, že samotnou přítomnost psychiatrické diagnózy nelze redukovat na jednotnou příčinu kriminálního jednání. Výsledky novějších metaanalýz ukazují, že zvýšené relativní riziko násilného chování u psychotických poruch je z velké části zprostředkováno souběžným užíváním návykových látek [[cite:${srcFazelId}:p-fazel-8|Fazel et al., 2022, s. 8]].`,
    locked: false,
    status: 'draft',
    progressPercent: 62,
    synthesisSummary:
      'Schválené zdroje (WHO, 2022; Fazel et al., 2022) se shodují na nutnosti přísně odlišovat samotný klinický syndrom od behaviorálních důsledků a komorbidit. Zatímco ICD-11 poskytuje deskriptivní vymezení poruchy na základě funkčního narušení, metaanalýza Fazel et al. (2022) upozorňuje, že bez kontroly abúzu návykových látek dochází ke zkreslenému přeceňování přímého vlivu psychózy.',
  });

  await createChapterDoc(uid, projectId, {
    order: 4,
    parentId: ch2Id,
    numberLabel: '2.2',
    title: 'Kriminální chování',
    purpose: 'Vymezit kriminální a delikventní jednání z pohledu psychologie a kriminologie.',
    includeTopics: 'Typologie trestných činů, rizikové a protektivní faktory',
    excludeTopics: 'Trestněprávní procesní postupy',
    targetExtent: 5,
    continuityNotes: 'Propojuje se s podkapitolou 2.3.',
    supervisorNotes: '',
    content: '',
    locked: false,
    status: 'planned',
    progressPercent: 0,
    synthesisSummary: '',
  });

  await createChapterDoc(uid, projectId, {
    order: 5,
    parentId: ch2Id,
    numberLabel: '2.3',
    title: 'Vztah mezi duševními poruchami a kriminalitou',
    purpose: 'Syntetizovat empirická zjištění o souvislosti vybraných poruch a násilného chování.',
    includeTopics: 'Metaanalýzy, role komorbidity, mediace vs. kauzalita',
    excludeTopics: 'Kazuistiky z médií',
    targetExtent: 8,
    continuityNotes: 'Klíčová teoretická syntéza před metodologií.',
    supervisorNotes: '',
    content: '',
    locked: false,
    status: 'planned',
    progressPercent: 0,
    synthesisSummary: '',
  });

  await createChapterDoc(uid, projectId, {
    order: 6,
    parentId: '',
    numberLabel: '3',
    title: 'Metodologie',
    purpose: 'Popsat metodiku systematické analýzy studií a kritéria výběru pramenů.',
    includeTopics: 'Výzkumný design, výběr databází, kritéria zařazení',
    excludeTopics: 'Výsledky samotných studií',
    targetExtent: 10,
    continuityNotes: 'Vychází z výzkumných otázek z kapitoly 1.',
    supervisorNotes: '',
    content: '',
    locked: false,
    status: 'planned',
    progressPercent: 0,
    synthesisSummary: '',
  });

  await createNoteDoc(uid, projectId, {
    kind: 'supervisor',
    chapterId: ch21Id,
    title: 'Zpřesnit rozdíl mezi relativním a absolutním rizikem',
    body: 'Vedoucí práce doporučuje v části 2.1 a 2.3 jasně uvést nejen relativní nárůst rizika, ale i nízký absolutní podíl pachatelů dle Fazel et al. (2022, s. 12).',
    resolved: false,
  });

  await createNoteDoc(uid, projectId, {
    kind: 'personal',
    chapterId: ch21Id,
    title: 'Vlastní úvaha ke stigmatizaci',
    body: 'V diskusi navázat na to, jak mediální zkratky zaměňují korelaci a kauzalitu a jak to ovlivňuje ochotu pacientů vyhledat včasnou péči.',
    resolved: false,
  });

  await createReviewDoc(uid, projectId, {
    chapterId: ch21Id,
    chapterTitle: '2.1 Duševní poruchy',
    scope: 'Celá kapitola',
    severity: 'recommendation',
    category: 'Správnost interpretace zdrojů',
    excerpt:
      'Výsledky novějších metaanalýz ukazují, že zvýšené relativní riziko násilného chování u psychotických poruch je z velké části zprostředkováno souběžným užíváním návykových látek',
    reason:
      'Tvrzení odpovídá studii Fazel et al. (2022), je však vhodné výslovně doplnit i nízké absolutní riziko u jedinců bez komorbidity, aby nedošlo ke zkreslení celkového vyznění.',
    sourceId: srcFazelId,
    sourceRefLabel: 'Fazel_2022_Metaanalysis.pdf · strana 12',
    sourcePassageQuote:
      'Absolute rates of violent offending remain low among individuals without substance misuse, underscoring the need to avoid stigmatizing generalizations.',
    suggestedFix:
      'Výsledky novějších metaanalýz ukazují, že zvýšené relativní riziko násilného chování u psychotických poruch je z velké části zprostředkováno souběžným užíváním návykových látek, přičemž absolutní míra násilného jednání u osob bez tohoto abúzu zůstává nízká.',
    status: 'open',
  });

  return projectId;
}
