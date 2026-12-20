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
  deleteFormationCoachSession,
  fetchFormationCoachKnowledge,
  fetchFormationCoachSession,
  fetchFormationCoachSessions,
  sendFormationCoachMessage,
  validateFormationCoachBuild,
  type LiveFormationPayload,
} from '../../api/formationCoachApi';
import { PLAYER_ATTACKING_PLAYSTYLES } from '../../data/tacticsCatalog';
import type {
  BuildOptimizationResult,
  FormationCoachAttachmentMeta,
  FormationCoachMessage,
  FormationCoachMode,
  FormationCoachSessionSummary,
  PersistentGameplayKnowledge,
  PlayerProgressionData,
} from '../../types/formation';
import { cloneSearchParams } from '../../utils/routing';
import { MarkdownReportRenderer } from '../experiments/MarkdownReportRenderer';
import { BuildComparisonCard } from './BuildComparisonCard';
import { PlayerComparisonCards } from './PlayerComparisonCards';

interface FormationCoachDrawerProps {
  formationContext: LiveFormationPayload;
  onNotify?: (message: string) => void;
}

const EFOOTBALL_POSITIONS = [
  'GK',
  'CB',
  'LB',
  'RB',
  'DMF',
  'CMF',
  'AMF',
  'LMF',
  'RMF',
  'LWF',
  'RWF',
  'SS',
  'CF',
] as const;

type CoachViewTab = 'chat' | 'knowledge' | 'build' | 'history';

type ProgKey = keyof NonNullable<PlayerProgressionData['allocation']>;

const PROG_CATEGORIES: Array<{ key: ProgKey; label: string; short: string; gkOnly?: boolean }> = [
  { key: 'shooting', label: 'Shooting', short: 'SHO' },
  { key: 'passing', label: 'Passing', short: 'PAS' },
  { key: 'dribbling', label: 'Dribbling', short: 'DRI' },
  { key: 'dexterity', label: 'Dexterity', short: 'DEX' },
  { key: 'lowerBody', label: 'Lower Body', short: 'LOW' },
  { key: 'aerial', label: 'Aerial', short: 'AER' },
  { key: 'defending', label: 'Defending', short: 'DEF' },
  { key: 'gk1', label: 'GK 1', short: 'GK1', gkOnly: true },
  { key: 'gk2', label: 'GK 2', short: 'GK2', gkOnly: true },
  { key: 'gk3', label: 'GK 3', short: 'GK3', gkOnly: true },
];

/** Exact eFootball 4-level band cumulative cost (1-4=1pt, 5-8=2pt, 9-12=3pt, 13+=4pt). */
function calcLevelCost(levels: number): number {
  let sum = 0;
  for (let l = 1; l <= Math.max(0, Math.floor(levels)); l += 1) {
    sum += Math.ceil(l / 4);
  }
  return sum;
}

function calcTotalUsed(alloc: Record<ProgKey, number>): number {
  return PROG_CATEGORIES.reduce((s, c) => s + calcLevelCost(alloc[c.key] ?? 0), 0);
}

interface PendingAttachment {
  id: string;
  file: File;
  meta: FormationCoachAttachmentMeta;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function FormationCoachDrawer({
  formationContext,
  onNotify,
}: FormationCoachDrawerProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const isOpen = searchParams.get('labCoach') === 'open';
  const rawView = searchParams.get('labCoachView');
  const activeView: CoachViewTab =
    rawView === 'knowledge' || rawView === 'build' || rawView === 'history' ? rawView : 'chat';
  const routeSessionId = searchParams.get('labCoachSession');

  const [knowledge, setKnowledge] = useState<PersistentGameplayKnowledge | null>(null);
  const [sessions, setSessions] = useState<FormationCoachSessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<FormationCoachMessage[]>([]);
  const [mode, setMode] = useState<FormationCoachMode>('general');
  const [draft, setDraft] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadingSessions, setLoadingSessions] = useState(false);

