import { Link } from 'react-router-dom';
import { GraduationCap, Ticket, ArrowRight } from 'lucide-react';
import { GoogleSignIn } from '../../components/auth/GoogleSignIn';

export function LoginPage() {
  return (
    <div className="min-h-screen bg-[#F7F9F8] flex flex-col justify-center py-10 px-4 sm:px-6 font-sans relative overflow-hidden">
      {/* 2026 Ambient Depth Glows */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-80 h-80 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md mx-auto space-y-5 relative z-10">
        {/* Logo Header */}
        <div className="text-center space-y-1">
          <Link to="/" className="inline-flex items-center gap-2.5 group">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#142D27] to-[#14B866] text-white shadow-sm ring-1 ring-white/20">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="text-left">
              <span className="font-extrabold text-xl tracking-tight text-[#142D27] block font-serif">
                Global Science Academy
              </span>
              <span className="text-[10px] text-zinc-500 font-medium block">
                Fatehpur &bull; BISE DG Khan Board
              </span>
            </div>
          </Link>
          <h1 className="text-xl font-bold text-[#142D27] tracking-tight pt-1">
            Academic Portal Access
          </h1>
          <p className="text-xs text-[#557067]">Teachers and students</p>
        </div>

        {/* Card Container with Glass Depth */}
        <div className="bg-white/95 backdrop-blur-xl p-6 sm:p-7 rounded-3xl border border-zinc-200/90 shadow-xl shadow-zinc-900/5 space-y-5">
          <div className="space-y-2 text-center">
            <h2 className="text-lg font-semibold text-slate-900">Welcome back</h2>
            <p className="text-sm leading-relaxed text-slate-600">Choose your registered Google account. Your teacher or student dashboard opens automatically.</p>
          </div>
          <GoogleSignIn />
          {/* Student Invite Link */}
          <div className="pt-2 border-t border-zinc-200">
            <Link
              to="/accept-invite"
              className="flex items-center justify-between p-3 rounded-xl bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 transition-colors group"
            >
              <div className="flex items-center gap-2.5">
                <Ticket className="w-4 h-4 text-emerald-600" />
                <div className="text-left">
                  <span className="text-xs font-semibold text-zinc-900 block group-hover:text-emerald-700">
                    New student? Enter your code
                  </span>
                  <span className="text-[11px] text-zinc-500 block">
                    Connect to your teacher with an invitation
                  </span>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-zinc-400 group-hover:text-zinc-900 group-hover:translate-x-0.5 transition-all" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
