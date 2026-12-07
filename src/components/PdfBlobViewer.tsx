import { useEffect, useRef, useState } from 'react';
import { Download, ZoomIn, ZoomOut } from 'lucide-react';
import {
  GlobalWorkerOptions,
  getDocument,
  type PDFDocumentLoadingTask,
  type PDFDocumentProxy,
} from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfBlobViewerProps {
  blob?: Blob | null;
  dataBase64?: string;
  objectUrl?: string;
  fileName: string;
}

export function PdfBlobViewer({
  blob,
  dataBase64,
  objectUrl,
  fileName,
}: PdfBlobViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1.25);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: PDFDocumentLoadingTask | null = null;
    let pdfDoc: PDFDocumentProxy | null = null;

    async function renderPdf() {
      const container = containerRef.current;
      if (!container) return;

      setLoading(true);
      setErrorMsg(null);
      setPageCount(0);
      container.innerHTML = '';

      try {
        let bytes: Uint8Array;
        if (blob) {
          const buffer = await blob.arrayBuffer();
          bytes = new Uint8Array(buffer);
        } else if (dataBase64) {
          const clean = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
          const binary = atob(clean);
          bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i += 1) {
            bytes[i] = binary.charCodeAt(i);
          }
        } else if (objectUrl) {
          const res = await fetch(objectUrl);
          const buffer = await res.arrayBuffer();
          bytes = new Uint8Array(buffer);
        } else {
          throw new Error('Data dokumen PDF tidak tersedia.');
        }

        if (cancelled) return;

        loadingTask = getDocument({ data: bytes });
        pdfDoc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        setPageCount(pdfDoc.numPages);

        for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
          if (cancelled) break;
          const page = await pdfDoc.getPage(pageNum);
          if (cancelled) break;

          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const viewport = page.getViewport({ scale: zoom * dpr });
          const displayViewport = page.getViewport({ scale: zoom });

          const wrapper = document.createElement('div');
          wrapper.className =
            'bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden mx-auto';
          wrapper.style.width = `${Math.round(displayViewport.width)}px`;
          wrapper.style.maxWidth = '100%';

          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(viewport.width));
          canvas.height = Math.max(1, Math.floor(viewport.height));
          canvas.style.width = '100%';
          canvas.style.height = 'auto';
          canvas.style.display = 'block';

          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          await page.render({
            canvas,
            canvasContext: ctx,
            viewport,
          }).promise;

          if (cancelled) break;
          wrapper.appendChild(canvas);
          container.appendChild(wrapper);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Pratinjau PDF tidak dapat ditampilkan di browser ini.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void renderPdf();

    return () => {
      cancelled = true;
      if (pdfDoc) {
        void pdfDoc.cleanup();
      }
      if (loadingTask) {
        void loadingTask.destroy();
      }
    };
  }, [blob, dataBase64, objectUrl, zoom]);

  return (
    <div className="w-full space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs">
        <span className="text-slate-600 font-medium">
          {loading
            ? 'Memuat halaman PDF...'
            : pageCount > 0
              ? `${pageCount} Halaman · ${fileName}`
              : fileName}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
            disabled={zoom <= 0.75}
            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-stone-100 rounded border border-slate-200 disabled:opacity-40"
            title="Perkecil tampilan PDF"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-[11px] text-slate-700 px-1.5 tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.25, Number((z + 0.25).toFixed(2))))}
            disabled={zoom >= 2.25}
            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-stone-100 rounded border border-slate-200 disabled:opacity-40"
            title="Perbesar tampilan PDF"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {errorMsg ? (
        <div className="bg-white border border-slate-200 rounded-lg p-6 text-center space-y-3 text-xs text-slate-600">
          <p className="text-rose-700 font-medium">{errorMsg}</p>
          {objectUrl && (
            <a
              href={objectUrl}
              download={fileName}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh PDF ({fileName})
            </a>
          )}
        </div>
      ) : (
        <div
          ref={containerRef}
          className="space-y-4 max-h-[64vh] overflow-y-auto px-1 py-1"
        />
      )}
    </div>
  );
}
