import { useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AudioLines, Loader2, Volume2 } from 'lucide-react';
import { api } from '@/api/client';
import { cn } from '@/lib/modes';

// --- spoken narration: one shared player, so two clips never overlap -----------------------------

type Playback = { text: string; status: 'idle' | 'loading' | 'playing' | 'error' };
let playback: Playback = { text: '', status: 'idle' };
const listeners = new Set<() => void>();
const clips = new Map<string, string>();
let audio: HTMLAudioElement | undefined;

function publish(next: Playback) {
  playback = next;
  listeners.forEach((listener) => listener());
}

async function toggle(text: string) {
  if (!audio) {
    audio = new Audio();
    audio.onended = () => publish({ text: '', status: 'idle' });
  }
  audio.pause();
  if (playback.text === text && playback.status === 'playing') return publish({ text: '', status: 'idle' });
  publish({ text, status: 'loading' });
  try {
    let url = clips.get(text);
    if (!url) clips.set(text, (url = URL.createObjectURL(await api.speech(text))));
    if (playback.text !== text) return; // another clip was requested meanwhile
    audio.src = url;
    await audio.play();
    publish({ text, status: 'playing' });
  } catch {
    if (playback.text === text) publish({ text, status: 'error' });
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function SpeakButton({ text }: { text: string }) {
  const speech = useQuery({ queryKey: ['speech'], queryFn: api.speechStatus, staleTime: 300_000, retry: false });
  const current = useSyncExternalStore(subscribe, () => playback);
  if (!speech.data?.enabled || !text) return null;
  const status = current.text === text ? current.status : 'idle';
  const Icon = status === 'loading' ? Loader2 : status === 'playing' ? AudioLines : Volume2;
  return (
    <button
      type="button"
      onClick={() => void toggle(text)}
      disabled={status === 'loading'}
      className={cn(
        'inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
        status === 'playing' ? 'border-[#8EE074]/60 bg-[#8EE074]/15 text-[#8EE074]'
        : status === 'error' ? 'border-amber-400/40 bg-amber-400/10 text-amber-200'
        : 'border-white/20 bg-white/5 text-white/70 hover:text-white',
      )}
    >
      <Icon className={cn('h-3 w-3', status === 'loading' && 'animate-spin')} />
      {{ idle: 'Listen', loading: 'Loading', playing: 'Stop', error: 'Retry' }[status]}
    </button>
  );
}
