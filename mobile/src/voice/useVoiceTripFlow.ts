/** Hold to talk: record, transcribe, understand, route, narrate. Closing the sheet cancels all of it. */
import { useRef, useState } from 'react';
import { api, getBaseUrl, messageOf } from '../api/client';
import type { Baseline, Interpretation, Narration, Place } from '../api/types';
import { useSession } from '../providers/SessionProvider';
import { between } from '../lib/travel';
import { speak, stopSpeaking, useRecorder } from './audio';

export const STAGES = {
  listening: 'Listening',
  transcribing: 'Understanding your words',
  understanding: 'Finding the place',
  routing: 'Comparing your options',
  speaking: 'Telling you the plan',
} as const;
export type Stage = keyof typeof STAGES;
const ORDER = Object.keys(STAGES) as Stage[];

export interface VoiceTrip {
  baseline: Baseline;
  origin: Place;
  destination: Place;
  narration?: { script: string; url: string | null };
}

interface Progress {
  at: number;
  failed: boolean;
  transcript?: string;
  interpretation?: Interpretation;
  clarification?: string;
  error?: string;
}
const IDLE: Progress = { at: -1, failed: false };

export function useVoiceTripFlow(deviceLocation: Place | null) {
  const recorder = useRecorder();
  const { userId, speakAloud } = useSession();
  const [progress, setProgress] = useState<Progress>(IDLE);
  const run = useRef(0);

  function cancel() {
    run.current += 1;
    stopSpeaking();
    void recorder.stop().catch(() => undefined);
    setProgress(IDLE);
  }

  async function beginListening() {
    cancel();
    setProgress({ at: 0, failed: false });
    try {
      await recorder.start();
    } catch (failure) {
      setProgress({ at: 0, failed: true, error: messageOf(failure) });
    }
  }

  /** Resolves to a planned trip, or null if it failed, needs clarification, or was cancelled. */
  async function finish(): Promise<VoiceTrip | null> {
    const mine = run.current;
    const cancelled = () => mine !== run.current;
    const update = (patch: Partial<Progress>) => !cancelled() && setProgress((p) => ({ ...p, ...patch }));
    const step = (stage: Stage) => update({ at: ORDER.indexOf(stage) });
    try {
      const uri = await recorder.stop();
      if (!uri) throw new Error('Hold the button while you speak.');
      if (!userId) throw new Error('Still starting up. Try again in a moment.');

      step('transcribing');
      const { transcript } = await api.transcribe(uri);
      if (cancelled()) return null;
      update({ transcript });

      step('understanding');
      const heard = await api.interpret({
        transcript,
        ...(deviceLocation && { device_lon: deviceLocation.lon, device_lat: deviceLocation.lat }),
      });
      if (cancelled()) return null;
      update({ interpretation: heard });
      const { origin, destination, stated_priority: priority } = heard;
      if (heard.clarification || !origin || !destination) {
        const question = heard.clarification ?? 'I didn\'t catch where you want to go. Try "take me to Anna Nagar".';
        update({ failed: true, clarification: question });
        speak(question);
        return null;
      }

      step('routing');
      const baseline = await api.baseline({
        ...between(origin, destination),
        user_id: userId,
        ...(priority && { stated_priority: priority }),
      });
      if (cancelled()) return null;

      step('speaking');
      // Narration is a bonus: its failure never fails the trip.
      const narration: Narration | null = await api
        .narrate({ trip_id: baseline.trip_id, destination_label: destination.label, ...(priority && { spoken_priority: priority }) })
        .catch(() => null);
      if (cancelled()) return null;
      const spoken = narration
        ? { script: narration.script, url: narration.speech_url && `${getBaseUrl()}${narration.speech_url}` }
        : undefined;
      if (spoken && speakAloud) speak(spoken.script, spoken.url);
      setProgress(IDLE);
      return { baseline, origin, destination, narration: spoken };
    } catch (failure) {
      update({ failed: true, error: messageOf(failure) });
      return null;
    }
  }

  const statusOf = (stage: Stage) => {
    const index = ORDER.indexOf(stage);
    if (index < progress.at) return 'done';
    if (index > progress.at) return 'pending';
    return progress.failed ? 'failed' : 'active';
  };

  return { ...progress, recorder, statusOf, beginListening, finish, cancel };
}
export type VoiceFlow = ReturnType<typeof useVoiceTripFlow>;
