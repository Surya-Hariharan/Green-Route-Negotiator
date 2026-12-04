import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/api/client';
import { Award, Calendar, Camera, Car, History, Leaf, LogOut, MapPin, Pencil, TreeDeciduous, User } from 'lucide-react';
import { useAuth, useProfile } from '@/auth/useAuth';
import { JourneyCard } from '@/components/JourneyCard';
import { useHistory } from '@/hooks/useHistory';
import { Bar, ErrorNote, Loading } from '@/components/Primitives';
import { ECO_GOAL_KG, modeInfo, progress } from '@/lib/modes';
import { EditProfile } from './EditProfileModal';
import { shrinkImage } from '@/lib/image';
import { useSaveProfile } from '@/hooks/useSaveProfile';

const chip = 'flex cursor-pointer items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-bold';

function ProfileCard() {
  const { signOut } = useAuth();
  const { user, impact } = useProfile();
  const { savedKg, greenRate, level, goalPercent } = progress(impact);
  const [editing, setEditing] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const save = useSaveProfile();
  const remove = useMutation({ mutationFn: api.deleteMe, onSuccess: signOut });
  const since = user.created_at ? new Date(user.created_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : '—';
  const stats = [
    ['Avoided CO₂', `${savedKg} kg`], ['Cost Saved', `₹${Math.round(impact.cost_saved_inr)}`],
    ['Low-Carbon Rate', `${greenRate}%`], ['Total Journeys', String(impact.total_trips)],
  ];
  const equivalents = [
    { Icon: TreeDeciduous, label: 'Tree Absorption', value: `${impact.trees_equivalent} mature tree equivalent` },
    { Icon: Leaf, label: 'Green Choices', value: `${impact.green_choices} / ${impact.total_trips} trips eco-friendly` },
    { Icon: Car, label: 'Cars Off The Road', value: `${impact.vehicle_trips_prevented} shared rides` },
  ];

  return (
    <div className="dark-glass-pane flex w-full flex-col gap-5 rounded-[32px] p-5 sm:p-8">
      <div className="flex flex-col justify-between gap-6 border-b border-white/10 pb-6 lg:flex-row lg:items-center">
        <div className="flex items-center gap-4 sm:gap-6">
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => {
            const picked = e.target.files?.[0];
            if (picked) void shrinkImage(picked).then((avatar_base64) => save.mutate({ avatar_base64 }));
          }} />
          <button type="button" title="Change photo" onClick={() => file.current?.click()} className="group relative flex h-20 w-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-[#8EE074]/50 bg-white/10">
            {user.avatar_url ? <img src={user.avatar_url} alt="" className="h-full w-full object-cover" /> : <User className="h-8 w-8 text-white/70" />}
            <span className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 group-hover:opacity-100"><Camera className="h-6 w-6 text-white" /></span>
          </button>
          <div className="flex flex-col gap-1.5">
            <h2 className="text-2xl font-extrabold text-white sm:text-3xl">{user.name}</h2>
            <span className="text-sm font-semibold text-[#8EE074]">{user.personality_tag}</span>
            <div className="flex flex-wrap gap-4 text-xs text-white/70">
              {user.location && <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> {user.location}</span>}
              <span className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5" /> Member since {since}</span>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-3 lg:items-end">
          <div className="flex flex-wrap gap-2.5">
            <span className="flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-4 py-2 text-sm font-bold text-white"><Award className="h-4 w-4 text-[#8EE074]" /> {level}</span>
            <button type="button" onClick={() => setEditing(true)} className={`${chip} border-white/20 bg-white/10 text-white`}><Pencil className="h-3.5 w-3.5 text-[#8EE074]" /> Edit Profile</button>
            <button type="button" onClick={signOut} className={`${chip} border-red-500/30 bg-red-500/10 text-red-300`}><LogOut className="h-4 w-4" /> Log Out</button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-white/90">
            <span className="text-[10px] font-bold uppercase text-white/60">Modes:</span>
            {user.preferred_modes.map((id) => <span key={id} className="rounded-full border border-white/15 bg-white/10 px-3 py-1">{modeInfo(id).emoji} {modeInfo(id).label}</span>)}
          </div>
        </div>
      </div>
      {save.error && <ErrorNote error={save.error} />}
      <dl className="grid grid-cols-2 gap-4 text-center md:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[11px] font-bold uppercase tracking-wider text-white/60">{label}</dt>
            <dd className="text-3xl font-extrabold text-[#8EE074]">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-2 border-t border-white/10 pt-4">
        <div className="flex justify-between text-xs font-bold text-white">
          <span>🎯 Carbon Reduction Goal</span>
          <span className="text-[#8EE074]">{savedKg} / {ECO_GOAL_KG} kg ({goalPercent}%)</span>
        </div>
        <div className="flex"><Bar percent={goalPercent} /></div>
      </div>
      <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-3 sm:grid-cols-3">
        {equivalents.map(({ Icon, label, value }) => (
          <div key={label} className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2">
            <Icon className="h-4 w-4 shrink-0 text-[#8EE074]" />
            <div className="text-xs">
              <p className="text-[10px] font-bold uppercase text-white/50">{label}</p>
              <p className="font-bold text-white">{value}</p>
            </div>
          </div>
        ))}
      </div>
      <button
        type="button"
        disabled={remove.isPending}
        onClick={() => window.confirm('Delete your account, trips, preferences and rides? This cannot be undone.') && remove.mutate()}
        className="w-fit cursor-pointer text-[11px] text-red-300/80 underline disabled:opacity-50"
      >
        Delete account
      </button>
      {remove.error && <ErrorNote error={remove.error} />}
      {editing && <EditProfile onClose={() => setEditing(false)} />}
    </div>
  );
}

export function ProfilePage() {
  const history = useHistory();
  const journeys = history.data ?? [];
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6 lg:px-10">
      <ProfileCard />
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-3 text-2xl font-extrabold text-white"><History className="h-5 w-5 text-[#8EE074]" /> Journey History</h2>
        <span className="rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white">{journeys.length} Logged Trips</span>
      </div>
      {history.isLoading && <Loading label="Loading your journeys…" />}
      {history.error && <ErrorNote error={history.error} onRetry={() => void history.refetch()} />}
      {history.data && !journeys.length && <p className="text-sm text-white/70">No journeys yet. Confirm a trip and it will appear here.</p>}
      <div className="grid grid-cols-1 gap-6 pb-12 md:grid-cols-2">
        {journeys.map((j) => <JourneyCard key={j.trip_id} journey={j} />)}
      </div>
    </div>
  );
}