  // Build Lab state
  const [buildPlayerName, setBuildPlayerName] = useState('');
  const [buildPosition, setBuildPosition] = useState('CF');
  const [buildPlaystyle, setBuildPlaystyle] = useState('Goal Poacher');
  const [buildBudget, setBuildBudget] = useState(56);
  const [buildAlloc, setBuildAlloc] = useState<Record<ProgKey, number>>({
    shooting: 8,
    passing: 0,
    dribbling: 8,
    dexterity: 10,
    lowerBody: 8,
    aerial: 4,
    defending: 0,
    gk1: 0,
    gk2: 0,
    gk3: 0,
  });
  const [buildReport, setBuildReport] = useState<BuildOptimizationResult | null>(null);
  const [validatingBuild, setValidatingBuild] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const liveBuildPointsUsed = useMemo(() => calcTotalUsed(buildAlloc), [buildAlloc]);
  const liveBuildOver = liveBuildPointsUsed > buildBudget;

  const setView = (nextView: CoachViewTab) => {
    setSearchParams(
      cloneSearchParams(searchParams, {
        labCoach: 'open',
        labCoachView: nextView === 'chat' ? null : nextView,
      })
    );
  };

  const openDrawer = () => {
    setSearchParams(
      cloneSearchParams(searchParams, {
        labCoach: 'open',
        labCoachView: null,
        labCoachSession: activeSessionId ?? null,
      })
    );
  };

  const closeDrawer = () => {
    setSearchParams(
      cloneSearchParams(searchParams, {
        labCoach: null,
        labCoachView: null,
        labCoachSession: null,
      })
    );
  };

  // Load persistent gameplay knowledge + saved sessions when opening or switching formation
  useEffect(() => {
    let active = true;
    fetchFormationCoachKnowledge(formationContext.formationKey)
      .then((k) => {
        if (active) setKnowledge(k);
      })
      .catch(() => undefined);

    if (isOpen) {
      setLoadingSessions(true);
      fetchFormationCoachSessions()
        .then((res) => {
          if (!active) return;
          setSessions(res.sessions);
          if (routeSessionId === 'new') return;
          if (!activeSessionId && !routeSessionId && res.latestSession) {
            setActiveSessionId(res.latestSession.id);
            setMessages(res.latestSession.messages);
          }
        })
        .catch(() => undefined)
        .finally(() => {
          if (active) setLoadingSessions(false);
        });
    }

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, formationContext.formationKey]);

