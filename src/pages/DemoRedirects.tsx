import { useEffect } from 'react';
import { useApp } from '../lib/context.tsx';
import { useRouter } from '../lib/router.tsx';

export function DemoUserRedirect() {
  const { setRole, startTour } = useApp();
  const { navigate } = useRouter();

  useEffect(() => {
    setRole('officer');
    startTour();
    navigate('/app/cases/T02', { replace: true });
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-sm text-slate-600">
      Entering Officer demo on case T02…
    </div>
  );
}

export function DemoAdminRedirect() {
  const { setRole, endTour } = useApp();
  const { navigate } = useRouter();

  useEffect(() => {
    setRole('admin');
    endTour();
    navigate('/admin', { replace: true });
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-sm text-slate-600">
      Entering Supervisor/Admin demo console…
    </div>
  );
}
