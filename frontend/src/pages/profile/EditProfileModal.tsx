/** Mounted only while open, so a cancelled edit leaves nothing behind. */
import { useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import type { TravelMode } from '@/api/types';
import { useProfile } from '@/auth/useAuth';
import { ErrorNote } from '@/components/Primitives';
import { cn, MODE_IDS, MODES } from '@/lib/modes';
import { useSaveProfile } from '@/hooks/useSaveProfile';

const FIELDS = [
  ['name', 'Full Name', 'Your name'],
  ['location', 'City / Primary Region', 'Where you usually travel'],
  ['personality_tag', 'Commuter Tagline', 'A line about how you travel'],
] as const;

export function EditProfile({ onClose }: { onClose: () => void }) {
  const { user } = useProfile();
  const save = useSaveProfile();
  const [form, setForm] = useState({ name: user.name, location: user.location, personality_tag: user.personality_tag });
  const [modes, setModes] = useState(user.preferred_modes);
  const toggle = (id: TravelMode) => setModes(modes.includes(id) ? modes.filter((m) => m !== id) : [...modes, id]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Edit your profile" className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto p-4">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-xl" onClick={onClose} />
      <form
        className="relative flex w-full max-w-lg flex-col gap-5 rounded-[28px] border border-white/20 bg-[#0c140c]/95 p-6 shadow-2xl"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ ...form, preferred_modes: modes.length ? modes : ['car', 'two_wheeler', 'cycling'] }, { onSuccess: onClose });
        }}
      >
        <div className="flex items-start justify-between">
          <h2 className="text-xl font-extrabold text-white">Edit Your Profile</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="cursor-pointer text-white/70"><X className="h-4 w-4" /></button>
        </div>
        {FIELDS.map(([key, label, placeholder]) => (
          <label key={key} className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wider text-white/70">
            {label}
            <input
              required={key === 'name'}
              maxLength={100}
              value={form[key]}
              placeholder={placeholder}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-normal normal-case text-white focus:border-[#8EE074]/60 focus:outline-none"
            />
          </label>
        ))}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-white/70">Preferred Mobility Channels</legend>
          <div className="grid grid-cols-2 gap-2">
            {MODE_IDS.map((id) => (
              <button key={id} type="button" aria-pressed={modes.includes(id)} onClick={() => toggle(id)} className={cn('flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 text-xs font-bold text-white', modes.includes(id) ? 'border-[#8EE074]/60 bg-[#4D7C3E]/50' : 'border-white/10 bg-white/5')}>
                <span className="text-xl">{MODES[id].emoji}</span> {MODES[id].label}
              </button>
            ))}
          </div>
        </fieldset>
        {save.error && <ErrorNote error={save.error} />}
        <div className="flex justify-end gap-3 border-t border-white/10 pt-4">
          <button type="button" onClick={onClose} className="cursor-pointer px-5 py-2.5 text-sm font-semibold text-white/70">Cancel</button>
          <button type="submit" disabled={save.isPending || !form.name.trim()} className="flex cursor-pointer items-center gap-2 rounded-xl bg-[#8EE074] px-6 py-2.5 text-sm font-extrabold text-black disabled:opacity-50">
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Save Profile Changes
          </button>
        </div>
      </form>
    </div>
  );
}
