import { RouterProvider, matchPath, useRouter } from './lib/router.tsx';
import { AppProvider } from './lib/context.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { DemoAdminRedirect, DemoUserRedirect } from './pages/DemoRedirects.tsx';
import { AppDashboard } from './pages/AppDashboard.tsx';
import { NewCasePage } from './pages/NewCasePage.tsx';
import { CaseOverviewPage } from './pages/CaseOverviewPage.tsx';
import { CaseDocumentsPage } from './pages/CaseDocumentsPage.tsx';
import { CaseValidatePage } from './pages/CaseValidatePage.tsx';
import { CasePacketPage } from './pages/CasePacketPage.tsx';
import { InboxPage } from './pages/InboxPage.tsx';
import { QueuePage } from './pages/QueuePage.tsx';
import { FeaturesPage } from './pages/FeaturesPage.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { AuditPage } from './pages/AuditPage.tsx';
import { DataPage, SecurityPage } from './pages/DataSecurityPages.tsx';
import { ArchitecturePage, DocsPage, PromptPage } from './pages/ArchitectureDocsPages.tsx';
import { PitchDeckPage, PresentationPage } from './pages/DecksPages.tsx';
import { LaunchPage } from './pages/LaunchPage.tsx';
import { PublicLayout } from './components/Layout.tsx';
import { Link } from './lib/router.tsx';

function RouteSwitch() {
  const { pathname } = useRouter();

  if (pathname === '/') return <LandingPage />;
  if (pathname === '/demo-user') return <DemoUserRedirect />;
  if (pathname === '/demo-admin') return <DemoAdminRedirect />;
  if (pathname === '/app') return <AppDashboard />;
  if (pathname === '/app/new') return <NewCasePage />;
  if (pathname === '/app/inbox') return <InboxPage />;
  if (pathname === '/app/queue') return <QueuePage />;
  if (pathname === '/features') return <FeaturesPage />;
  if (pathname === '/admin') return <AdminPage />;
  if (pathname === '/audit') return <AuditPage />;
  if (pathname === '/data') return <DataPage />;
  if (pathname === '/security') return <SecurityPage />;
  if (pathname === '/architecture') return <ArchitecturePage />;
  if (pathname === '/docs') return <DocsPage />;
  if (pathname === '/prompt') return <PromptPage />;
  if (pathname === '/presentation') return <PresentationPage />;
  if (pathname === '/pitchdeck') return <PitchDeckPage />;
  if (pathname === '/launch') return <LaunchPage />;

  const docsMatch = matchPath('/app/cases/:id/documents', pathname);
  if (docsMatch) return <CaseDocumentsPage caseId={docsMatch.id} />;

  const valMatch = matchPath('/app/cases/:id/validate', pathname);
  if (valMatch) return <CaseValidatePage caseId={valMatch.id} />;

  const pktMatch = matchPath('/app/cases/:id/packet', pathname);
  if (pktMatch) return <CasePacketPage caseId={pktMatch.id} />;

  const caseMatch = matchPath('/app/cases/:id', pathname);
  if (caseMatch) return <CaseOverviewPage caseId={caseMatch.id} />;

  return (
    <PublicLayout>
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm text-slate-600">No route matches <code className="font-mono">{pathname}</code>.</p>
        <Link to="/" className="mt-5 inline-block px-5 py-2.5 rounded-lg bg-teal-700 text-white text-sm font-semibold">
          Back to PreClear
        </Link>
      </div>
    </PublicLayout>
  );
}

export default function App() {
  return (
    <RouterProvider>
      <AppProvider>
        <RouteSwitch />
      </AppProvider>
    </RouterProvider>
  );
}
