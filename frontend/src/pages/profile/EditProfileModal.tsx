/** Mounted only while open, so a cancelled edit leaves nothing behind. */
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Check, Loader2, Trash2, X } from 'lucide-react';
import { api } from '@/api/client';
import type { TravelMode } from '@/api/types';
import { useAuth, useProfile } from '@/auth/useAuth';
import { ErrorNote } from '@/components/Primitives';
import { SelectDropdown } from '@/components/SelectDropdown';
import { useSaveProfile } from '@/hooks/useSaveProfile';
import { cn, MODE_IDS, MODES } from '@/lib/modes';
import { PHONE_CODES, stripPhoneCode } from '@/lib/phone';

const EXTRA_FIELDS = [
  ['location', 'City / Primary Region', 'Where you usually travel'],
  ['personality_tag', 'Commuter Tagline', 'A line about how you travel'],
] as const;

export function EditProfile({ onClose }: { onClose: () => void }) {
  const { signOut } = useAuth();
  const { user } = useProfile();
  const save = useSaveProfile();
  const remove = useMutation({ mutationFn: api.deleteMe, onSuccess: signOut });

  const [fallbackFirst = '', ...rest] = user.name.trim().split(/\s+/);
  const fallbackLast = rest.join(' ');

  const initialCode = user.phone_code || '+91';
  const initialPhone = stripPhoneCode(user.phone, initialCode);
  const signsInByPhone = !user.email;

  const [form, setForm] = useState({
    first_name: user.first_name || fallbackFirst,
    last_name: user.last_name || fallbackLast,
    phone_code: initialCode,
    phone: initialPhone,
    location: user.location,
    personality_tag: user.personality_tag,
  });
  const [modes, setModes] = useState(user.preferred_modes);
  const toggle = (id: TravelMode) => setModes(modes.includes(id) ? modes.filter((m) => m !== id) : [...modes, id]);

  const fullName = `${form.first_name} ${form.last_name}`.trim();

  return (
    <div role="dialog" aria-modal="true" aria-label="Edit your profile" className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto p-4">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-xl" onClick={onClose} />
      <form
        className="relative flex w-full max-w-lg flex-col gap-3.5 rounded-[20px] border border-white/20 bg-[#0c140c]/95 p-5 shadow-2xl sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          // Sent only when edited, so saving other details never rewrites the stored number. '' removes it.
          const edited = form.phone !== initialPhone || form.phone_code !== initialCode;
          const trimmedPhone = form.phone.trim();
          const phone = !trimmedPhone || trimmedPhone.startsWith('+') ? trimmedPhone : `${form.phone_code}${trimmedPhone}`;
          save.mutate(
            {
              first_name: form.first_name.trim(),
              last_name: form.last_name.trim(),
              name: fullName,
              phone_code: form.phone_code,
              ...(edited ? { phone } : {}),
              location: form.location,
              personality_tag: form.personality_tag,
              preferred_modes: modes.length ? modes : ['car', 'two_wheeler', 'cycling'],
            },
            { onSuccess: onClose },
          );
        }}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="text-lg font-extrabold text-white">Edit Profile &amp; Preferences</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="cursor-pointer text-white/70 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1 text-[11px] font-bold uppercase tracking-wider text-white/70">
            First Name
            <input
              required
              maxLength={60}
              value={form.first_name}
              placeholder="First name"
              onChange={(e) => setForm({ ...form, first_name: e.target.value })}
              className="surface-input h-9.5 rounded-[10px] px-3 text-sm font-normal normal-case text-white focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-bold uppercase tracking-wider text-white/70">
            Last Name
            <input
              maxLength={60}
              value={form.last_name}
              placeholder="Last name"
              onChange={(e) => setForm({ ...form, last_name: e.target.value })}
              className="surface-input h-9.5 rounded-[10px] px-3 text-sm font-normal normal-case text-white focus:outline-none"
            />
          </label>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-white/70">Phone Number</span>
          <div className="grid grid-cols-[112px_1fr] gap-2">
            <div className="surface-input flex h-9.5 items-center rounded-[10px] px-2.5">
              <SelectDropdown
                ariaLabel="Country phone code"
                value={form.phone_code}
                onChange={(phone_code) => !signsInByPhone && setForm({ ...form, phone_code })}
                options={PHONE_CODES}
              />
            </div>
            <input
              type="tel"
              aria-label="Phone Number"
              maxLength={24}
              readOnly={signsInByPhone}
              value={form.phone}
              placeholder="98765 43210"
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="surface-input h-9.5 rounded-[10px] px-3 text-sm font-normal text-white focus:outline-none"
            />
          </div>
          {signsInByPhone && <p className="text-[11px] text-white/55">You sign in with this number, so it cannot be changed yet.</p>}
        </div>

        {EXTRA_FIELDS.map(([key, label, placeholder]) => (
          <label key={key} className="flex flex-col gap-1 text-[11px] font-bold uppercase tracking-wider text-white/70">
            {label}
            <input
              maxLength={100}
              value={form[key]}
              placeholder={placeholder}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              className="surface-input h-9.5 rounded-[10px] px-3 text-sm font-normal normal-case text-white focus:outline-none"
            />
          </label>
        ))}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-[11px] font-bold uppercase tracking-wider text-white/70">Preferred Mobility Channels</legend>
          <div className="grid grid-cols-2 gap-2">
            {MODE_IDS.map((id) => {
              const ModeIcon = MODES[id].Icon;
              const active = modes.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggle(id)}
                  className={cn(
                    'flex h-9.5 cursor-pointer items-center gap-2.5 rounded-[10px] border px-3 text-xs font-bold text-white transition-colors',
                    active ? 'border-[#8EE074]/60 bg-[#4D7C3E]/50' : 'border-white/10 bg-white/5 hover:bg-white/10',
                  )}
                >
                  <ModeIcon className={cn('h-4 w-4 shrink-0', active ? 'text-[#8EE074]' : 'text-white/60')} />
                  {MODES[id].label}
                </button>
              );
            })}
          </div>
        </fieldset>

        {save.error && <ErrorNote error={save.error} />}
        {remove.error && <ErrorNote error={remove.error} />}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() =>
              window.confirm('Delete your account, trips, preferences and rides? This cannot be undone.') && remove.mutate()
            }
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-[10px] border border-red-500/25 bg-red-500/10 px-3 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete Account
          </button>

          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="h-9 cursor-pointer px-4 text-xs font-semibold text-white/70 hover:text-white">
              Cancel
            </button>
            <button
              type="submit"
              disabled={save.isPending || !fullName}
              className="flex h-9 cursor-pointer items-center gap-2 rounded-[10px] bg-[#8EE074] px-4 text-xs font-bold text-[#0F1F0C] hover:bg-[#7ED064] disabled:opacity-50"
            >
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Save Changes
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