  // Sync URL session ID on Back/Forward
  useEffect(() => {
    if (!routeSessionId) return;
    if (routeSessionId === 'new') {
      setActiveSessionId(null);
      setMessages([]);
      return;
    }
    if (routeSessionId === activeSessionId) return;
    let active = true;
    fetchFormationCoachSession(routeSessionId)
      .then((full) => {
        if (!active) return;
        setActiveSessionId(full.id);
        setMessages(full.messages);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeSessionId]);

  useEffect(() => {
    if (!isOpen || activeView !== 'chat') return;
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [isOpen, activeView, messages, sending]);

  const starterQuestions = useMemo(() => {
    const weakPos = knowledge?.priorityUpgradePositions[0];
    return [
      weakPos
        ? `What is my biggest weakness in ${formationContext.formationName} — and what profile should replace ${weakPos.code}?`
        : `What is the biggest weakness in my current ${formationContext.formationName}, and which position should I upgrade first?`,
      'Which player from a new pack fits my formation most? (Attach up to 8 eFHUB screenshots)',
      'What confirmed patterns have you learned across all my previous experiments?',
      'What playstyle or role balance is missing from my starting XI?',
    ];
  }, [formationContext.formationName, knowledge]);

  const queueFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    const slotsLeft = Math.max(0, 8 - pendingAttachments.length);
    const slice = incoming.slice(0, slotsLeft);
    if (incoming.length > slotsLeft) {
      onNotify?.('Maximum 8 images/files per message (full pack + reference).');
    }
    const created: PendingAttachment[] = [];
    for (const file of slice) {
      const isImage = file.type.startsWith('image/');
      let previewDataUrl: string | undefined;
      if (isImage) {
        previewDataUrl = await new Promise<string | undefined>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            const res = typeof reader.result === 'string' ? reader.result : undefined;
            resolve(res && res.length <= 45000 ? res : undefined);
          };
          reader.onerror = () => resolve(undefined);
          reader.readAsDataURL(file);
        });
      }
      created.push({
        id: `fc-att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        meta: {
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          isImage,
          previewDataUrl,
        },
      });
    }
    setPendingAttachments((prev) => [...prev, ...created]);
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.files;
    if (items && items.length > 0) {
      e.preventDefault();
      void queueFiles(items);
    }
  };

  const handleDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void queueFiles(e.dataTransfer.files);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void queueFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleSend = async (
    explicitText?: string,
    options?: {
      modeOverride?: FormationCoachMode;
      buildInput?: {
        playerName?: string;
        position: string;
        playstyle?: string;
        budget?: number;
        allocation: PlayerProgressionData['allocation'];
      };
    }
  ) => {
    const text = (explicitText ?? draft).trim();
    const filesToSend = explicitText ? [] : pendingAttachments;
    if (!text && filesToSend.length === 0 && !options?.buildInput) return;

    const previewMap: Record<string, string> = {};
    for (const att of filesToSend) {
      if (att.meta.previewDataUrl) previewMap[att.meta.name] = att.meta.previewDataUrl;
    }

    const tempUser: FormationCoachMessage = {
      id: `tmp-u-${Date.now()}`,
      role: 'user',
      content: text || `Analyze ${filesToSend.length} attached eFHUB file(s).`,
      attachments: filesToSend.map((a) => a.meta),
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUser]);
    if (!explicitText) {
      setDraft('');
      setPendingAttachments([]);
    }
    setErrorMsg(null);
    setSending(true);
    setView('chat');

    try {
      const response = await sendFormationCoachMessage({
        message: text,
        mode: options?.modeOverride ?? mode,
        sessionId: activeSessionId ?? undefined,
        history: messages,
        formationContext,
        buildInput: options?.buildInput,
        files: filesToSend.map((a) => a.file),
        attachmentPreviews: previewMap,
      });
      setActiveSessionId(response.session.id);
      setMessages(response.session.messages);
      const { messages: _m, ...summary } = response.session;
      setSessions((prev) => [summary, ...prev.filter((s) => s.id !== summary.id)]);
      setSearchParams(
        cloneSearchParams(searchParams, {
          labCoach: 'open',
          labCoachView: null,
          labCoachSession: response.session.id,
        }),
        { replace: true }
      );
      fetchFormationCoachKnowledge(formationContext.formationKey)
        .then(setKnowledge)
        .catch(() => undefined);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI Formation Coach.';
      setErrorMsg(msg);
      onNotify?.(msg);
    } finally {
      setSending(false);
    }
  };

  const handleNewChat = () => {
    setActiveSessionId(null);
    setMessages([]);
    setPendingAttachments([]);
    setErrorMsg(null);
    setSearchParams(
      cloneSearchParams(searchParams, {
        labCoach: 'open',
        labCoachView: null,
        labCoachSession: 'new',
      })
    );
    inputRef.current?.focus();
  };

  const handleSelectSession = async (summary: FormationCoachSessionSummary) => {
    try {
      const full = await fetchFormationCoachSession(summary.id);
      setActiveSessionId(full.id);
      setMessages(full.messages);
      setSearchParams(
        cloneSearchParams(searchParams, {
          labCoach: 'open',
          labCoachView: null,
          labCoachSession: full.id,
        })
      );
    } catch {
      onNotify?.('Could not open selected conversation');
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await deleteFormationCoachSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (activeSessionId === sessionId) {
        setActiveSessionId(null);
        setMessages([]);
        setSearchParams(
          cloneSearchParams(searchParams, { labCoachSession: 'new' }),
          { replace: true }
        );
      }
      onNotify?.('Deleted Formation Coach chat');
    } catch {
      onNotify?.('Failed to delete chat session');
    }
  };

  const handleValidateBuild = async () => {
    setValidatingBuild(true);
    try {
      const rep = await validateFormationCoachBuild({
        playerName: buildPlayerName.trim() || undefined,
        position: buildPosition,
        playstyle: buildPlaystyle,
        budget: buildBudget,
        allocation: buildAlloc,
        formationContext,
      });
      setBuildReport(rep);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to validate build');
    } finally {
      setValidatingBuild(false);
    }
  };

  const isGkBuild = buildPosition === 'GK';

  return (
    <>
      {/* Floating AI Formation Coach Orb Button inside Formation Lab */}
      {!isOpen && (
        <div className="fixed bottom-5 right-5 z-40 group flex items-center gap-2.5">
          <div
            role="tooltip"
            className="pointer-events-none opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 px-3 py-1.5 rounded-lg bg-[#0A130E]/95 border border-dark-primary/45 shadow-xl backdrop-blur-md whitespace-nowrap"
          >
            <span className="font-headline text-label-sm font-semibold text-dark-primary">
              AI Formation Coach
              {knowledge && knowledge.totalExperiments > 0
                ? ` · ${knowledge.totalExperiments} Exp`
                : ''}
            </span>
          </div>

          <button
            type="button"
            onClick={openDrawer}
            aria-label="Open AI Formation Coach"
            title="AI Formation Coach"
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
              <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
                psychology
              </span>
              <span className="font-mono text-[7.5px] font-bold tracking-wider text-white leading-none">
                COACH
              </span>
            </span>
          </button>
        </div>
      )}

      {/* Slide-Over AI Formation Coach Workspace */}
      <aside
        aria-label="AI Formation Coach Workspace"
        aria-hidden={!isOpen}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`fixed inset-y-0 right-0 z-50 w-full sm:w-[490px] lg:w-[560px] liquid-glass-chrome border-l border-white/15 flex flex-col transform transition-transform duration-300 ease-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full pointer-events-none'
        }`}
      >
        {isDragging && (
          <div className="absolute inset-0 z-20 bg-[#04140B]/90 backdrop-blur-sm border-2 border-dashed border-dark-primary flex flex-col items-center justify-center gap-2 pointer-events-none">
            <span className="material-symbols-outlined text-4xl text-dark-primary" aria-hidden="true">
              upload_file
            </span>
            <span className="font-headline text-[15px] font-bold text-white">
              Drop eFHUB Player Cards, Pack Screenshots or Build JSON
            </span>
          </div>
        )}

        {/* Header */}
        <header className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full liquid-orb border border-dark-primary/50 flex items-center justify-center text-dark-primary shrink-0">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                psychology
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-headline text-[14.5px] font-bold text-white truncate">
                  AI Formation Coach
                </h2>
                <span className="px-1.5 py-0.2 rounded-full bg-dark-primary/15 border border-dark-primary/40 font-mono text-[8.5px] font-bold text-dark-primary shrink-0">
                  LAB MEMORY
                </span>
              </div>
              <p className="font-mono text-[10px] text-dark-on-surface-variant truncate">
                {formationContext.formationName} · {formationContext.teamTactics.teamPlaystyle}
                {knowledge
                  ? ` · ${knowledge.finalizedExperiments}/${knowledge.totalExperiments} Exp`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              className="px-2.5 py-1 rounded-full liquid-glass-well border border-white/15 hover:border-dark-primary/60 font-label text-[11px] text-white inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                add_comment
              </span>
              <span>New</span>
            </button>
            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Close AI Formation Coach"
              className="w-8 h-8 rounded-full liquid-glass-well border border-white/15 text-dark-on-surface-variant hover:text-white inline-flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </header>

        {/* Workspace Tab Bar */}
        <nav className="grid grid-cols-4 border-b border-white/10 px-3 shrink-0">
          {(
            [
              { id: 'chat', label: 'Coach Chat' },
              { id: 'knowledge', label: 'Knowledge' },
              { id: 'build', label: 'Build Lab' },
              { id: 'history', label: `History (${sessions.length})` },
            ] as const
          ).map((t) => {
            const active = activeView === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setView(t.id)}
                className={`py-2.5 font-label text-[11.5px] font-semibold border-b-2 transition-colors ${
                  active
                    ? 'border-dark-primary text-white'
                    : 'border-transparent text-dark-on-surface-variant hover:text-white'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </nav>

        {/* VIEW 1: CHAT */}
        {activeView === 'chat' && (
          <>
            <div className="flex-1 overflow-y-auto skills-scrollbar p-4 flex flex-col gap-3">
              {/* Focus Mode Chips */}
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: 'general', label: 'Auto' },
                    { id: 'formation_audit', label: 'Formation' },
                    { id: 'pack_eval', label: 'Pack Eval' },
                    { id: 'build_optimize', label: 'Build' },
                    { id: 'experiment_learnings', label: 'History' },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setMode(pill.id)}
                    className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] border transition-colors ${
                      mode === pill.id
                        ? 'liquid-pill-active border-transparent font-bold'
                        : 'liquid-glass-well border-white/10 text-dark-on-surface-variant hover:text-white'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              {messages.length === 0 && (
                <div className="flex flex-col gap-2.5">
                  <div className="liquid-glass-emerald rounded-lg p-3 font-body text-[12.5px] text-dark-on-surface leading-relaxed">
                    Connected to <strong className="text-white">{formationContext.formationName}</strong>, your{' '}
                    <strong className="text-dark-primary">
                      {knowledge?.totalExperiments ?? 0} experiment(s)
                    </strong>{' '}
                    ({knowledge?.totalMatchesLogged ?? 0} matches), and your saved Player DB. Drop up to{' '}
                    <strong>8 eFHUB screenshots</strong> (pack or build), or ask what move improves your squad most right now.
                  </div>

                  <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant px-0.5">
                    Suggested Coaching Prompts
                  </span>
                  <div className="flex flex-col gap-1.5">
                    {starterQuestions.map((q) => (
                      <button
                        key={q}
                        type="button"
                        disabled={sending}
                        onClick={() => void handleSend(q)}
                        className="w-full text-left px-3 py-2 rounded-lg liquid-glass border border-white/10 hover:border-dark-primary/50 font-body text-[12px] text-dark-on-surface flex items-center justify-between gap-2 transition-colors"
                      >
                        <span>{q}</span>
                        <span className="material-symbols-outlined text-[15px] text-dark-primary shrink-0" aria-hidden="true">
                          arrow_forward
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col gap-1.5 ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <span className="font-mono text-[9.5px] uppercase tracking-wider text-dark-on-surface-variant px-1">
                      {isUser
                        ? 'You'
                        : `AI Formation Coach${msg.provider === 'heuristic' ? ' · Offline Engine' : ''}`}
                    </span>

                    <div
                      className={`max-w-[96%] rounded-lg px-3.5 py-2.5 flex flex-col gap-2.5 ${
                        isUser
                          ? 'bg-dark-primary/18 border border-dark-primary/45 text-white'
                          : 'liquid-glass border border-white/10 text-dark-on-surface'
                      }`}
                    >
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {msg.attachments.map((att, i) => (
                            <span
                              key={`${att.name}-${i}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/35 border border-white/10 font-mono text-[9.5px] text-dark-primary"
                            >
                              {att.previewDataUrl && (
                                <img
                                  src={att.previewDataUrl}
                                  alt={att.name}
                                  className="w-5 h-5 rounded object-cover"
                                />
                              )}
                              <span className="max-w-[140px] truncate">{att.name}</span>
                            </span>
                          ))}
                        </div>
                      )}

                      {isUser ? (
                        <p className="font-body text-[12.5px] whitespace-pre-wrap">{msg.content}</p>
                      ) : (
                        <>
                          {msg.structuredPayload?.playerEvaluations &&
                            msg.structuredPayload.playerEvaluations.length > 0 && (
                              <PlayerComparisonCards
                                evaluations={msg.structuredPayload.playerEvaluations}
                              />
                            )}

                          {msg.structuredPayload?.buildReport && (
                            <BuildComparisonCard report={msg.structuredPayload.buildReport} />
                          )}

                          <MarkdownReportRenderer content={msg.content} />

                          {msg.structuredPayload?.missingEfhubPlayers &&
                            msg.structuredPayload.missingEfhubPlayers.length > 0 && (
                              <div className="rounded border border-amber-400/35 bg-amber-400/10 px-2.5 py-1.5 font-mono text-[10px] text-amber-200">
                                Missing verified eFHUB attributes for:{' '}
                                {msg.structuredPayload.missingEfhubPlayers.join(', ')}. Attach screenshots or add stats in Player DB for full attribute scoring.
                              </div>
                            )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div className="liquid-glass rounded-lg px-3.5 py-2.5 font-mono text-[11px] text-dark-primary flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-dark-primary animate-pulse" aria-hidden="true" />
                  <span>Analyzing squad, experiment memory &amp; eFHUB data…</span>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-lg border border-rose-400/50 bg-rose-950/30 px-3 py-2 font-body text-[12px] text-rose-200">
                  {errorMsg}
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Composer */}
            <footer className="p-3 border-t border-white/10 shrink-0 flex flex-col gap-2">
              {pendingAttachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {pendingAttachments.map((att) => (
                    <span
                      key={att.id}
                      className="inline-flex items-center gap-1.5 pl-2 pr-1 py-0.5 rounded-full bg-dark-primary/15 border border-dark-primary/40 font-mono text-[10px] text-white"
                    >
                      {att.meta.previewDataUrl && (
                        <img
                          src={att.meta.previewDataUrl}
                          alt={att.meta.name}
                          className="w-4 h-4 rounded object-cover"
                        />
                      )}
                      <span className="max-w-[130px] truncate">{att.meta.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAttachments((prev) => prev.filter((x) => x.id !== att.id))
                        }
                        aria-label={`Remove ${att.meta.name}`}
                        className="w-4 h-4 rounded-full hover:bg-white/15 inline-flex items-center justify-center"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-end gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,.pdf,.json,.csv,.txt,.md"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach up to 8 eFHUB screenshots, pack images or JSON"
                  aria-label="Attach files"
                  className="w-10 h-10 rounded-lg liquid-glass-well border border-white/15 hover:border-dark-primary/60 text-dark-primary inline-flex items-center justify-center shrink-0"
                >
                  <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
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
                  placeholder="Ask about your formation, paste/drop pack screenshots, or optimize a build…"
                  className="flex-1 resize-none liquid-glass-well border border-white/15 focus:border-dark-primary rounded-lg px-3 py-2 font-body text-[12.5px] text-white focus:ring-0 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={sending || (!draft.trim() && pendingAttachments.length === 0)}
                  onClick={() => void handleSend()}
                  className="h-10 px-3.5 rounded-lg liquid-pill-active font-label text-[12px] font-bold disabled:opacity-40 shrink-0"
                >
                  Send
                </button>
              </div>
              <span className="font-mono text-[9.5px] text-dark-on-surface-variant">
                Attach / Paste up to 8 images · Real PitchLab DB &amp; experiments · No scraping
              </span>
            </footer>
          </>
        )}

        {/* VIEW 2: PERSISTENT KNOWLEDGE */}
        {activeView === 'knowledge' && (
          <div className="flex-1 overflow-y-auto skills-scrollbar p-4 flex flex-col gap-3">
            <div className="grid grid-cols-4 gap-2 font-mono text-center">
              <div className="liquid-glass-well rounded-lg border border-white/10 p-2">
                <span className="block text-[16px] font-bold text-white tabular-nums">
                  {knowledge?.totalExperiments ?? 0}
                </span>
                <span className="block text-[8.5px] text-dark-on-surface-variant uppercase">Exp</span>
              </div>
              <div className="liquid-glass-well rounded-lg border border-white/10 p-2">
                <span className="block text-[16px] font-bold text-dark-primary tabular-nums">
                  {knowledge?.finalizedExperiments ?? 0}
                </span>
                <span className="block text-[8.5px] text-dark-on-surface-variant uppercase">10/10</span>
              </div>
              <div className="liquid-glass-well rounded-lg border border-white/10 p-2">
                <span className="block text-[16px] font-bold text-sky-300 tabular-nums">
                  {knowledge?.totalMatchesLogged ?? 0}
                </span>
                <span className="block text-[8.5px] text-dark-on-surface-variant uppercase">Matches</span>
              </div>
              <div className="liquid-glass-well rounded-lg border border-white/10 p-2">
                <span className="block text-[16px] font-bold text-amber-300 tabular-nums">
                  {knowledge?.totalScreenshots ?? 0}
                </span>
                <span className="block text-[8.5px] text-dark-on-surface-variant uppercase">Screens</span>
              </div>
            </div>

            {knowledge && knowledge.priorityUpgradePositions.length > 0 && (
              <section className="flex flex-col gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
                  Priority Upgrade Positions
                </span>
                {knowledge.priorityUpgradePositions.map((u) => (
                  <div
                    key={u.code}
                    className={`rounded-lg border p-2.5 flex flex-col gap-1 ${
                      u.severity === 'high'
                        ? 'border-rose-400/50 bg-rose-950/20'
                        : 'border-amber-400/45 bg-amber-950/15'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-headline text-[12.5px] font-bold text-white">
                        {u.code}
                      </span>
                      <span className="font-mono text-[9px] uppercase font-bold text-amber-300">
                        {u.severity} priority
                      </span>
                    </div>
                    <p className="font-body text-[11px] text-dark-on-surface">{u.reason}</p>
                    <span className="font-mono text-[9.5px] text-dark-primary">
                      Target Playstyles: {u.recommendedPlaystyles.join(' · ')}
                    </span>
                  </div>
                ))}
              </section>
            )}

            <section className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
                Learned Patterns (Confirmed vs Experimental)
              </span>
              {knowledge && knowledge.patterns.length > 0 ? (
                knowledge.patterns.map((p) => (
                  <div
                    key={p.id}
                    className="liquid-glass rounded-lg border border-white/10 p-2.5 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-headline text-[12px] font-bold text-white">
                        {p.title}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 rounded font-mono text-[8.5px] font-bold uppercase shrink-0 ${
                          p.evidenceLevel === 'confirmed'
                            ? 'bg-dark-primary/15 text-dark-primary border border-dark-primary/40'
                            : 'bg-amber-400/15 text-amber-300 border border-amber-400/40'
                        }`}
                      >
                        {p.evidenceLevel}
                      </span>
                    </div>
                    <p className="font-body text-[11px] text-dark-on-surface-variant leading-snug">
                      {p.detail}
                    </p>
                  </div>
                ))
              ) : (
                <p className="font-body text-[12px] text-dark-on-surface-variant">
                  No logged experiments yet — complete matches in Experiments so AI Formation Coach learns your patterns.
                </p>
              )}
            </section>

            {knowledge && knowledge.missingDataNotes.length > 0 && (
              <div className="rounded-lg border border-amber-400/35 bg-amber-400/10 p-2.5 flex flex-col gap-1">
                <span className="font-mono text-[9.5px] uppercase font-bold text-amber-300">
                  Data Gaps &amp; Transparency
                </span>
                {knowledge.missingDataNotes.map((note, idx) => (
                  <p key={idx} className="font-body text-[11px] text-amber-100/90">
                    • {note}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* VIEW 3: INTERACTIVE BUILD LAB */}
        {activeView === 'build' && (
          <div className="flex-1 overflow-y-auto skills-scrollbar p-4 flex flex-col gap-3">
            <div className="liquid-glass rounded-lg border border-white/10 p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="font-headline text-[13px] font-bold text-white">
                  Progression Build Optimizer
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full border font-mono text-[10px] font-bold tabular-nums ${
                    liveBuildOver
                      ? 'bg-rose-500/20 border-rose-400 text-rose-300'
                      : 'bg-dark-primary/15 border-dark-primary/50 text-dark-primary'
                  }`}
                >
                  {liveBuildPointsUsed} / {buildBudget} pts
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="font-mono text-[9.5px] text-dark-on-surface-variant uppercase">
                    Player Name
                  </span>
                  <input
                    type="text"
                    value={buildPlayerName}
                    onChange={(e) => setBuildPlayerName(e.target.value)}
                    placeholder="e.g. Aguero / Kanté"
                    className="liquid-glass-well border border-white/10 rounded-lg px-2.5 py-1.5 font-body text-[12px] text-white"
                  />
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="flex flex-col gap-1">
                    <span className="font-mono text-[9.5px] text-dark-on-surface-variant uppercase">
                      Pos
                    </span>
                    <select
                      value={buildPosition}
                      onChange={(e) => setBuildPosition(e.target.value)}
                      className="bg-[#0B120E] border border-white/15 rounded-lg px-1.5 py-1.5 font-mono text-[11.5px] text-white"
                    >
                      {EFOOTBALL_POSITIONS.map((pos) => (
                        <option key={pos} value={pos}>
                          {pos}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-mono text-[9.5px] text-dark-on-surface-variant uppercase">
                      Budget
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      value={buildBudget}
                      onChange={(e) =>
                        setBuildBudget(Math.max(0, Math.min(200, Math.round(Number(e.target.value) || 0))))
                      }
                      className="liquid-glass-well border border-white/10 rounded-lg px-2 py-1.5 font-mono text-[11.5px] text-white tabular-nums"
                    />
                  </label>
                </div>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-mono text-[9.5px] text-dark-on-surface-variant uppercase">
                  Playstyle
                </span>
                <select
                  value={buildPlaystyle}
                  onChange={(e) => setBuildPlaystyle(e.target.value)}
                  className="bg-[#0B120E] border border-white/15 rounded-lg px-2.5 py-1.5 font-body text-[12px] text-white"
                >
                  {PLAYER_ATTACKING_PLAYSTYLES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>

              {/* Category Steppers (exact 4-level band cost shown per row!) */}
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {PROG_CATEGORIES.filter((c) => (isGkBuild ? c.gkOnly || c.key === 'aerial' : !c.gkOnly)).map(
                  (cat) => {
                    const lvl = buildAlloc[cat.key] ?? 0;
                    const cost = calcLevelCost(lvl);
                    return (
                      <div
                        key={cat.key}
                        className="rounded-lg bg-black/30 border border-white/10 px-2 py-1.5 flex items-center justify-between gap-1.5 font-mono text-[10.5px]"
                      >
                        <div className="min-w-0">
                          <span className="text-white font-semibold block truncate">
                            {cat.short}
                          </span>
                          <span className="text-[9px] text-dark-on-surface-variant">
                            {cost}p
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setBuildAlloc((prev) => ({
                                ...prev,
                                [cat.key]: Math.max(0, (prev[cat.key] ?? 0) - 1),
                              }))
                            }
                            className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 text-white"
                          >
                            -
                          </button>
                          <span
                            className={`w-5 text-center font-bold tabular-nums ${
                              lvl >= 13 ? 'text-amber-300' : 'text-dark-primary'
                            }`}
                          >
                            {lvl}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setBuildAlloc((prev) => ({
                                ...prev,
                                [cat.key]: Math.min(20, (prev[cat.key] ?? 0) + 1),
                              }))
                            }
                            className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 text-white"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  }
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={validatingBuild}
                  onClick={() => void handleValidateBuild()}
                  className="py-2 rounded-lg liquid-glass-emerald border font-label text-[11.5px] font-bold text-dark-primary hover:brightness-110"
                >
                  {validatingBuild ? 'Validating…' : 'Validate & Optimize'}
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() =>
                    void handleSend(
                      `Analyze and optimize this ${buildPosition} build for ${
                        buildPlayerName.trim() || 'my player'
                      } (${buildPlaystyle}) against my ${formationContext.formationName} and experiment history.`,
                      {
                        modeOverride: 'build_optimize',
                        buildInput: {
                          playerName: buildPlayerName.trim() || undefined,
                          position: buildPosition,
                          playstyle: buildPlaystyle,
                          budget: buildBudget,
                          allocation: buildAlloc,
                        },
                      }
                    )
                  }
                  className="py-2 rounded-lg liquid-pill-active font-label text-[11.5px] font-bold"
                >
                  Ask AI Coach →
                </button>
              </div>
              <span className="font-mono text-[9px] text-dark-on-surface-variant">
                4-level band math: L1–4 = 1pt · L5–8 = 2pt · L9–12 = 3pt · L13–16 = 4pt
              </span>
            </div>

            {buildReport && <BuildComparisonCard report={buildReport} />}
          </div>
        )}

        {/* VIEW 4: PREVIOUS CONVERSATIONS */}
        {activeView === 'history' && (
          <div className="flex-1 overflow-y-auto skills-scrollbar p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between mb-1">
              <span className="font-headline text-[13px] font-bold text-white">
                Saved Coaching Sessions
              </span>
              <button
                type="button"
                onClick={handleNewChat}
                className="px-2.5 py-1 rounded-full liquid-pill-active font-label text-[10.5px] font-bold"
              >
                + New Chat
              </button>
            </div>

            {loadingSessions && sessions.length === 0 ? (
              <p className="py-8 text-center font-body text-[12px] text-dark-on-surface-variant">
                Loading conversations…
              </p>
            ) : sessions.length === 0 ? (
              <div className="liquid-glass rounded-lg p-6 text-center font-body text-[12px] text-dark-on-surface-variant">
                No previous AI Formation Coach chats yet. Start one in Coach Chat!
              </div>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className={`rounded-lg border p-3 flex items-start justify-between gap-2 ${
                    s.id === activeSessionId
                      ? 'liquid-glass-emerald border-dark-primary/50'
                      : 'liquid-glass border-white/10 hover:border-white/25'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void handleSelectSession(s)}
                    className="flex-1 min-w-0 text-left flex flex-col gap-0.5"
                  >
                    <span className="font-headline text-[12.5px] font-semibold text-white truncate">
                      {s.title}
                    </span>
                    <span className="font-body text-[11px] text-dark-on-surface-variant truncate">
                      {s.lastMessagePreview}
                    </span>
                    <span className="font-mono text-[9.5px] text-dark-primary">
                      {s.formationName} · {s.messageCount} msgs · {formatTime(s.updatedAt)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSession(s.id)}
                    aria-label={`Delete ${s.title}`}
                    className="w-7 h-7 rounded-full liquid-glass-well border border-white/10 text-dark-on-surface-variant hover:text-rose-300 inline-flex items-center justify-center shrink-0"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      delete_outline
                    </span>
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </aside>
    </>
  );
}
