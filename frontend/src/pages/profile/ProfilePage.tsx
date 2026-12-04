import { useRef, useState } from 'react';
import {
  Award,
  Calendar,
  Camera,
  Car,
  History,
  IndianRupee,
  Leaf,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Route,
  Target,
  TreeDeciduous,
  TrendingDown,
  User,
} from 'lucide-react';
import { useAuth, useProfile } from '@/auth/useAuth';
import { JourneyCard } from '@/components/JourneyCard';
import { Bar, ErrorNote, Loading } from '@/components/Primitives';
import { useHistory } from '@/hooks/useHistory';
import { useSaveProfile } from '@/hooks/useSaveProfile';
import { shrinkImage } from '@/lib/image';
import { cn, ECO_GOAL_KG, modeInfo, progress } from '@/lib/modes';
import { formatPhone } from '@/lib/phone';
import { EditProfile } from './EditProfileModal';

function ProfileSidebar({ onEdit }: { onEdit: () => void }) {
  const { signOut } = useAuth();
  const { user, impact } = useProfile();
  const { savedKg, level, goalPercent } = progress(impact);
  const file = useRef<HTMLInputElement>(null);
  const save = useSaveProfile();

  const since = user.created_at
    ? new Date(user.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    : '—';

  const equivalents = [
    { Icon: TreeDeciduous, label: 'Tree absorption', value: `${impact.trees_equivalent} mature trees` },
    { Icon: Leaf, label: 'Eco-friendly trips', value: `${impact.green_choices} of ${impact.total_trips}` },
    { Icon: Car, label: 'Cars off the road', value: `${impact.vehicle_trips_prevented} shared rides` },
  ];

  return (
    <aside className="dark-glass-pane flex h-full min-h-0 flex-col justify-between gap-4 overflow-y-auto rounded-[20px] p-5">
      <div className="flex flex-col gap-4">
        {/* Identity Header */}
        <div className="flex items-center gap-3.5 border-b border-white/10 pb-4">
          <input
            ref={file}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const picked = e.target.files?.[0];
              if (picked) void shrinkImage(picked).then((avatar_base64) => save.mutate({ avatar_base64 }));
            }}
          />
          <button
            type="button"
            title="Change profile photo"
            onClick={() => file.current?.click()}
            className="group relative flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-[#8EE074]/50 bg-white/10"
          >
            {user.avatar_url ? (
              <img src={user.avatar_url} alt={user.name} className="h-full w-full object-cover" />
            ) : (
              <User className="h-7 w-7 text-white/70" />
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 transition-opacity group-hover:opacity-100">
              <Camera className="h-5 w-5 text-white" />
            </span>
          </button>

          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-extrabold tracking-tight text-white">
              {[user.first_name, user.last_name].filter(Boolean).join(' ') || user.name}
            </h1>
            <p className="truncate text-xs font-medium text-[#8EE074]">{user.personality_tag || 'Eco-conscious commuter'}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-white/60">
              {user.location && (
                <span className="flex items-center gap-1 truncate">
                  <MapPin className="h-3 w-3 shrink-0" /> {user.location}
                </span>
              )}
              <span className="flex items-center gap-1">
                <Calendar className="h-3 w-3 shrink-0" /> Joined {since}
              </span>
            </div>
            {(user.email || user.phone) && (
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-white/55">
                {user.email && (
                  <span className="flex items-center gap-1 truncate">
                    <Mail className="h-3 w-3 shrink-0" /> {user.email}
                  </span>
                )}
                {user.phone && (
                  <span className="flex items-center gap-1 tabular-nums">
                    <Phone className="h-3 w-3 shrink-0" /> {formatPhone(user.phone, user.phone_code)}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {save.error && <ErrorNote error={save.error} />}

        {/* Tier & Preferred Modes */}
        <div className="flex flex-col gap-2.5">
          <div className="surface-item flex items-center justify-between rounded-[12px] px-3 py-2">
            <span className="flex items-center gap-2 text-xs font-semibold text-white/80">
              <Award className="h-4 w-4 text-[#8EE074]" /> Commuter Tier
            </span>
            <span className="text-xs font-bold text-[#8EE074]">{level}</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/55">Preferred Modes</span>
            <div className="flex flex-wrap gap-1.5">
              {user.preferred_modes.map((id) => {
                const { Icon, label } = modeInfo(id);
                return (
                  <span
                    key={id}
                    className="surface-item inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white/90"
                  >
                    <Icon className="h-3.5 w-3.5 text-[#8EE074]" />
                    {label}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* Carbon Reduction Goal & Equivalents */}
        <div className="surface-item flex flex-col gap-3 rounded-[14px] p-3.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="flex items-center gap-1.5 text-white">
              <Target className="h-4 w-4 text-[#8EE074]" /> Carbon Goal
            </span>
            <span className="tabular-nums text-[#8EE074]">
              {savedKg} / {ECO_GOAL_KG} kg ({goalPercent}%)
            </span>
          </div>
          <div className="flex">
            <Bar percent={goalPercent} />
          </div>
          <div className="flex flex-col gap-1.5 border-t border-white/10 pt-2.5">
            {equivalents.map(({ Icon, label, value }) => (
              <div key={label} className="flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 text-white/65">
                  <Icon className="h-3.5 w-3.5 text-[#8EE074]/85" /> {label}
                </span>
                <span className="font-semibold tabular-nums text-white">{value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="grid shrink-0 grid-cols-2 gap-2.5 border-t border-white/10 pt-3">
        <button
          type="button"
          onClick={onEdit}
          className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-white/15 bg-white/10 text-xs font-semibold text-white transition-colors hover:bg-white/15"
        >
          <Pencil className="h-3.5 w-3.5 text-[#8EE074]" /> Edit Profile
        </button>
        <button
          type="button"
          onClick={signOut}
          className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-red-500/25 bg-red-500/10 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20"
        >
          <LogOut className="h-3.5 w-3.5" /> Log Out
        </button>
      </div>
    </aside>
  );
}

export function ProfilePage() {
  const [mobileTab, setMobileTab] = useState<'profile' | 'history'>('profile');
  const [editing, setEditing] = useState(false);
  const { impact } = useProfile();
  const history = useHistory();
  const journeys = history.data ?? [];
  const { savedKg, greenRate } = progress(impact);

  const kpis = [
    { label: 'Avoided CO₂', value: `${savedKg} kg`, Icon: TrendingDown },
    { label: 'Cost Saved', value: `₹${Math.round(impact.cost_saved_inr)}`, Icon: IndianRupee },
    { label: 'Eco Rate', value: `${greenRate}%`, Icon: Leaf },
    { label: 'Journeys', value: String(impact.total_trips), Icon: Route },
  ];

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[1680px] flex-col gap-3 px-4 pb-3 pt-1 sm:px-6 lg:px-8">
      {/* Mobile / Tablet Tab Switcher */}
      <div className="flex shrink-0 gap-1.5 rounded-[12px] border border-white/12 bg-black/40 p-1 lg:hidden">
        {([['profile', 'Profile & Goals'], ['history', `Journey History (${journeys.length})`]] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setMobileTab(key)}
            className={cn(
              'flex-1 cursor-pointer rounded-[8px] py-1.5 text-xs font-semibold transition-colors',
              mobileTab === key ? 'bg-[#4D7C3E] text-white' : 'text-white/65 hover:text-white',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Identity & Goals Column */}
        <div className={cn('min-h-0 lg:col-span-4 lg:block', mobileTab === 'profile' ? 'flex flex-col' : 'hidden')}>
          <ProfileSidebar onEdit={() => setEditing(true)} />
        </div>

        {/* Right KPIs & Journey History Column */}
        <div className={cn('min-h-0 flex-col gap-3 lg:col-span-8 lg:flex', mobileTab === 'history' ? 'flex flex-1' : 'hidden')}>
          <div className="grid shrink-0 grid-cols-2 gap-2.5 sm:grid-cols-4">
            {kpis.map(({ label, value, Icon }) => (
              <div key={label} className="dark-glass-pane flex items-center justify-between gap-2 rounded-[16px] px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-bold uppercase tracking-wider text-white/55">{label}</p>
                  <p className="mt-0.5 truncate text-lg font-extrabold tabular-nums text-[#8EE074] sm:text-xl">{value}</p>
                </div>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#8EE074]/15 text-[#8EE074]">
                  <Icon className="h-4 w-4" />
                </span>
              </div>
            ))}
          </div>

          <section className="dark-glass-pane flex min-h-0 flex-1 flex-col gap-3 overflow-hidden rounded-[20px] p-4 sm:p-5">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 pb-2.5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white sm:text-base">
                <History className="h-4 w-4 text-[#8EE074]" /> Journey History
              </h2>
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-0.5 text-[11px] font-semibold tabular-nums text-white/85">
                {journeys.length} {journeys.length === 1 ? 'Trip' : 'Trips'}
              </span>
            </div>

            {history.isLoading && <Loading label="Loading your journeys…" className="flex-1" />}
            {history.error && <ErrorNote error={history.error} onRetry={() => void history.refetch()} />}
            {history.data && !journeys.length && (
              <div className="flex flex-1 flex-col items-center justify-center gap-1.5 text-center text-xs text-white/60">
                <History className="h-6 w-6 text-white/30" />
                <p className="font-semibold text-white/80">No journeys recorded yet</p>
                <p>Plan and confirm a trip to build your sustainability log.</p>
              </div>
            )}

            {journeys.length > 0 && (
              <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto pr-1 md:grid-cols-2">
                {journeys.map((j) => (
                  <JourneyCard key={j.trip_id} journey={j} />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {editing && <EditProfile onClose={() => setEditing(false)} />}
    </div>
  );
}
