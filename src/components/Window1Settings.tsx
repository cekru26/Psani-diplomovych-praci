import { FileUp, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { updateProjectAssignment } from '../firebase';
import type { ExtentUnit, ThesisProject, WorkType } from '../types';

interface Window1SettingsProps {
  project: ThesisProject;
  onStatusMessage: (msg: string) => void;
}

export function Window1Settings({ project, onStatusMessage }: Window1SettingsProps) {
  const [title, setTitle] = useState(project.title);
  const [topic, setTopic] = useState(project.topic);
  const [workType, setWorkType] = useState<WorkType>(project.workType);
  const [officialAssignment, setOfficialAssignment] = useState(project.officialAssignment);
  const [mainGoal, setMainGoal] = useState(project.mainGoal);
  const [subGoals, setSubGoals] = useState<string[]>(project.subGoals);
  const [researchQuestions, setResearchQuestions] = useState<string[]>(project.researchQuestions);
  const [targetExtentValue, setTargetExtentValue] = useState(project.targetExtentValue);
  const [targetExtentUnit, setTargetExtentUnit] = useState<ExtentUnit>(project.targetExtentUnit);
  const [citationStandard, setCitationStandard] = useState(project.citationStandard);
  const [language, setLanguage] = useState(project.language);
  const [supervisorRequirements, setSupervisorRequirements] = useState(
    project.supervisorRequirements
  );
  const [facultyGuidelinesName, setFacultyGuidelinesName] = useState(
    project.facultyGuidelinesName
  );
  const [facultyGuidelinesSummary, setFacultyGuidelinesSummary] = useState(
    project.facultyGuidelinesSummary
  );

  const [newSubGoal, setNewSubGoal] = useState('');
  const [newRq, setNewRq] = useState('');
  const [saving, setSaving] = useState(false);
  const [parsingGuidelines, setParsingGuidelines] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setTitle(project.title);
    setTopic(project.topic);
    setWorkType(project.workType);
    setOfficialAssignment(project.officialAssignment);
    setMainGoal(project.mainGoal);
    setSubGoals(project.subGoals);
    setResearchQuestions(project.researchQuestions);
    setTargetExtentValue(project.targetExtentValue);
    setTargetExtentUnit(project.targetExtentUnit);
    setCitationStandard(project.citationStandard);
    setLanguage(project.language);
    setSupervisorRequirements(project.supervisorRequirements);
    setFacultyGuidelinesName(project.facultyGuidelinesName);
    setFacultyGuidelinesSummary(project.facultyGuidelinesSummary);
  }, [project]);

  const handleSave = async () => {
    if (!title.trim()) {
      setError('Název práce je povinný.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await updateProjectAssignment(project.id, {
        title: title.trim(),
        topic: topic.trim(),
        workType,
        officialAssignment,
        mainGoal,
        subGoals,
        researchQuestions,
        targetExtentValue: Number(targetExtentValue) || 1,
        targetExtentUnit,
        citationStandard,
        language,
        supervisorRequirements,
        facultyGuidelinesName,
        facultyGuidelinesSummary,
      });
      onStatusMessage('Základní nastavení uloženo');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Uložení se nezdařilo.');
    } finally {
      setSaving(false);
    }
  };

  const handleGuidelinesUpload = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setParsingGuidelines(true);
    setFacultyGuidelinesName(file.name);
    try {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      let payload: Record<string, string> = { filename: file.name };

      if (isPdf) {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const res = String(reader.result || '');
            resolve(res.split(',')[1] || '');
          };
          reader.onerror = () => reject(new Error('Chyba při čtení PDF souboru.'));
          reader.readAsDataURL(file);
        });
        payload = { filename: file.name, pdfBase64: base64 };
      } else {
        const text = await file.text();
        payload = { filename: file.name, textContent: text };
      }

      const resp = await fetch('/api/ai/parse-guidelines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await resp.json()) as { summary?: string; error?: string };
      if (!resp.ok || data.error) {
        throw new Error(data.error || 'Extrakce pokynů selhala.');
      }
      setFacultyGuidelinesSummary(data.summary || '');
      onStatusMessage('Metodické pokyny fakulty analyzovány');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chyba při nahrání pokynů.');
    } finally {
      setParsingGuidelines(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">1. Základní nastavení práce</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Centrální zadání, kterým se AI řídí ve všech ostatních oknech aplikace.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#4F46E5] rounded-lg hover:bg-[#4338CA] disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Ukládám...' : 'Uložit centrální zadání'}
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-5 bg-white border border-slate-200 rounded-xl p-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Název práce
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
                placeholder="Např. Duševní poruchy a kriminální chování"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Typ práce
              </label>
              <select
                value={workType}
                onChange={(e) => setWorkType(e.target.value as WorkType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30"
              >
                <option value="bakalářská">Bakalářská práce</option>
                <option value="diplomová">Diplomová práce</option>
                <option value="seminární">Seminární práce</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Téma a zaměření práce
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30"
              placeholder="Stručné vymezení zkoumané problematiky"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Oficiální zadání práce
            </label>
            <textarea
              rows={4}
              value={officialAssignment}
              onChange={(e) => setOfficialAssignment(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 leading-relaxed"
              placeholder="Vložte oficiální text zadání z univerzitního systému (SIS / IS / STAG)..."
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Hlavní cíl práce
            </label>
            <textarea
              rows={2}
              value={mainGoal}
              onChange={(e) => setMainGoal(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30"
            />
          </div>

          {/* Dílčí cíle */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Dílčí cíle ({subGoals.length})
            </label>
            <div className="space-y-2 mb-2">
              {subGoals.map((goal, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={goal}
                    onChange={(e) => {
                      const next = [...subGoals];
                      next[idx] = e.target.value;
                      setSubGoals(next);
                    }}
                    className="flex-1 px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-slate-50/70"
                  />
                  <button
                    type="button"
                    onClick={() => setSubGoals(subGoals.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-md"
                    aria-label="Odstranit dílčí cíl"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newSubGoal}
                onChange={(e) => setNewSubGoal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newSubGoal.trim()) {
                    e.preventDefault();
                    setSubGoals([...subGoals, newSubGoal.trim()]);
                    setNewSubGoal('');
                  }
                }}
                placeholder="Přidat dílčí cíl..."
                className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newSubGoal.trim()) return;
                  setSubGoals([...subGoals, newSubGoal.trim()]);
                  setNewSubGoal('');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Přidat
              </button>
            </div>
          </div>

          {/* Výzkumné otázky */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Výzkumné otázky ({researchQuestions.length})
            </label>
            <div className="space-y-2 mb-2">
              {researchQuestions.map((rq, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={rq}
                    onChange={(e) => {
                      const next = [...researchQuestions];
                      next[idx] = e.target.value;
                      setResearchQuestions(next);
                    }}
                    className="flex-1 px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-slate-50/70"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setResearchQuestions(researchQuestions.filter((_, i) => i !== idx))
                    }
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-md"
                    aria-label="Odstranit výzkumnou otázku"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newRq}
                onChange={(e) => setNewRq(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newRq.trim()) {
                    e.preventDefault();
                    setResearchQuestions([...researchQuestions, newRq.trim()]);
                    setNewRq('');
                  }
                }}
                placeholder="Přidat výzkumnou otázku nebo hypotézu..."
                className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newRq.trim()) return;
                  setResearchQuestions([...researchQuestions, newRq.trim()]);
                  setNewRq('');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Přidat
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Parametry a normy</h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Požadovaný rozsah
                </label>
                <input
                  type="number"
                  min={1}
                  value={targetExtentValue}
                  onChange={(e) => setTargetExtentValue(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Jednotka</label>
                <select
                  value={targetExtentUnit}
                  onChange={(e) => setTargetExtentUnit(e.target.value as ExtentUnit)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="normostrany">Normostrany</option>
                  <option value="slova">Slova</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Citační norma</label>
              <select
                value={citationStandard}
                onChange={(e) => setCitationStandard(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="APA 7">APA 7</option>
                <option value="ČSN ISO 690">ČSN ISO 690</option>
                <option value="Harvard">Harvard</option>
                <option value="Chicago">Chicago</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Jazyk práce</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Čeština">Čeština</option>
                <option value="Slovenština">Slovenština</option>
                <option value="Angličtina">Angličtina</option>
                <option value="Němčina">Němčina</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Požadavky vedoucího práce
              </label>
              <textarea
                rows={4}
                value={supervisorRequirements}
                onChange={(e) => setSupervisorRequirements(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                placeholder="Specifické pokyny konzultanta / vedoucího..."
              />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Metodické pokyny fakulty</h2>
            <p className="text-xs text-slate-500">
              Nahrajte PDF nebo textový soubor se směrnicí fakulty. AI z něj vytěží formální požadavky.
            </p>
            <label className="flex items-center justify-center gap-2 px-4 py-2.5 border border-dashed border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:border-[#4F46E5] hover:bg-slate-50 cursor-pointer transition-colors">
              <FileUp className="w-4 h-4 text-[#4F46E5]" />
              {parsingGuidelines
                ? 'Analyzuji metodické pokyny...'
                : facultyGuidelinesName || 'Nahrát metodické pokyny (PDF / TXT)'}
              <input
                type="file"
                accept=".pdf,.txt,.md"
                className="hidden"
                onChange={(e) => handleGuidelinesUpload(e.target.files?.[0])}
                disabled={parsingGuidelines}
              />
            </label>
            <textarea
              rows={5}
              value={facultyGuidelinesSummary}
              onChange={(e) => setFacultyGuidelinesSummary(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg leading-relaxed"
              placeholder="Shrnutí metodických pokynů fakulty..."
            />
          </div>
        </div>
      </div>
    </div>
  );
}
