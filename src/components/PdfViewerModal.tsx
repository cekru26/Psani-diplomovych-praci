import { ExternalLink, FileText, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AcademicSource, SourcePassage } from '../types';
import { getLocalPdfUrl } from '../utils/pdfLocalStore';

interface PdfViewerModalProps {
  source: AcademicSource;
  passage?: SourcePassage | null;
  onClose: () => void;
}

export function PdfViewerModal({ source, passage, onClose }: PdfViewerModalProps) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setLoading(true);
    getLocalPdfUrl(`${source.projectId}_${source.id}`).then((url) => {
      if (!active) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      createdUrl = url;
      setPdfUrl(url);
      setLoading(false);
    });
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [source.id, source.projectId]);

  const pageNumber = passage?.page || 1;
  const pdfSrcWithPage = pdfUrl ? `${pdfUrl}#page=${pageNumber}` : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Prohlížeč zdrojového PDF a pasáže"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl h-[86vh] flex flex-col overflow-hidden shadow-xl">
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#4F46E5] shrink-0" />
              <h3 className="text-sm font-semibold text-slate-900 truncate">
                {source.pdfFilename || source.title}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              Strana {pageNumber}
              {passage?.section ? ` · ${passage.section}` : ''}
              {passage?.paragraph ? ` · ${passage.paragraph}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {source.url && (
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Otevřít DOI / Odkaz
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/70"
              aria-label="Zavřít prohlížeč"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 p-4 overflow-y-auto bg-white space-y-4">
            <div>
              <div className="text-xs font-semibold text-slate-500 mb-1">Bibliografický záznam</div>
              <p className="text-xs text-slate-700 leading-relaxed">{source.apa7Citation}</p>
            </div>

            {passage && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-500">
                  Vyznačená originální pasáž (str. {passage.page})
                </div>
                <blockquote className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-lg text-xs text-slate-800 leading-relaxed font-serif">
                  „{passage.quote}“
                </blockquote>
                {passage.note && (
                  <p className="text-xs text-slate-600 leading-relaxed">{passage.note}</p>
                )}
              </div>
            )}

            <div>
              <div className="text-xs font-semibold text-slate-500 mb-2">
                Všechny evidované pasáže ({source.passages.length})
              </div>
              <div className="space-y-2">
                {source.passages.map((p) => (
                  <div
                    key={p.id}
                    className={`p-2.5 rounded-lg border text-xs ${
                      passage?.id === p.id
                        ? 'border-[#4F46E5] bg-[#4F46E5]/5'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="font-medium text-slate-700 mb-1 tabular-nums">
                      Strana {p.page} · {p.section}
                    </div>
                    <p className="text-slate-600 line-clamp-3 leading-relaxed">{p.quote}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-8 bg-slate-100 flex flex-col items-center justify-center overflow-hidden">
            {loading ? (
              <div className="text-sm text-slate-500">Načítám dokument PDF...</div>
            ) : pdfSrcWithPage ? (
              <iframe
                title="PDF prohlížeč"
                src={pdfSrcWithPage}
                className="w-full h-full border-0"
              />
            ) : (
              <div className="max-w-md text-center p-6">
                <FileText className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                <h4 className="text-sm font-semibold text-slate-800 mb-1">
                  Lokální soubor PDF není v tomto prohlížeči uložen
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed mb-4">
                  Všechny vytěžené pasáže, čísla stran a bibliografická data jsou uložena v knihovně vlevo.
                  Pro zobrazení náhledu PDF dokument znovu nahrajte v Okně 5 – Knihovna zdrojů nebo otevřete online odkaz.
                </p>
                {source.url && (
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#4F46E5] rounded-lg hover:bg-[#4338CA]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Otevřít publikaci online
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
