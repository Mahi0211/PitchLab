import {
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  askBlockAiCoach,
  deleteCoachSession,
  fetchCoachSession,
  fetchCoachSessions,
} from '../../api/blocksApi';
import type {
  CoachAttachmentMeta,
  CoachChatMessage,
  CoachChatSessionRecord,
  CoachChatSessionSummary,
  MatchBlockDetail,
} from '../../types/formation';
import { cloneSearchParams } from '../../utils/routing';
import { MarkdownReportRenderer } from './MarkdownReportRenderer';

interface AiCoachDrawerProps {
  block: MatchBlockDetail;
  onNotify?: (message: string) => void;
}

interface PendingCoachAttachment {
  id: string;
  file: File;
  meta: CoachAttachmentMeta;
}

interface LocalCoachCache {
  activeSessionId: string | null;
  sessions: CoachChatSessionRecord[];
}

const LEGACY_SESSION_PREFIX = 'pitchlab:ai-coach:';
const LOCAL_CACHE_PREFIX = 'pitchlab:ai-coach-history:v1:';
const MAX_ATTACHMENTS = 4;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatChatTime(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

async function createImageThumbnail(file: File): Promise<string | undefined> {
  if (!file.type.startsWith('image/')) return undefined;
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 160;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(undefined);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      } catch {
        resolve(undefined);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(undefined);
    };
    img.src = objectUrl;
  });
}

function buildWelcomeMessage(block: MatchBlockDetail): string {
  const mCount = block.summary.matchesPlayed;
  const sCount = block.screenshots.length;
  if (mCount === 10 && sCount === 6) {
    return "Welcome, Coach! I've analyzed your 10 matches and 6 screenshots. I've got your tactical report ready. Ask me anything about your players, formations, gameplay, or areas where you can improve — you can also upload or paste screenshots of player builds or formations for detailed analysis!";
  }
  return `Welcome, Coach! I've analyzed your ${mCount} match${mCount === 1 ? '' : 'es'} and ${sCount} screenshot${sCount === 1 ? '' : 's'}. I've got your tactical report ready. Ask me anything about your players, formations, gameplay, or areas where you can improve — you can also upload or paste player build or formation images!`;
}

function buildClientStarterPrompts(block: MatchBlockDetail): string[] {
  const analysis = block.latestAnalysis;
  const namedPlayers: string[] = [];

  for (const m of block.matches) {
    for (const r of m.playerRatings ?? []) {
      if (r.playerName?.trim() && !namedPlayers.includes(r.playerName.trim())) {
        namedPlayers.push(r.playerName.trim());
      }
    }
  }
  for (const p of block.players) {
    if (p.assignedPlayer?.name?.trim() && !namedPlayers.includes(p.assignedPlayer.name.trim())) {
      namedPlayers.push(p.assignedPlayer.name.trim());
    }
  }

  const featured = namedPlayers[0];
  const topConceded = block.summary.topConcededZones[0];
  const weakestCategory = analysis?.structuredReport?.scorecard
    .filter((s) => typeof s.score === 'number')
    .sort((a, b) => (a.score ?? 100) - (b.score ?? 100))[0];

  return [
    featured
      ? `How did ${featured} perform across this experiment, and should I tweak their role or instructions?`
      : 'Which positions in my XI delivered consistently vs. underperformed?',
    topConceded
      ? `Why am I conceding through ${topConceded.zoneName} (Zone ${topConceded.zoneId}), and how do I fix it?`
      : weakestCategory
        ? `Why did ${weakestCategory.category} score ${weakestCategory.score}/100, and what improves it?`
        : 'How can I improve my defensive stability and midfield transitions?',
    'Would a 4-3-2-1 or 4-2-1-3 with 2 DMFs work better than my current setup based on these 10 matches?',
    'If you were my coach, what is the single #1 change I should make first?',
  ];
}

