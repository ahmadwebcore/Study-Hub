import React, { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from '../components/navigation/Sidebar';
import { Navbar } from '../components/navigation/Navbar';
import { StudyBotWidget } from '../components/ai/StudyBotWidget';
import { MobileNativePushBanner } from '../components/notifications/MobileNativePushBanner';
import { useRole } from '../hooks/useRole';
import { CalendarDays, Clock3 } from 'lucide-react';
import { workspaceStore } from '../services/workspaceStore';

export const AppLayout: React.FC = () => {
  const { role, user } = useRole();
  const [syncError, setSyncError] = useState('');
  useEffect(() => workspaceStore.connect({ id: user.id, name: user.name, role }), [user.id, role]);
  useEffect(() => {
    const report = (event: Event) => setSyncError((event as CustomEvent<string>).detail);
    window.addEventListener('studyhub_sync_error', report);
    return () => window.removeEventListener('studyhub_sync_error', report);
  }, []);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('studyhub_sidebar_collapsed') === 'true';
  });

  const toggleSidebarCollapsed = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('studyhub_sidebar_collapsed', String(next));
      return next;
    });
  };

  const location = useLocation();
  const isAITeacherPage = location.pathname.startsWith('/ai-teacher');

  return (
    <div className="studyhub-shell min-h-screen bg-[#1f2422] flex flex-col font-sans text-zinc-100">
      {/* Real Mobile App Native Push Banner */}
      <MobileNativePushBanner />

      <div className="flex-1 flex w-full">
        {/* Desktop Sidebar (Adjusts width seamlessly between w-20 and w-64/w-72) */}
        <div
          className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-all duration-300 ${
            isSidebarCollapsed ? 'w-20' : 'w-64 xl:w-72'
          }`}
        >
          <Sidebar
            isCollapsed={isSidebarCollapsed}
          />
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            {/* Backdrop */}
            <div
              className="fixed inset-0 bg-zinc-950/60 backdrop-blur-sm transition-opacity animate-in fade-in duration-200"
              onClick={() => setMobileMenuOpen(false)}
            />

            {/* Slide-over drawer */}
            <div className="relative flex flex-col w-[82vw] max-w-[300px] h-full bg-[#262c2a] shadow-2xl z-10 animate-in slide-in-from-left duration-200 border-r border-white/10 overflow-hidden">
              <Sidebar onCloseMobile={() => setMobileMenuOpen(false)} />
            </div>
          </div>
        )}

        {/* Main Workspace Area (Fluid width, eliminates wonkey white gap, adjusts to sidebar) */}
        <div className="flex-1 flex flex-col min-w-0 transition-all duration-300 bg-[#1f2422]">
          <Navbar
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            isSidebarCollapsed={isSidebarCollapsed}
            onToggleSidebar={toggleSidebarCollapsed}
          />

          <main className="flex-1 w-full px-3 sm:px-6 lg:px-8 py-5 sm:py-6 lg:py-8 max-w-[1720px] transition-all bg-[#1f2422]">
            <div className="workspace-context">
              <div>
                <p className="workspace-eyebrow">{role === 'teacher' ? 'TEACHER WORKSPACE' : 'STUDENT WORKSPACE'}</p>
                <p className="workspace-identity">{user.name || 'Your workspace'}</p>
              </div>
              <div className="workspace-clock">
                <span><CalendarDays size={14} />{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(now)}</span>
                <span><Clock3 size={14} /><time dateTime={now.toISOString()}>{new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' }).format(now)}</time></span>
              </div>
            </div>
            {syncError && <div role="alert" className="mb-4 rounded-xl bg-rose-950 p-4 text-rose-100">{syncError}<button className="ml-4 underline" onClick={() => setSyncError('')}>Dismiss</button></div>}
            <Outlet />
          </main>

          {/* Floating WhatsApp-Style Academic Chat Widget */}
          {!isAITeacherPage && <StudyBotWidget />}

          {/* Minimalist 2026 Footer */}
          <footer className="py-4 px-3 sm:px-6 lg:px-8 border-t border-white/10 text-xs text-zinc-400 bg-[#262c2a]">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 max-w-[1720px]">
              <span>
                Global Science Academy, Fatehpur &copy; {new Date().getFullYear()} &bull; Academic Portal
              </span>
              <span className="text-[11px]">{Intl.DateTimeFormat().resolvedOptions().timeZone}</span>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
};
