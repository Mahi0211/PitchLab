import { useEffect, useRef, useState } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { usePresence } from '../../hooks/usePresence';
import type { MatchBlockDetail } from '../../types/formation';
import { downloadJsonFile, renderTacticalCardCanvas } from '../../utils/tacticalCardExport';

interface ShareExportModalProps {
  isOpen: boolean;
  block: MatchBlockDetail;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function ShareExportModal({
  isOpen,
  block,
  onClose,
  onNotify,
}: ShareExportModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const { mounted, closing } = usePresence(isOpen, 180);

  useDialogA11y({ isOpen, containerRef: dialogRef, onClose });

  useEffect(() => {
    if (!isOpen) return;
    const canvas = renderTacticalCardCanvas(block);
    canvasRef.current = canvas;
    setPreviewUrl(canvas.toDataURL('image/png'));
  }, [isOpen, block]);

  if (!mounted) return null;

  const safeSlug = block.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pitchlab-card';

  const handleDownloadPng = () => {
    if (!previewUrl) return;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = `${safeSlug}.png`;
    a.click();
    onNotify('Downloaded PNG tactical card');
  };

  const handleCopyPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !navigator.clipboard || typeof ClipboardItem === 'undefined') {
      onNotify('Clipboard image copy is not supported in this browser — use Download PNG.');
      return;
    }
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Unable to render image');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      onNotify('Copied tactical card PNG to clipboard');
    } catch {
      onNotify('Could not copy image to clipboard — use Download PNG instead.');
    }
  };

  const handleExportJson = () => {
    downloadJsonFile(`${safeSlug}-backup.json`, {
      exportedAt: new Date().toISOString(),
      app: 'PitchLab',
      version: 1,
      block,
    });
    onNotify('Exported portable JSON snapshot');
  };

  const handlePrintPdf = () => {
    if (!previewUrl) return;
    const win = window.open('', '_blank', 'width=1280,height=780');
    if (!win) {
      onNotify('Allow pop-ups to export print/PDF report.');
      return;
    }
    win.document.write(
      `<!doctype html><html><head><title>${block.name} — PitchLab Report</title><style>body{margin:0;background:#050c08;display:flex;align-items:center;justify-content:center;min-height:100vh}img{max-width:100%;height:auto}@media print{body{background:#fff}}</style></head><body><img src="${previewUrl}" alt="${block.name}" /><script>window.onload=()=>window.print()</script></body></html>`
    );
    win.document.close();
  };

  return (
    <div
      className={`${
        closing ? 'backdrop-exit pointer-events-none' : 'backdrop-enter'
      } fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4`}
      role="dialog"
      aria-modal="true"
      aria-label="Share and Export Tactical Card"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`${
          closing ? 'modal-exit' : 'modal-enter'
        } w-full max-w-4xl liquid-glass border rounded-lg overflow-hidden flex flex-col focus:outline-none`}
      >
        <header className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-[16px] font-bold text-white">
              Share &amp; Export Tactical Card
            </h2>
            <p className="font-mono text-[11px] text-dark-primary">
              1200×675 HD PNG · Print/PDF · Portable JSON Backup
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="w-8 h-8 rounded-lg bg-[#141C18] border border-dark-outline-variant text-dark-on-surface-variant hover:text-white inline-flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="p-5 flex flex-col gap-4">
          {previewUrl && (
            <div className="rounded-xl overflow-hidden border border-white/15 bg-black/60 shadow-2xl">
              <img src={previewUrl} alt={`${block.name} tactical card`} className="w-full h-auto block" />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-body text-[11.5px] text-dark-on-surface-variant max-w-md">
              Portable JSON export lets you back up and transfer experiment snapshots across devices.
              (Live automatic cloud sync requires an authenticated remote DB account.)
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full liquid-glass-well border border-white/15 hover:border-dark-primary/60 text-white font-label text-[12px]"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  data_object
                </span>
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full liquid-glass-well border border-white/15 hover:border-dark-primary/60 text-white font-label text-[12px]"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  picture_as_pdf
                </span>
                <span>Print / PDF</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyPng()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full liquid-glass-well border border-white/15 hover:border-dark-primary/60 text-white font-label text-[12px]"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  content_copy
                </span>
                <span>Copy PNG</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full liquid-pill-active font-label text-[12px] font-bold"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  download
                </span>
                <span>Download PNG</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ShareExportModal;
