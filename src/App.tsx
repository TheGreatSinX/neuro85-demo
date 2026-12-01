import React, { Suspense, lazy } from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { HomePage } from './pages/HomePage.tsx';

const AssessmentPage = lazy(() =>
  import('./pages/AssessmentPage.tsx').then((m) => ({ default: m.AssessmentPage }))
);
const ResultsPage = lazy(() =>
  import('./pages/ResultsPage.tsx').then((m) => ({ default: m.ResultsPage }))
);
const DirectoryPage = lazy(() =>
  import('./pages/DirectoryPage.tsx').then((m) => ({ default: m.DirectoryPage }))
);
const TypeDetailPage = lazy(() =>
  import('./pages/TypeDetailPage.tsx').then((m) => ({ default: m.TypeDetailPage }))
);
const CompatibilityPage = lazy(() =>
  import('./pages/CompatibilityPage.tsx').then((m) => ({ default: m.CompatibilityPage }))
);
const AccountPage = lazy(() =>
  import('./pages/AccountPage.tsx').then((m) => ({ default: m.AccountPage }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage.tsx').then((m) => ({ default: m.AdminPage }))
);
const MethodologyPage = lazy(() =>
  import('./pages/InfoPages.tsx').then((m) => ({ default: m.MethodologyPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/InfoPages.tsx').then((m) => ({ default: m.PrivacyPage }))
);
const TermsPage = lazy(() =>
  import('./pages/InfoPages.tsx').then((m) => ({ default: m.TermsPage }))
);
const DisclaimerPage = lazy(() =>
  import('./pages/InfoPages.tsx').then((m) => ({ default: m.DisclaimerPage }))
);
const ContactPage = lazy(() =>
  import('./pages/InfoPages.tsx').then((m) => ({ default: m.ContactPage }))
);

const RouteFallback: React.FC = () => (
  <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16">
    <div className="h-48 bg-white border border-slate-200 rounded-xl animate-pulse" />
  </div>
);

const RouterView: React.FC = () => {
  const { currentPath, navigate } = useApp();

  if (currentPath === '/' || currentPath === '') {
    return <HomePage />;
  }
  if (currentPath === '/assessment') {
    return <AssessmentPage />;
  }
  if (currentPath.startsWith('/results/')) {
    const id = currentPath.slice('/results/'.length);
    return <ResultsPage assessmentId={id} />;
  }
  if (currentPath.startsWith('/shared/')) {
    const token = currentPath.slice('/shared/'.length);
    return <ResultsPage shareToken={token} />;
  }
  if (currentPath === '/types') {
    return <DirectoryPage />;
  }
  if (currentPath.startsWith('/types/')) {
    const code = currentPath.slice('/types/'.length);
    return <TypeDetailPage code={code} />;
  }
  if (currentPath === '/compatibility') {
    return <CompatibilityPage />;
  }
  if (currentPath === '/account') {
    return <AccountPage />;
  }
  if (currentPath === '/admin') {
    return <AdminPage />;
  }
  if (currentPath === '/methodology') {
    return <MethodologyPage />;
  }
  if (currentPath === '/privacy') {
    return <PrivacyPage />;
  }
  if (currentPath === '/terms') {
    return <TermsPage />;
  }
  if (currentPath === '/disclaimer') {
    return <DisclaimerPage />;
  }
  if (currentPath === '/contact') {
    return <ContactPage />;
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
      <h1 className="font-display text-2xl font-bold text-slate-900">Page Not Found</h1>
      <p className="text-sm text-slate-600">
        The requested route does not exist on Neuro85.
      </p>
      <button
        type="button"
        onClick={() => navigate('/')}
        className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
      >
        Return Home
      </button>
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <Navbar />
        <main className="flex-1">
          <Suspense fallback={<RouteFallback />}>
            <RouterView />
          </Suspense>
        </main>
        <Footer />
      </div>
    </AppProvider>
  );
}
