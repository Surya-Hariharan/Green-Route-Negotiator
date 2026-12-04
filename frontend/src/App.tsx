import { lazy, Suspense, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, Navigate, Outlet } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AuthProvider } from '@/auth/AuthProvider';
import { useAuth } from '@/auth/useAuth';
import { Header, Shell } from '@/components/Layout';
import { Loading } from '@/components/Primitives';
import { HomePage } from '@/pages/HomePage';

const page = <T,>(load: () => Promise<T>, pick: (m: T) => React.ComponentType) =>
  lazy(() => load().then((m) => ({ default: pick(m) })));

const TripPage = page(() => import('@/pages/trip/TripPage'), (m) => m.TripPage);
const HowItWorksPage = page(() => import('@/pages/HowItWorksPage'), (m) => m.HowItWorksPage);
const ImpactPage = page(() => import('@/pages/ImpactPage'), (m) => m.ImpactPage);
const ProfilePage = page(() => import('@/pages/profile/ProfilePage'), (m) => m.ProfilePage);
const RidesPage = page(() => import('@/pages/rides/RidesPage'), (m) => m.RidesPage);
const LoginPage = page(() => import('@/pages/AuthPage'), (m) => m.LoginPage);
const SignUpPage = page(() => import('@/pages/AuthPage'), (m) => m.SignUpPage);

function Protected() {
  const { signedIn, profile, error, retry, signOut } = useAuth();
  if (!signedIn) return <Navigate to="/login" replace />;
  if (profile) return <Outlet />;
  if (!error) return <Loading label="Waking the server and loading your profile…" />;
  return (
    <div className="flex flex-col items-center gap-3 p-12 text-sm text-white">
      <p>{error.message}</p>
      <div className="flex gap-4 font-bold underline">
        <button type="button" onClick={retry}>Retry</button>
        <button type="button" onClick={signOut}>Sign out</button>
      </div>
    </div>
  );
}

const lazily = (node: ReactNode) => <Suspense fallback={<Loading label="Loading page…" />}>{node}</Suspense>;

function NotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-12 text-center text-white">
      <h1 className="text-5xl font-extrabold">404</h1>
      <p className="text-sm text-white/70">That page doesn't exist, or something went wrong while loading it.</p>
      <a href="/" className="rounded-full bg-[#4D7C3E] px-5 py-2 text-sm font-semibold">Return to GreenRoute</a>
    </div>
  );
}

const router = createBrowserRouter([
  {
    errorElement: <NotFound />,
    children: [
      { path: '/login', element: lazily(<LoginPage />) },
      { path: '/signup', element: lazily(<SignUpPage />) },
      {
        element: <Protected />,
        // The impact dashboard fills the viewport and renders its own header.
        children: [{ path: '/impact', element: lazily(<><Header /><ImpactPage /></>) }],
      },
      {
        element: <Shell />,
        children: [
          { path: '/how-it-works', element: lazily(<HowItWorksPage />) },
          {
            element: <Protected />,
            children: [
              { path: '/', element: <HomePage /> },
              { path: '/trip', element: lazily(<TripPage />) },
              { path: '/trip/:tripId', element: lazily(<TripPage />) },
              { path: '/rides', element: lazily(<RidesPage />) },
              { path: '/profile', element: lazily(<ProfilePage />) },
            ],
          },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
]);

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  );
}
