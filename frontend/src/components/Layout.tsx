import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { ArrowRight, Menu, User, X } from 'lucide-react';
import { useAuth } from '@/auth/useAuth';
import { cn } from '@/lib/modes';

const LINKS = [
  { to: '/trip', label: 'Trip' },
  { to: '/rides', label: 'Rides' },
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/impact', label: 'Impact' },
];

export function Header() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { profile: authProfile } = useAuth();
  const avatarUrl = authProfile?.user.avatar_url;

  const getStarted = (
    <button
      type="button"
      onClick={() => {
        setOpen(false);
        navigate('/trip');
      }}
      className="flex h-9 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#4D7C3E] px-4 text-sm font-semibold text-white shadow-md transition-all hover:bg-[#5A8F48] active:scale-95"
    >
      Get Started <ArrowRight className="h-4 w-4" />
    </button>
  );

  const profile = (
    <NavLink
      to="/profile"
      title={authProfile?.user.name ?? 'My Profile'}
      onClick={() => setOpen(false)}
      className={({ isActive }) =>
        cn(
          'flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border text-white backdrop-blur-md transition-colors',
          isActive ? 'border-[#8EE074] bg-[#8EE074]/25' : 'border-white/20 bg-black/40 hover:bg-black/60',
        )
      }
    >
      {avatarUrl ? (
        <img src={avatarUrl} alt={authProfile?.user.name ?? 'Profile'} className="h-full w-full object-cover" />
      ) : (
        <User className="h-4 w-4" />
      )}
    </NavLink>
  );

  return (
    <header className="relative z-40 w-full shrink-0 px-4 pt-2.5 pb-1.5 sm:px-6 lg:px-8">
      <div className="mx-auto flex h-11 w-full max-w-[1680px] items-center justify-between gap-4">
        <NavLink to="/" className="flex shrink-0 items-center gap-2">
          <img src="/leaf.webp" alt="" className="h-6 w-6 object-contain sm:h-7 sm:w-7" />
          <span className="text-lg font-bold tracking-tight text-white drop-shadow-sm sm:text-xl">GreenRoute</span>
        </NavLink>

        <nav className="hidden items-center gap-7 md:flex lg:gap-10">
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                cn(
                  'relative py-1 text-sm font-medium transition-colors',
                  isActive
                    ? 'font-semibold text-white after:absolute after:-bottom-1 after:left-0 after:right-0 after:h-0.5 after:rounded-full after:bg-[#8EE074]'
                    : 'text-white/75 hover:text-white',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden shrink-0 items-center gap-2.5 md:flex">
          {getStarted}
          {profile}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          {profile}
          <button
            type="button"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/40 text-white backdrop-blur-md"
          >
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute left-4 right-4 top-full z-50 mt-1.5 flex flex-col gap-1.5 rounded-[20px] border border-white/15 bg-[#0a120c]/95 p-3 shadow-2xl backdrop-blur-2xl md:hidden">
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn(
                  'rounded-xl px-4 py-2.5 text-sm font-medium transition-colors',
                  isActive ? 'bg-[#4D7C3E]/50 text-[#8EE074]' : 'text-white hover:bg-white/10',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
          <div className="mt-1 flex justify-stretch border-t border-white/10 pt-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/trip');
              }}
              className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#4D7C3E] px-4 text-sm font-semibold text-white"
            >
              Get Started <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

export function Shell() {
  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden">
      <Header />
      <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        <Outlet />
      </main>
    </div>
  );
}
