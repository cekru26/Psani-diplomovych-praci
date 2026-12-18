import { ExternalLink, FileUp, Globe, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { updateProjectStyleAndPatterns } from '../firebase';
import type { AiPatternItem, StyleProfile, ThesisProject } from '../types';

interface Window2StyleProps {
  project: ThesisProject;
  onStatusMessage: (msg: string) => void;
}

const STYLE_FIELDS: Array<{ key: keyof StyleProfile; label: string }> = [
  { key: 'sentenceLength', label: 'Typická délka a struktura vět' },
  { key: 'vocabulary', label: 'Používaná slovní zásoba' },
  { key: 'argumentation', label: 'Způsob formulování argumentů' },
  { key: 'expertiseLevel', label: 'Míra odbornosti textu' },
  { key: 'paragraphTransitions', label: 'Způsob propojování odstavců' },
  { key: 'sourceIntegration', label: 'Způsob práce s odbornými zdroji' },
  { key: 'introClosingPhrases', label: 'Typické úvodní a závěrečné formulace' },
  { key: 'personalReflection', label: 'Způsob vyjadřování vlastních úvah' },
];

export function Window2Style({ project, onStatusMessage }: Window2StyleProps) {
  const [styleProfile, setStyleProfile] = useState<StyleProfile>(project.styleProfile);
  const [aiPatterns, setAiPatterns] = useState<AiPatternItem[]>(project.aiPatternsRegistry);
  const [sampleText, setSampleText] = useState('');
  const [uploadedSamples, setUploadedSamples] = useState<
    Array<{ name: string; text?: string; pdfBase64?: string }>
  >([]);
  const [newErrorToAvoid, setNewErrorToAvoid] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [researchingAi, setResearchingAi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setStyleProfile(project.styleProfile);
    setAiPatterns(project.aiPatternsRegistry);
  }, [project]);

  const handleSampleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const loaded: Array<{ name: string; text?: string; pdfBase64?: string }> = [];
    for (const file of Array.from(files).slice(0, 4)) {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (isPdf) {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
          reader.onerror = () => reject(new Error('Chyba při čtení PDF.'));
          reader.readAsDataURL(file);
        });
        loaded.push({ name: file.name, pdfBase64: base64 });
      } else {
        const txt = await file.text();
        loaded.push({ name: file.name, text: txt });
      }
    }
    setUploadedSamples((prev) => [...prev, ...loaded].slice(0, 4));
  };

  const handleAnalyzeStyle = async () => {
    const samplesToSend = [...uploadedSamples];
    if (sampleText.trim()) {
      samplesToSend.push({ name: 'Vložený ukázkový text', text: sampleText.trim() });
    }
    if (samplesToSend.length === 0) {
      setError('Nahrajte alespoň jednu předchozí práci nebo vložte ukázku svého textu.');
      return;
    }

    setError('');
    setAnalyzing(true);
    try {
      const resp = await fetch('/api/ai/analyze-style', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          samples: samplesToSend,
          filenames: samplesToSend.map((s) => s.name),
        }),
      });
      const data = (await resp.json()) as { styleProfile?: StyleProfile; error?: string };
      if (!resp.ok || data.error || !data.styleProfile) {
        throw new Error(data.error || 'Analýza stylu selhala.');
      }
      const merged: StyleProfile = {
        ...data.styleProfile,
        customNotes: styleProfile.customNotes,
      };
      setStyleProfile(merged);
      await updateProjectStyleAndPatterns(project.id, {
        styleProfile: merged,
        aiPatternsRegistry: aiPatterns,
      });
      onStatusMessage('Profil vašeho stylu psaní byl analyzován a uložen');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chyba při analýze stylu.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleResearchAiPatterns = async () => {
    setError('');
    setResearchingAi(true);
    try {
      const resp = await fetch('/api/ai/research-ai-patterns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: project.language }),
      });
      const data = (await resp.json()) as {
        patterns?: AiPatternItem[];
        error?: string;
      };
      if (!resp.ok || data.error) {
        throw new Error(data.error || 'Vyhledání AI znaků selhalo.');
      }
      const patterns = (data.patterns ?? []).slice(0, 30);
      setAiPatterns(patterns);
      await updateProjectStyleAndPatterns(project.id, {
        styleProfile,
        aiPatternsRegistry: patterns,
      });
      onStatusMessage('Znaky AI textů byly vyhledány na internetu a uloženy');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chyba při výzkumu AI znaků.');
    } finally {
      setResearchingAi(false);
    }
  };

  const handleSave = async () => {
    setError('');
    setSaving(true);
    try {
      await updateProjectStyleAndPatterns(project.id, {
        styleProfile,
        aiPatternsRegistry: aiPatterns,
      });
      onStatusMessage('Stylový profil a anti-AI pravidla uložena');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Uložení se nezdařilo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">2. Analýza vlastního stylu psaní</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Trvalý editovatelný profil vašeho vyjadřování + systematická eliminace typických AI formulací.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#4F46E5] rounded-lg hover:bg-[#4338CA] disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Ukládám...' : 'Uložit profil stylu'}
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upload & Analyze */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Vzorové předchozí práce (pouze pro styl)
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Předchozí práce slouží výhradně jako vzor vašeho stylu vyjadřování – nikoliv jako odborný
              zdroj nové práce. AI zároveň oddělí gramatické nebo stylistické chyby, aby je nepřebírala.
            </p>

            <label className="flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:border-[#4F46E5] hover:bg-slate-50 cursor-pointer">
              <FileUp className="w-4 h-4 text-[#4F46E5]" />
              Nahrát vlastní předchozí práce (PDF / TXT)
              <input
                type="file"
                multiple
                accept=".pdf,.txt,.md"
                className="hidden"
                onChange={(e) => handleSampleFiles(e.target.files)}
              />
            </label>

            {(uploadedSamples.length > 0 || styleProfile.sampleFilenames.length > 0) && (
              <div className="text-xs text-slate-600 space-y-1">
                <div className="font-medium text-slate-700">Použité vzorové soubory:</div>
                {Array.from(
                  new Set([
                    ...styleProfile.sampleFilenames,
                    ...uploadedSamples.map((s) => s.name),
                  ])
                ).map((name) => (
                  <div key={name} className="truncate text-slate-500">
                    · {name}
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nebo vložte ukázku vlastního textu
              </label>
              <textarea
                rows={5}
                value={sampleText}
                onChange={(e) => setSampleText(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg leading-relaxed"
                placeholder="Vložte 2–4 odstavce ze své dřívější seminární nebo bakalářské práce..."
              />
            </div>

            <button
              type="button"
              onClick={handleAnalyzeStyle}
              disabled={analyzing}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              {analyzing ? 'Analyzuji váš styl psaní...' : 'Analyzovat můj styl psaní'}
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Chyby ze vzorů, které AI nemá přebírat
            </h2>
            <p className="text-xs text-slate-500">
              Rozlišení mezi osobním stylem a konkrétními gramatickými či stylistickými nedostatky.
            </p>
            <div className="space-y-2">
              {styleProfile.errorsToAvoid.map((item, idx) => (
                <div key={idx} className="flex items-start gap-2 text-xs bg-slate-50 p-2 rounded-lg border border-slate-200">
                  <span className="flex-1 text-slate-700 leading-relaxed">{item}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setStyleProfile({
                        ...styleProfile,
                        errorsToAvoid: styleProfile.errorsToAvoid.filter((_, i) => i !== idx),
                      })
                    }
                    className="text-slate-400 hover:text-red-600"
                    aria-label="Odstranit položku"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newErrorToAvoid}
                onChange={(e) => setNewErrorToAvoid(e.target.value)}
                placeholder="Přidat chybu, které se vyhnout..."
                className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newErrorToAvoid.trim()) return;
                  setStyleProfile({
                    ...styleProfile,
                    errorsToAvoid: [...styleProfile.errorsToAvoid, newErrorToAvoid.trim()],
                  });
                  setNewErrorToAvoid('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                <Plus className="w-3.5 h-3.5" />
                Přidat
              </button>
            </div>
          </div>
        </div>

        {/* Editable 8-dimension Style Profile */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Editovatelný profil osobního stylu psaní
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {STYLE_FIELDS.map(({ key, label }) => (
              <div key={key}>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{label}</label>
                <textarea
                  rows={3}
                  value={String(styleProfile[key] || '')}
                  onChange={(e) =>
                    setStyleProfile({ ...styleProfile, [key]: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg leading-relaxed"
                />
              </div>
            ))}
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Další osobní pokyny ke stylu
            </label>
            <textarea
              rows={2}
              value={styleProfile.customNotes}
              onChange={(e) =>
                setStyleProfile({ ...styleProfile, customNotes: e.target.value })
              }
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              placeholder="Vlastní doplňující preference..."
            />
          </div>
        </div>
      </div>

      {/* Web-grounded AI writing signs research */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Charakteristické znaky textů generovaných AI (aktivně potlačovat)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Systematická evidence šablonovitých formulací, jazykových vzorců a konstrukcí z odborných
              článků a Wikipedie, kterým se AI při psaní aktivně vyhýbá.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResearchAiPatterns}
            disabled={researchingAi}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#4F46E5] rounded-lg hover:bg-[#4338CA] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Globe className="w-4 h-4" />
            {researchingAi
              ? 'Vyhledávám na internetu...'
              : 'Vyhledat na internetu (Wikipedie a články)'}
          </button>
        </div>

        {aiPatterns.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            Zatím nejsou uloženy žádné znaky AI textů. Klikněte na tlačítko výše pro reálné
            internetové vyhledání a uložení pravidel.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {aiPatterns.map((item, idx) => (
              <div
                key={item.id || idx}
                className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/50 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-900">{item.pattern}</div>
                  <button
                    type="button"
                    onClick={() => setAiPatterns(aiPatterns.filter((_, i) => i !== idx))}
                    className="text-slate-400 hover:text-red-600 shrink-0"
                    aria-label="Odstranit vzorec"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-xs text-red-700">
                  Vyhnout se: <span className="italic">„{item.exampleBad}“</span>
                </div>
                <div className="text-xs text-slate-700">Náhrada: {item.howToAvoid}</div>
                {item.sourceUrl && (
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-[#4F46E5] hover:underline"
                  >
                    {item.sourceTitle || item.sourceUrl}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
