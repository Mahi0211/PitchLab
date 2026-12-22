import { useRef, useState } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { usePresence } from '../../hooks/usePresence';

export interface ChatBubbleAttachment {
  name: string;
  mimeType: string;
  sizeBytes: number;
  isImage: boolean;
  previewDataUrl?: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UserMessageBubble({
  content,
  attachments,
}: {
  content: string;
  attachments?: readonly ChatBubbleAttachment[];
}) {
  const lineCount = content.split('\n').length;
  const isLong = content.length > 280 || lineCount > 5;
  const [expanded, setExpanded] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<{ src: string; name: string } | null>(null);
  const lastLightboxRef = useRef<{ src: string; name: string } | null>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);
  if (lightboxSrc) lastLightboxRef.current = lightboxSrc;
  const displayLightbox = lightboxSrc ?? lastLightboxRef.current;
  const { mounted: lightboxMounted, closing: lightboxClosing } = usePresence(
    Boolean(lightboxSrc),
    180
  );

  useDialogA11y({
    isOpen: Boolean(lightboxSrc),
    containerRef: lightboxRef,
    onClose: () => setLightboxSrc(null),
  });

  return (
    <div className="flex flex-col items-end gap-1.5 w-full">
      <div className="flex items-center gap-1.5 pr-1">
        <span className="font-mono text-[9.5px] uppercase tracking-wider text-sky-300/85 font-semibold">
          You
        </span>
        <span className="w-5 h-5 rounded-full bg-sky-500/20 border border-sky-400/45 inline-flex items-center justify-center text-sky-300">
          <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
            person
          </span>
        </span>
      </div>

      <div className="max-w-[84%] rounded-2xl rounded-tr-sm bg-[#162336]/95 border border-sky-400/30 shadow-[0_8px_24px_-12px_rgba(14,165,233,0.35)] px-3.5 py-2.5 flex flex-col gap-2">
        {attachments && attachments.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {attachments.map((att, idx) =>
              att.isImage && att.previewDataUrl ? (
                <button
                  key={`${att.name}-${idx}`}
                  type="button"
                  onClick={() => setLightboxSrc({ src: att.previewDataUrl!, name: att.name })}
                  className="group rounded-xl overflow-hidden border border-sky-400/35 bg-black/40 hover:border-sky-300 transition-colors flex flex-col text-left"
                >
                  <img
                    src={att.previewDataUrl}
                    alt={att.name}
                    className="w-24 h-24 object-cover group-hover:scale-105 transition-transform"
                  />
                  <span className="px-1.5 py-0.5 font-mono text-[8.5px] text-sky-200 truncate w-24 bg-[#0B1320]">
                    {att.name}
                  </span>
                </button>
              ) : (
                <span
                  key={`${att.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0D1726] border border-sky-400/25 font-mono text-[10px] text-sky-200"
                >
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    {att.isImage ? 'image' : 'description'}
                  </span>
                  <span className="truncate max-w-[140px]">{att.name}</span>
                  <span className="text-slate-400">{formatFileSize(att.sizeBytes)}</span>
                </span>
              )
            )}
          </div>
        )}

        <div className="relative">
          <p
            className={`font-body text-[12.5px] text-slate-50 leading-relaxed whitespace-pre-wrap ${
              isLong && !expanded ? 'line-clamp-4' : ''
            }`}
          >
            {content}
          </p>
          {isLong && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-1.5 inline-flex items-center gap-0.5 font-mono text-[10px] text-sky-300 hover:text-sky-200 font-semibold"
            >
              <span>{expanded ? 'Collapse prompt' : 'Show full prompt'}</span>
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                {expanded ? 'expand_less' : 'expand_more'}
              </span>
            </button>
          )}
        </div>
      </div>

      {lightboxMounted && displayLightbox && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxSrc(null)}
          className={`${
            lightboxClosing ? 'backdrop-exit pointer-events-none' : 'backdrop-enter'
          } fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4`}
        >
          <div
            ref={lightboxRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className={`${
              lightboxClosing ? 'modal-exit' : 'modal-enter'
            } max-w-2xl max-h-[85vh] rounded-xl overflow-hidden border border-white/20 bg-[#0B1218] flex flex-col focus:outline-none`}
          >
            <img
              src={displayLightbox.src}
              alt={displayLightbox.name}
              className="max-h-[75vh] object-contain"
            />
            <div className="px-3 py-2 border-t border-white/10 flex items-center justify-between gap-2 font-mono text-[11px] text-slate-200">
              <span className="truncate">{displayLightbox.name}</span>
              <button
                type="button"
                onClick={() => setLightboxSrc(null)}
                className="px-2.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