function loadLocalCache(blockId: string): LocalCoachCache {
  try {
    const raw = window.localStorage.getItem(`${LOCAL_CACHE_PREFIX}${blockId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalCoachCache;
      if (parsed && Array.isArray(parsed.sessions)) {
        return {
          activeSessionId: parsed.activeSessionId ?? null,
          sessions: parsed.sessions,
        };
      }
    }
    // Migrate legacy sessionStorage chat if present
    const legacyRaw = window.sessionStorage.getItem(`${LEGACY_SESSION_PREFIX}${blockId}`);
    if (legacyRaw) {
      const legacyMsgs = JSON.parse(legacyRaw) as CoachChatMessage[];
      if (Array.isArray(legacyMsgs) && legacyMsgs.length > 0) {
        const now = new Date().toISOString();
        const firstUser = legacyMsgs.find((m) => m.role === 'user')?.content ?? 'Previous Tactical Chat';
        const migrated: CoachChatSessionRecord = {
          id: `local-migrated-${blockId}`,
          blockId,
          title: firstUser.length > 52 ? `${firstUser.slice(0, 51)}…` : firstUser,
          messageCount: legacyMsgs.length,
          lastMessagePreview: legacyMsgs[legacyMsgs.length - 1]?.content.slice(0, 100) ?? '',
          createdAt: legacyMsgs[0]?.createdAt ?? now,
          updatedAt: legacyMsgs[legacyMsgs.length - 1]?.createdAt ?? now,
          messages: legacyMsgs,
        };
        return { activeSessionId: migrated.id, sessions: [migrated] };
      }
    }
  } catch {
    // Ignore storage errors cleanly
  }
  return { activeSessionId: null, sessions: [] };
}

function saveLocalCache(blockId: string, cache: LocalCoachCache) {
  try {
    window.localStorage.setItem(`${LOCAL_CACHE_PREFIX}${blockId}`, JSON.stringify(cache));
  } catch {
    // Ignore quota / private mode errors cleanly
  }
}

export function AiCoachDrawer({ block, onNotify }: AiCoachDrawerProps) {
  const analysis = block.latestAnalysis;
  const [searchParams, setSearchParams] = useSearchParams();
  const isOpen = searchParams.get('coach') === 'open';
  const showHistory = isOpen && searchParams.get('coachView') === 'history';
  const routeCoachSession = searchParams.get('coachSession');

  const [sessions, setSessions] = useState<CoachChatSessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<CoachChatMessage[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [loadingSessionId, setLoadingSessionId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<PendingCoachAttachment[]>([]);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [starterPrompts, setStarterPrompts] = useState<string[]>(() =>
    buildClientStarterPrompts(block)
  );

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync sessions from DB (and hydrate from localStorage fallback on block switch)
  useEffect(() => {
    let active = true;
    const requestedSessionId = searchParams.get('coachSession');
    const local = loadLocalCache(block.id);
    const preferredId =
      requestedSessionId && requestedSessionId !== 'new'
        ? requestedSessionId
        : requestedSessionId === 'new'
          ? null
          : local.activeSessionId;
    const localPreferred =
      requestedSessionId === 'new'
        ? null
        : (preferredId
            ? local.sessions.find((s) => s.id === preferredId)
            : local.sessions[0]) ?? null;

    setSessions(local.sessions);
    setActiveSessionId(localPreferred?.id ?? null);
    setMessages(localPreferred?.messages ?? []);
    setStarterPrompts(buildClientStarterPrompts(block));
    setPendingAttachments([]);
    setErrorMsg(null);

    if (!analysis) return;

    setLoadingSessions(true);
    fetchCoachSessions(block.id)
      .then((res) => {
        if (!active) return;
        if (res.sessions.length > 0) {
          setSessions(res.sessions);
          const urlSession = searchParams.get('coachSession');
          if (urlSession === 'new') return;
          const targetId =
            urlSession && urlSession !== 'new' ? urlSession : local.activeSessionId;
          const targetSummary =
            (targetId ? res.sessions.find((s) => s.id === targetId) : null) ??
            res.sessions[0];

          if (res.latestSession && res.latestSession.id === targetSummary?.id) {
            setActiveSessionId(res.latestSession.id);
            setMessages(res.latestSession.messages);
          } else if (targetSummary) {
            void fetchCoachSession(block.id, targetSummary.id)
              .then((full) => {
                if (!active) return;
                setActiveSessionId(full.id);
                setMessages(full.messages);
              })
              .catch(() => {
                // Keep cached messages cleanly
              });
          }
        }
      })
      .catch(() => {
        // Offline / fallback: keep localStorage sessions intact
      })
      .finally(() => {
        if (active) setLoadingSessions(false);
      });

    return () => {
      active = false;
    };
  }, [block.id, analysis?.id]);

  // Persist current session record locally as cache fallback too
  useEffect(() => {
    if (!activeSessionId || messages.length === 0) return;
    const existing = loadLocalCache(block.id);
    const firstUser = messages.find((m) => m.role === 'user')?.content ?? 'Tactical Coaching Chat';
    const lastMsg = messages[messages.length - 1];
    const now = new Date().toISOString();
    const updatedRecord: CoachChatSessionRecord = {
      id: activeSessionId,
      blockId: block.id,
      title:
        sessions.find((s) => s.id === activeSessionId)?.title ||
        (firstUser.length > 54 ? `${firstUser.slice(0, 53)}…` : firstUser),
      messageCount: messages.length,
      lastMessagePreview: lastMsg?.content.slice(0, 110) ?? '',
      createdAt: messages[0]?.createdAt ?? now,
      updatedAt: lastMsg?.createdAt ?? now,
      messages,
    };
    const nextLocal = [
      updatedRecord,
      ...existing.sessions.filter((s) => s.id !== activeSessionId),
    ];
    saveLocalCache(block.id, { activeSessionId, sessions: nextLocal });
  }, [activeSessionId, block.id, messages, sessions]);

  // Sync thread selection when URL coachSession changes (Back/Forward or deep link)
  useEffect(() => {
    if (!routeCoachSession) return;
    if (routeCoachSession === 'new') {
      setActiveSessionId(null);
      setMessages([]);
      return;
    }
    if (routeCoachSession === activeSessionId) return;

    const local = loadLocalCache(block.id);
    const localMatch = local.sessions.find((s) => s.id === routeCoachSession);
    if (localMatch) {
      setActiveSessionId(localMatch.id);
      setMessages(localMatch.messages);
      return;
    }

    let active = true;
    void fetchCoachSession(block.id, routeCoachSession)
      .then((full) => {
        if (!active) return;
        setActiveSessionId(full.id);
        setMessages(full.messages);
      })
      .catch(() => {
        // Leave existing thread untouched if session id is invalid
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeCoachSession, block.id]);

  useEffect(() => {
    if (!isOpen || showHistory) return;
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [isOpen, showHistory, messages, sending]);

  useEffect(() => {
    if (!isOpen || showHistory) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [isOpen, showHistory]);

  const welcomeMessage = useMemo(() => buildWelcomeMessage(block), [block]);
  const activeSessionSummary = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId]
  );

  if (!analysis) {
    return null;
  }

  const addFilesToQueue = async (incomingFiles: FileList | File[]) => {
    const fileArray = Array.from(incomingFiles);
    if (fileArray.length === 0) return;

    const remainingSlots = MAX_ATTACHMENTS - pendingAttachments.length;
    if (remainingSlots <= 0) {
      setErrorMsg(`Maximum ${MAX_ATTACHMENTS} files/images can be attached per message.`);
      return;
    }

    const accepted: PendingCoachAttachment[] = [];
    for (const file of fileArray.slice(0, remainingSlots)) {
      if (file.size > MAX_FILE_BYTES) {
        setErrorMsg(`"${file.name}" exceeds the 10 MB size limit.`);
        continue;
      }
      const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(file.name);
      const previewDataUrl = isImage ? await createImageThumbnail(file) : undefined;
      accepted.push({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        meta: {
          name: file.name || `image-${accepted.length + 1}.png`,
          mimeType: file.type || (isImage ? 'image/png' : 'text/plain'),
          sizeBytes: file.size,
          isImage,
          previewDataUrl,
        },
      });
    }

    if (accepted.length > 0) {
      setErrorMsg(null);
      setPendingAttachments((prev) => [...prev, ...accepted].slice(0, MAX_ATTACHMENTS));
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void addFilesToQueue(e.target.files);
    }
    e.target.value = '';
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const clipboardFiles: File[] = [];
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) {
          const namedFile =
            file.name && file.name !== 'image.png'
              ? file
              : new File([file], `screenshot-${Date.now()}.png`, {
                  type: file.type || 'image/png',
                });
          clipboardFiles.push(namedFile);
        }
      }
    }
    if (clipboardFiles.length > 0) {
      e.preventDefault();
      void addFilesToQueue(clipboardFiles);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLElement>) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      setIsDraggingOver(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDraggingOver(false);
  };

  const handleDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer?.files?.length) {
      void addFilesToQueue(e.dataTransfer.files);
    }
  };

  const handleRemovePendingAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSend = async (explicitPrompt?: string) => {
    const attachmentsToSend = explicitPrompt ? [] : pendingAttachments;
    const cleanText = (explicitPrompt ?? draft).trim();

    if ((!cleanText && attachmentsToSend.length === 0) || sending) return;

    const attachmentMetas = attachmentsToSend.map((item) => item.meta);
    const displayContent =
      cleanText ||
      `Analyze ${attachmentMetas.length === 1 ? attachmentMetas[0].name : `these ${attachmentMetas.length} attached files`} against my tactical report.`;

    const userMsg: CoachChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: displayContent,
      attachments: attachmentMetas.length > 0 ? attachmentMetas : undefined,
      createdAt: new Date().toISOString(),
    };

    const historySnapshot = messages.map((m) => ({
      role: m.role,
      content: m.content,
      attachments: m.attachments,
    }));

    const previewsMap: Record<string, string> = {};
    for (const item of attachmentsToSend) {
      if (item.meta.previewDataUrl) {
        previewsMap[item.meta.name] = item.meta.previewDataUrl;
      }
    }

    setMessages((prev) => [...prev, userMsg]);
    setSearchParams(
      cloneSearchParams(searchParams, {
        coach: 'open',
        coachView: null,
        coachSession: activeSessionId ?? 'new',
      }),
      { replace: true }
    );
    if (!explicitPrompt) {
      setDraft('');
      setPendingAttachments([]);
    }
    setErrorMsg(null);
    setSending(true);

    try {
      const response = await askBlockAiCoach(block.id, {
        message: cleanText,
        history: historySnapshot,
        files: attachmentsToSend.map((item) => item.file),
        sessionId: activeSessionId ?? undefined,
        attachmentPreviews: previewsMap,
      });

      if (response.session) {
        setActiveSessionId(response.session.id);
        setMessages(response.session.messages);
        const { messages: _msgs, ...summaryOnly } = response.session;
        setSessions((prev) => [summaryOnly, ...prev.filter((s) => s.id !== summaryOnly.id)]);
        setSearchParams(
          cloneSearchParams(searchParams, {
            coach: 'open',
            coachView: null,
            coachSession: response.session.id,
          }),
          { replace: true }
        );
      } else {
        const coachMsg: CoachChatMessage = {
          id: `coach-${Date.now()}`,
          role: 'assistant',
          content: response.reply,
          createdAt: new Date().toISOString(),
          provider: response.provider,
          modelUsed: response.modelUsed,
          providerReason: response.providerReason,
        };
        setMessages((prev) => [...prev, coachMsg]);
      }

      if (response.suggestedQuestions?.length > 0) {
        setStarterPrompts(response.suggestedQuestions);
      }
    } catch (err) {
      const errText =
        err instanceof Error ? err.message : 'Unable to reach AI Coach right now.';
      setErrorMsg(errText);
      onNotify?.(errText);
    } finally {
      setSending(false);
    }
  };

  const setHistoryView = (open: boolean) => {
    setSearchParams(
      cloneSearchParams(searchParams, {
        coach: 'open',
        coachView: open ? 'history' : null,
        coachSession: activeSessionId ?? 'new',
      })
    );
  };

  const handleOpenDrawer = () => {
    setSearchParams(
      cloneSearchParams(searchParams, {
        coach: 'open',
        coachView: null,
        coachSession: activeSessionId ?? null,
      })
    );
  };

  const handleCloseDrawer = () => {
    setSearchParams(
      cloneSearchParams(searchParams, {
        coach: null,
        coachView: null,
        coachSession: null,
      })
    );
  };

  const handleNewConversation = () => {
    setActiveSessionId(null);
    setMessages([]);
    setPendingAttachments([]);
    setErrorMsg(null);
    setStarterPrompts(buildClientStarterPrompts(block));
    const local = loadLocalCache(block.id);
    saveLocalCache(block.id, { activeSessionId: null, sessions: local.sessions });
    setSearchParams(
      cloneSearchParams(searchParams, {
        coach: 'open',
        coachView: null,
        coachSession: 'new',
      })
    );
    inputRef.current?.focus();
  };

  const handleSelectSession = async (summary: CoachChatSessionSummary) => {
    setLoadingSessionId(summary.id);
    setErrorMsg(null);
    try {
      const full = await fetchCoachSession(block.id, summary.id);
      setActiveSessionId(full.id);
      setMessages(full.messages);
      const local = loadLocalCache(block.id);
      saveLocalCache(block.id, {
        activeSessionId: full.id,
        sessions: [full, ...local.sessions.filter((s) => s.id !== full.id)],
      });
      setSearchParams(
        cloneSearchParams(searchParams, {
          coach: 'open',
          coachView: null,
          coachSession: full.id,
        })
      );
    } catch {
      const local = loadLocalCache(block.id);
      const localMatch = local.sessions.find((s) => s.id === summary.id);
      if (localMatch) {
        setActiveSessionId(localMatch.id);
        setMessages(localMatch.messages);
        saveLocalCache(block.id, { activeSessionId: localMatch.id, sessions: local.sessions });
        setSearchParams(
          cloneSearchParams(searchParams, {
            coach: 'open',
            coachView: null,
            coachSession: localMatch.id,
          })
        );
      } else {
        onNotify?.('Unable to load selected chat session');
      }
    } finally {
      setLoadingSessionId(null);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await deleteCoachSession(block.id, sessionId);
    } catch {
      // Proceed with local removal cleanly if offline
    }
    const local = loadLocalCache(block.id);
    const remainingLocal = local.sessions.filter((s) => s.id !== sessionId);
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));

    if (activeSessionId === sessionId) {
      const nextActive = remainingLocal[0] ?? null;
      setActiveSessionId(nextActive?.id ?? null);
      setMessages(nextActive?.messages ?? []);
      saveLocalCache(block.id, {
        activeSessionId: nextActive?.id ?? null,
        sessions: remainingLocal,
      });
      if (isOpen) {
        setSearchParams(
          cloneSearchParams(searchParams, {
            coachSession: nextActive?.id ?? null,
          }),
          { replace: true }
        );
      }
    } else {
      saveLocalCache(block.id, {
        activeSessionId: local.activeSessionId,
        sessions: remainingLocal,
      });
    }
    onNotify?.('Removed previous AI Coach chat');
  };

  const canSend = (draft.trim().length > 0 || pendingAttachments.length > 0) && !sending;

  return (
    <>
      {/* Fixed Bottom-Right Floating AI Coach Button */}
      {!isOpen && (
        <div className="fixed bottom-5 right-5 z-40 group flex items-center gap-2.5">
          {/* Hover / Focus Tooltip */}
          <div
            role="tooltip"
            className="pointer-events-none opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-200 px-3 py-1.5 rounded-lg bg-[#0A130E]/95 border border-dark-primary/45 shadow-xl backdrop-blur-md whitespace-nowrap"
          >
            <span className="font-headline text-label-sm font-semibold text-dark-primary">
              {sessions.length > 0 ? `Ask Your AI Coach (${sessions.length} saved)` : 'Ask Your AI Coach'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleOpenDrawer}
            aria-label="Ask Your AI Coach"
            title="Ask Your AI Coach"
            className="relative w-[60px] h-[60px] rounded-full flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary transition-transform duration-200 hover:scale-105 active:scale-95"
          >
            <span
              className="ai-coach-halo absolute -inset-1.5 rounded-full bg-dark-primary/20 blur-md pointer-events-none"
              aria-hidden="true"
            />
            <span
              className="ai-coach-ring absolute inset-0 rounded-full pointer-events-none"
              aria-hidden="true"
            />
            <span className="liquid-orb relative w-[52px] h-[52px] rounded-full border border-dark-primary/50 flex flex-col items-center justify-center text-dark-primary group-hover:brightness-110 transition-all">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-6 h-6"
                aria-hidden="true"
              >
                <path d="M4 13v-1a8 8 0 0 1 16 0v1" />
                <rect x="2" y="12" width="4" height="6" rx="1.5" />
                <rect x="18" y="12" width="4" height="6" rx="1.5" />
                <path d="M20 18a3 3 0 0 1-3 3h-3.5" />
                <circle cx="12" cy="21" r="1" fill="currentColor" />
                <path d="M9 11h6" />
                <path d="M12 8v6" />
              </svg>
              <span className="font-mono text-[8px] font-bold tracking-wider text-white leading-none mt-0.5">
                COACH
              </span>
            </span>
          </button>
        </div>
      )}

      {/* Slide-Out AI Coach Sidebar */}
      <aside
        aria-label="AI Coach Tactical Assistant"
        aria-hidden={!isOpen}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`fixed inset-y-0 right-0 z-50 w-full sm:w-[450px] lg:w-[500px] liquid-glass-chrome border-l border-white/15 flex flex-col transform transition-transform duration-300 ease-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full pointer-events-none'
        }`}
      >
        {/* Drag & Drop Visual Overlay */}
        {isDraggingOver && (
          <div className="absolute inset-0 z-50 bg-[#0A1912]/90 border-2 border-dashed border-dark-primary rounded-l-lg flex flex-col items-center justify-center gap-2 p-6 text-center pointer-events-none">
            <span className="material-symbols-outlined text-4xl text-dark-primary" aria-hidden="true">
              upload_file
            </span>
            <p className="font-headline text-title-sm text-white">
              Drop Player Build Image, Formation, or File
            </p>
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              Supports PNG, JPEG, WebP, PDF, TXT, CSV, MD, JSON (up to 4 per message)
            </p>
          </div>
        )}

        {/* Header */}
        <header className="px-4 py-3.5 bg-[#080F0C]/80 border-b border-white/10 flex items-start justify-between gap-2.5 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="relative w-10 h-10 rounded-full flex items-center justify-center shrink-0 mt-0.5">
              <span className="ai-coach-ring absolute inset-0 rounded-full opacity-80" aria-hidden="true" />
              <span className="relative w-8 h-8 rounded-full bg-[#0F2117] flex items-center justify-center text-dark-primary">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  sports
                </span>
              </span>
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-headline text-title-sm text-white leading-tight">
                  AI Coach
                </h2>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-dark-primary/15 border border-dark-primary/35 font-mono text-[9px] font-bold text-dark-primary">
                  <span className="w-1.5 h-1.5 rounded-full bg-dark-primary animate-pulse" aria-hidden="true" />
                  <span>REPORT LINKED</span>
                </span>
              </div>
              <p className="font-body text-[12px] text-dark-on-surface-variant">
                Your personal tactical analyst
              </p>
              <span className="font-mono text-[10px] text-dark-primary/90 truncate mt-0.5">
                {block.summary.matchesPlayed}/{block.targetMatches} Matches ·{' '}
                {block.screenshots.length}/6 Screens · {block.formationName}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setHistoryView(!showHistory)}
              title="Browse and resume previous AI Coach chats"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border font-label text-[11px] font-semibold transition-all ${
                showHistory
                  ? 'liquid-pill-active border-transparent'
                  : 'liquid-glass-well border-white/15 text-dark-on-surface hover:border-dark-primary/60'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                history
              </span>
              <span>Previous</span>
              {sessions.length > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full font-mono text-[9.5px] font-bold ${
                    showHistory
                      ? 'bg-black/25 text-dark-on-primary'
                      : 'bg-dark-primary/20 text-dark-primary'
                  }`}
                >
                  {sessions.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleNewConversation}
              title="Start a new fresh chat (previous chats remain saved)"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full liquid-glass-well border border-white/15 hover:border-dark-primary/60 font-label text-[11px] text-white transition-colors"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                add_comment
              </span>
              <span>New Chat</span>
            </button>

            <button
              type="button"
              onClick={handleCloseDrawer}
              aria-label="Close AI Coach"
              title="Minimize AI Coach"
              className="w-8 h-8 rounded-full liquid-glass-well border border-white/15 text-dark-on-surface-variant hover:text-white inline-flex items-center justify-center transition-colors"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </header>

        {/* View 1: Previous Chats History Picker */}
        {showHistory ? (
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 skills-scrollbar">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-headline text-[14px] font-bold text-white">
                  Previous Coaching Chats
                </h3>
                <p className="font-body text-[11.5px] text-dark-on-surface-variant">
                  Select any saved conversation to recall and continue from where you left off.
                </p>
              </div>
              <button
                type="button"
                onClick={handleNewConversation}
                className="px-3 py-1.5 rounded-full liquid-pill-active font-label text-[11px] font-bold shrink-0"
              >
                + New Chat
              </button>
            </div>

            {loadingSessions && sessions.length === 0 ? (
              <p className="py-10 text-center font-body text-[12px] text-dark-on-surface-variant">
                Loading saved conversations...
              </p>
            ) : sessions.length === 0 ? (
              <div className="liquid-glass rounded-lg p-6 text-center flex flex-col items-center gap-2 mt-2">
                <span className="material-symbols-outlined text-2xl text-dark-primary" aria-hidden="true">
                  forum
                </span>
                <p className="font-headline text-[13px] font-semibold text-white">
                  No Previous Chats Yet for This Experiment
                </p>
                <p className="font-body text-[12px] text-dark-on-surface-variant">
                  Ask your AI Coach a question below — every conversation is automatically saved so
                  you can return anytime.
                </p>
                <button
                  type="button"
                  onClick={() => setHistoryView(false)}
                  className="mt-1 px-3.5 py-1.5 rounded-full liquid-glass-emerald text-dark-primary font-label text-[11px] font-bold"
                >
                  Back to Chat
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {sessions.map((s) => {
                  const isCurrent = s.id === activeSessionId;
                  const isLoadingItem = loadingSessionId === s.id;
                  return (
                    <div
                      key={s.id}
                      className={`rounded-lg border p-3 flex items-start justify-between gap-2 transition-all ${
                        isCurrent
                          ? 'liquid-glass-emerald'
                          : 'liquid-glass hover:border-white/25'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isLoadingItem}
                        onClick={() => void handleSelectSession(s)}
                        className="flex-1 min-w-0 text-left flex flex-col gap-1"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-headline text-[13px] font-bold text-white truncate">
                            {s.title}
                          </span>
                          {isCurrent && (
                            <span className="px-1.5 py-0.2 rounded-full bg-dark-primary text-dark-on-primary font-mono text-[9px] font-bold shrink-0">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        {s.lastMessagePreview && (
                          <p className="font-body text-[11.5px] text-dark-on-surface-variant line-clamp-2">
                            {s.lastMessagePreview}
                          </p>
                        )}
                        <div className="flex items-center gap-2 font-mono text-[10px] text-dark-primary/85 pt-0.5">
                          <span>{s.messageCount} msgs</span>
                          <span>·</span>
                          <span className="text-dark-on-surface-variant">
                            {formatChatTime(s.updatedAt)}
                          </span>
                          {isLoadingItem && <span className="text-dark-primary">Opening...</span>}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDeleteSession(s.id)}
                        title="Delete chat thread"
                        aria-label={`Delete chat ${s.title}`}
                        className="w-7 h-7 rounded-full liquid-glass-well border border-white/10 text-dark-on-surface-variant hover:text-rose-300 hover:border-rose-500/40 inline-flex items-center justify-center shrink-0"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          delete_outline
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* View 2: Active Conversation Body */
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3.5 skills-scrollbar">
            {/* Active Resumed Thread Banner */}
            {activeSessionSummary && messages.length > 0 && (
              <div className="liquid-glass-well border border-white/10 rounded-full px-3 py-1.5 flex items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] text-dark-on-surface-variant truncate">
                  Thread: <strong className="text-white">{activeSessionSummary.title}</strong> ·{' '}
                  {messages.length} msgs
                </span>
                {sessions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setHistoryView(true)}
                    className="font-mono text-[10px] font-semibold text-dark-primary hover:underline shrink-0"
                  >
                    Switch ({sessions.length})
                  </button>
                )}
              </div>
            )}

            {/* Initial Welcome Message */}
            <div className="flex flex-col gap-1 items-start">
              <span className="font-mono text-[10px] uppercase tracking-wider text-dark-primary px-1">
                AI Coach · Tactical Briefing Ready
              </span>
              <div className="max-w-[95%] liquid-glass-emerald rounded-lg rounded-tl-sm px-3.5 py-3 font-body text-body-sm text-dark-on-surface leading-relaxed">
                {welcomeMessage}
              </div>
            </div>

            {/* Starter Questions */}
            {messages.length === 0 && (
              <div className="flex flex-col gap-2 pt-1">
                {sessions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setHistoryView(true)}
                    className="w-full px-3 py-2 rounded-lg liquid-glass-emerald border text-left flex items-center justify-between gap-2"
                  >
                    <span className="font-headline text-[12px] font-semibold text-dark-primary">
                      Recall a Previous Chat ({sessions.length} saved)
                    </span>
                    <span className="material-symbols-outlined text-[16px] text-dark-primary" aria-hidden="true">
                      history
                    </span>
                  </button>
                )}

                <span className="font-label text-[10px] uppercase tracking-wider text-dark-on-surface-variant px-1">
                  Suggested Questions From Your Report
                </span>
                <div className="flex flex-col gap-1.5">
                  {starterPrompts.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={sending}
                      onClick={() => void handleSend(q)}
                      className="text-left px-3 py-2 rounded-lg liquid-glass hover:border-dark-primary/65 font-body text-[12px] text-dark-on-surface transition-all flex items-start justify-between gap-2 disabled:opacity-50"
                    >
                      <span>{q}</span>
                      <span
                        className="material-symbols-outlined text-[15px] text-dark-primary shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        arrow_forward
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Conversation History */}
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              if (isUser) {
                return (
                  <div key={msg.id} className="flex flex-col items-end gap-1">
                    <span className="font-mono text-[10px] text-dark-on-surface-variant px-1">
                      You
                    </span>
                    <div className="max-w-[88%] liquid-glass-emerald rounded-lg rounded-tr-sm px-3.5 py-2.5 flex flex-col gap-2">
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {msg.attachments.map((att, idx) =>
                            att.isImage && att.previewDataUrl ? (
                              <div
                                key={`${att.name}-${idx}`}
                                className="rounded-lg overflow-hidden border border-dark-primary/40 bg-black/30 flex flex-col"
                              >
                                <img
                                  src={att.previewDataUrl}
                                  alt={att.name}
                                  className="max-w-[140px] max-h-[140px] object-contain"
                                />
                                <span className="px-1.5 py-0.5 font-mono text-[9px] text-dark-on-surface-variant truncate max-w-[140px] bg-[#0A140F]">
                                  {att.name}
                                </span>
                              </div>
                            ) : (
                              <span
                                key={`${att.name}-${idx}`}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0B1711] border border-dark-outline-variant font-mono text-[10px] text-dark-primary"
                              >
                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                  {att.isImage ? 'image' : 'description'}
                                </span>
                                <span className="truncate max-w-[160px]">{att.name}</span>
                                <span className="text-dark-on-surface-variant">
                                  {formatFileSize(att.sizeBytes)}
                                </span>
                              </span>
                            )
                          )}
                        </div>
                      )}
                      <div className="font-body text-body-sm text-white leading-relaxed whitespace-pre-wrap">
                        {msg.content}
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex flex-col items-start gap-1">
                  <div className="flex items-center gap-2 px-1">
                    <span className="font-mono text-[10px] text-dark-primary font-semibold">
                      AI Coach
                    </span>
                    {msg.provider && (
                      <span className="font-mono text-[9px] text-dark-on-surface-variant">
                        {msg.provider === 'gemini'
                          ? msg.modelUsed || 'Gemini'
                          : 'Report-Grounded Summary'}
                      </span>
                    )}
                  </div>
                  <div className="w-full liquid-glass rounded-lg rounded-tl-sm px-3.5 py-3">
                    <MarkdownReportRenderer content={msg.content} />
                    {msg.provider === 'heuristic' && msg.providerReason && (
                      <p className="mt-2 pt-2 border-t border-white/10 font-mono text-[10px] text-dark-secondary">
                        Fallback Note: {msg.providerReason}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Typing / Thinking Indicator */}
            {sending && (
              <div className="flex flex-col items-start gap-1">
                <span className="font-mono text-[10px] text-dark-primary px-1">
                  AI Coach
                </span>
                <div className="liquid-glass rounded-lg rounded-tl-sm px-3.5 py-2.5 flex items-center gap-2.5">
                  <div className="flex items-center gap-1" aria-hidden="true">
                    <span className="w-1.5 h-1.5 rounded-full bg-dark-primary animate-bounce [animation-delay:-0.25s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-dark-primary animate-bounce [animation-delay:-0.12s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-dark-primary animate-bounce" />
                  </div>
                  <span className="font-body text-[12px] text-dark-on-surface-variant">
                    Analyzing your message, shared files &amp; tactical report...
                  </span>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-md border border-rose-500/40 bg-rose-950/35 px-3 py-2 font-body text-[12px] text-rose-200">
                {errorMsg}
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}

        {/* Bottom Input Bar with File/Image Sharing */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-3 bg-[#080F0C]/85 border-t border-white/10 flex flex-col gap-2 shrink-0"
        >
          {/* Pending Attachments Preview Strip */}
          {pendingAttachments.length > 0 && (
            <div className="flex flex-wrap gap-2 pb-1">
              {pendingAttachments.map((item) => (
                <div
                  key={item.id}
                  className="relative group flex items-center gap-2 rounded-lg liquid-glass border border-dark-primary/40 p-1.5 pr-6 max-w-[200px]"
                >
                  {item.meta.isImage && item.meta.previewDataUrl ? (
                    <img
                      src={item.meta.previewDataUrl}
                      alt={item.meta.name}
                      className="w-9 h-9 rounded object-cover shrink-0 border border-white/15"
                    />
                  ) : (
                    <span className="w-9 h-9 rounded bg-black/40 border border-white/15 flex items-center justify-center text-dark-primary shrink-0">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        description
                      </span>
                    </span>
                  )}
                  <div className="flex flex-col min-w-0">
                    <span className="font-mono text-[10px] text-white truncate">
                      {item.meta.name}
                    </span>
                    <span className="font-mono text-[9px] text-dark-on-surface-variant">
                      {formatFileSize(item.meta.sizeBytes)}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${item.meta.name}`}
                    onClick={() => handleRemovePendingAttachment(item.id)}
                    className="absolute top-1 right-1 w-4 h-4 rounded-full bg-black/60 text-dark-on-surface-variant hover:text-rose-300 flex items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.pdf,.txt,.md,.csv,.tsv,.json,.log"
              onChange={handleFileInputChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={sending || pendingAttachments.length >= MAX_ATTACHMENTS}
              onClick={() => fileInputRef.current?.click()}
              title="Attach player build image, formation screenshot, or file (max 4)"
              aria-label="Attach image or file"
              className="h-[42px] w-[42px] rounded-lg liquid-glass-well border border-white/15 text-dark-primary hover:border-dark-primary/70 inline-flex items-center justify-center disabled:opacity-45 transition-colors shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                add_photo_alternate
              </span>
            </button>

            <textarea
              ref={inputRef}
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="Ask about players, formations, or attach/paste a player build or tactic..."
              className="flex-1 liquid-glass-well border border-white/15 rounded-lg px-3 py-2 font-body text-body-sm text-white placeholder:text-dark-on-surface-variant/70 resize-none focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
            />

            <button
              type="submit"
              disabled={!canSend}
              aria-label="Send message to AI Coach"
              className="h-[42px] px-4 rounded-full liquid-pill-active font-label text-label-sm font-bold inline-flex items-center gap-1.5 hover:brightness-105 disabled:opacity-40 transition-all shrink-0"
            >
              <span>Send</span>
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                send
              </span>
            </button>
          </div>
          <span className="font-mono text-[10px] text-dark-on-surface-variant">
            Attach / Paste (Ctrl+V) / Drop images &amp; files · Chats auto-save to Previous Chats
          </span>
        </form>
      </aside>
    </>
  );
}
