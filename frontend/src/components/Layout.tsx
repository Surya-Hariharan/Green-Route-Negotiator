import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { ArrowRight, Menu, User, X } from 'lucide-react';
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

  const getStarted = (
    <button
      type="button"
      onClick={() => {
        setOpen(false);
        navigate('/trip');
      }}
      className="flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[#4D7C3E] px-5 py-2 text-sm font-medium text-white shadow-md transition-all hover:bg-[#5A8F48] active:scale-95 lg:text-base"
    >
      Get Started <ArrowRight className="h-4 w-4" />
    </button>
  );
  const profile = (
    <NavLink
      to="/profile"
      title="My Profile"
      className={({ isActive }) =>
        cn(
          'flex h-10 w-10 items-center justify-center rounded-full border text-white backdrop-blur-md',
          isActive ? 'border-[#8EE074] bg-[#8EE074]/30' : 'border-white/20 bg-black/40 hover:bg-black/60',
        )
      }
    >
      <User className="h-5 w-5" />
    </NavLink>
  );

  return (
    <header className="sticky top-0 z-40 w-full shrink-0 px-6 pb-1 pt-4 sm:px-10 lg:px-14">
      <div className="flex w-full items-center justify-between">
        <NavLink to="/" className="flex shrink-0 items-center gap-2.5">
          <img src="/leaf.webp" alt="" className="h-7 w-7 object-contain" />
          <span className="text-xl font-bold tracking-tight text-white drop-shadow-sm sm:text-2xl">GreenRoute</span>
        </NavLink>
        <nav className="hidden items-center gap-9 md:flex lg:gap-11">
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                cn(
                  'relative py-1 text-base font-medium',
                  isActive
                    ? 'font-semibold text-white after:absolute after:-bottom-1.5 after:left-0 after:right-0 after:h-0.5 after:rounded-full after:bg-[#8EE074]'
                    : 'text-white/80 hover:text-white',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="hidden shrink-0 items-center gap-3 md:flex">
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
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/15 text-white"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <div className="mt-3 flex flex-col gap-1 rounded-2xl border border-white/15 bg-black/80 p-3 backdrop-blur-2xl md:hidden">
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn('rounded-xl px-4 py-2.5 text-sm font-medium', isActive ? 'bg-emerald-600/40 text-[#75E265]' : 'text-white hover:bg-white/10')
              }
            >
              {link.label}
            </NavLink>
          ))}
          {getStarted}
        </div>
      )}
    </header>
  );
}

export function Shell() {
  const { pathname } = useLocation();
  const fillsScreen = pathname === '/' || pathname.startsWith('/trip');
  return (
    <div className="flex min-h-[100dvh] w-full flex-col">
      <Header />
      <main className={cn('relative flex flex-1 flex-col', !fillsScreen && 'pb-24')}>
        <Outlet />
      </main>
    </div>
  );
}
