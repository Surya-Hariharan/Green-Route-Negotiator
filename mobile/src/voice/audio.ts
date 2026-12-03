/** Speech playback (one shared speaker) and hold-to-talk recording. */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  createAudioPlayer,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  type AudioPlayer,
} from 'expo-audio';
import * as Speech from 'expo-speech';

const PLAYBACK_START_MS = 5000;
const MIN_RECORDING_MS = 400;
const METER_FLOOR_DB = -50;

// --- speaker -----------------------------------------------------------------------------------

let speaking = false;
let generation = 0;
let player: AudioPlayer | null = null;
const listeners = new Set<() => void>();

function setSpeaking(next: boolean) {
  speaking = next;
  listeners.forEach((listener) => listener());
}

function release() {
  player?.remove();
  player = null;
}

export function stopSpeaking() {
  generation += 1;
  void Speech.stop();
  release();
  setSpeaking(false);
}

/** Plays the server's audio, falling back to the device voice if it is missing or never starts. */
export function speak(script: string, url?: string | null) {
  stopSpeaking();
  const mine = generation;
  const done = () => {
    if (mine === generation) setSpeaking(false);
  };
  const onDevice = () => {
    release();
    Speech.speak(script, { rate: 0.95, onDone: done, onStopped: done, onError: done });
  };
  setSpeaking(true);
  if (!url) return onDevice();
  try {
    let started = false;
    player = createAudioPlayer({ uri: url });
    player.addListener('playbackStatusUpdate', (status) => {
      started ||= status.playing;
      if (status.didJustFinish && mine === generation) {
        release();
        done();
      }
    });
    player.play();
    setTimeout(() => !started && mine === generation && onDevice(), PLAYBACK_START_MS);
  } catch {
    onDevice();
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useSpeaking = () => useSyncExternalStore(subscribe, () => speaking);

// --- recorder ----------------------------------------------------------------------------------

export function useRecorder() {
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const [isRecording, setRecording] = useState(false);
  const [metering, setMetering] = useState(0);
  const [permissionDenied, setDenied] = useState(false);
  // The press currently held. Release clears it, so a start still in progress knows to give up.
  const press = useRef<{ startedAt: number | null } | null>(null);

  useEffect(() => {
    if (!isRecording) return setMetering(0);
    const timer = setInterval(() => {
      const db = recorder.getStatus().metering ?? METER_FLOOR_DB;
      setMetering(Math.min(1, Math.max(0, (db - METER_FLOOR_DB) / -METER_FLOOR_DB)));
    }, 100);
    return () => clearInterval(timer);
  }, [isRecording, recorder]);

  /** The microphone permission is requested on first use, not at launch. */
  const start = useCallback(async () => {
    const mine = { startedAt: null as number | null };
    press.current = mine;
    const { granted } = await requestRecordingPermissionsAsync();
    setDenied(!granted);
    if (!granted || press.current !== mine) return;
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    if (press.current !== mine) return;
    recorder.record();
    mine.startedAt = Date.now();
    setRecording(true);
  }, [recorder]);

  /** The recording's file uri, or null if there was nothing usable. */
  const stop = useCallback(async (): Promise<string | null> => {
    const held = press.current;
    press.current = null;
    if (!held?.startedAt) return null;
    setRecording(false);
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    return Date.now() - held.startedAt < MIN_RECORDING_MS ? null : recorder.uri;
  }, [recorder]);

  return { isRecording, metering, permissionDenied, start, stop };
}
