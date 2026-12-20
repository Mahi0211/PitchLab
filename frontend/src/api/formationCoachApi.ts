import type {
  BenchPlayerSlot,
  BuildOptimizationResult,
  CandidatePlayerProfile,
  FormationCoachChatResponse,
  FormationCoachMessage,
  FormationCoachMode,
  FormationCoachSessionRecord,
  FormationCoachSessionSummary,
  PersistentGameplayKnowledge,
  PlayerProgressionData,
  PlayerSlot,
  TeamTacticsConfig,
} from '../types/formation';
import { API_BASE, requestJson } from './http';

export interface LiveFormationPayload {
  formationKey: string;
  formationName: string;
  players: PlayerSlot[];
  bench: BenchPlayerSlot[];
  fluidFormationEnabled: boolean;
  teamTactics: TeamTacticsConfig;
}

export interface BuildSubmissionInput {
  playerName?: string;
  position: string;
  playstyle?: string;
  budget?: number;
  allocation: PlayerProgressionData['allocation'];
  baseAttributes?: Record<string, number>;
}

export async function fetchFormationCoachKnowledge(
  formationKey?: string
): Promise<PersistentGameplayKnowledge> {
  const qs = formationKey ? `?formationKey=${encodeURIComponent(formationKey)}` : '';
  const data = await requestJson<{ knowledge: PersistentGameplayKnowledge }>(
    `/formation-coach/knowledge${qs}`
  );
  return data.knowledge;
}

export async function fetchFormationCoachSessions(): Promise<{
  sessions: FormationCoachSessionSummary[];
  latestSession: FormationCoachSessionRecord | null;
}> {
  return requestJson<{
    sessions: FormationCoachSessionSummary[];
    latestSession: FormationCoachSessionRecord | null;
  }>('/formation-coach/sessions');
}

export async function fetchFormationCoachSession(
  sessionId: string
): Promise<FormationCoachSessionRecord> {
  const data = await requestJson<{ session: FormationCoachSessionRecord }>(
    `/formation-coach/sessions/${encodeURIComponent(sessionId)}`
  );
  return data.session;
}

export async function renameFormationCoachSession(
  sessionId: string,
  title: string
): Promise<FormationCoachSessionSummary> {
  const data = await requestJson<{ session: FormationCoachSessionSummary }>(
    `/formation-coach/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    }
  );
  return data.session;
}

export async function deleteFormationCoachSession(sessionId: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(
    `/formation-coach/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: 'DELETE',
    }
  );
}

export async function validateFormationCoachBuild(
  payload: BuildSubmissionInput & { formationContext?: LiveFormationPayload }
): Promise<BuildOptimizationResult> {
  const data = await requestJson<{ buildReport: BuildOptimizationResult }>(
    '/formation-coach/validate-build',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return data.buildReport;
}

export async function extractEfhubFromFiles(
  files: File[]
): Promise<{ players: CandidatePlayerProfile[]; warning?: string }> {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file, file.name);
  }
  const response = await fetch(`${API_BASE}/formation-coach/extract-efhub`, {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) {
    const errBody = await response.json().catch(() => ({ error: 'Extraction failed' }));
    throw new Error(errBody.error || `API ${response.status}`);
  }
  return (await response.json()) as { players: CandidatePlayerProfile[]; warning?: string };
}

export async function sendFormationCoachMessage(payload: {
  message: string;
  mode?: FormationCoachMode;
  sessionId?: string;
  sessionTitle?: string;
  history?: FormationCoachMessage[];
  formationContext: LiveFormationPayload;
  candidatePlayers?: CandidatePlayerProfile[];
  buildInput?: BuildSubmissionInput;
  files?: File[];
  attachmentPreviews?: Record<string, string>;
}): Promise<FormationCoachChatResponse> {
  if (payload.files && payload.files.length > 0) {
    const formData = new FormData();
    formData.append('message', payload.message);
    if (payload.mode) formData.append('mode', payload.mode);
    if (payload.sessionId) formData.append('sessionId', payload.sessionId);
    if (payload.sessionTitle) formData.append('sessionTitle', payload.sessionTitle);
    formData.append('formationContext', JSON.stringify(payload.formationContext));
    if (payload.history && payload.history.length > 0) {
      formData.append('history', JSON.stringify(payload.history));
    }
    if (payload.candidatePlayers && payload.candidatePlayers.length > 0) {
      formData.append('candidatePlayers', JSON.stringify(payload.candidatePlayers));
    }
    if (payload.buildInput) {
      formData.append('buildInput', JSON.stringify(payload.buildInput));
    }
    if (payload.attachmentPreviews && Object.keys(payload.attachmentPreviews).length > 0) {
      formData.append('attachmentPreviews', JSON.stringify(payload.attachmentPreviews));
    }
    for (const file of payload.files) {
      formData.append('files', file, file.name);
    }
    const response = await fetch(`${API_BASE}/formation-coach/chat`, {
      method: 'POST',
      body: formData,
    });
    if (!response.ok) {
      const errBody = await response.json().catch(() => ({ error: 'AI Formation Coach failed' }));
      throw new Error(errBody.error || `API ${response.status}`);
    }
    return (await response.json()) as FormationCoachChatResponse;
  }

  return requestJson<FormationCoachChatResponse>('/formation-coach/chat', {
    method: 'POST',
    body: JSON.stringify({
      message: payload.message,
      mode: payload.mode,
      sessionId: payload.sessionId,
      sessionTitle: payload.sessionTitle,
      history: payload.history,
      formationContext: payload.formationContext,
      candidatePlayers: payload.candidatePlayers,
      buildInput: payload.buildInput,
    }),
  });
}
