import React from 'react';
import { useApp } from '../context/AppContext.tsx';

export const Footer: React.FC = () => {
  const { navigate, siteSettings } = useApp();
  const brandName = siteSettings.platformName || 'Neuro85';

  const handleNav = (path: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    navigate(path);
  };

  return (
    <footer className="border-t border-slate-200 bg-white mt-20 no-print">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-10 border-b border-slate-200">
          <div className="md:col-span-5 space-y-3">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              {brandName}
            </span>
            <p className="text-sm text-slate-600 leading-relaxed max-w-sm">
              A structured self-discovery platform mapping six behavioral preference dimensions into 64 descriptive personality profiles.
            </p>
            <p className="text-xs text-slate-500 leading-relaxed max-w-sm">
              Educational reflection only. Does not diagnose clinical, medical, or psychiatric conditions.
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-900 tracking-wide">Platform</h3>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>
                <a href="/assessment" onClick={handleNav('/assessment')} className="hover:text-slate-900">
                  Personality Assessment
                </a>
              </li>
              <li>
                <a href="/types" onClick={handleNav('/types')} className="hover:text-slate-900">
                  64 Personality Types
                </a>
              </li>
              <li>
                <a href="/compatibility" onClick={handleNav('/compatibility')} className="hover:text-slate-900">
                  Compatibility Explorer
                </a>
              </li>
              <li>
                <a href="/methodology" onClick={handleNav('/methodology')} className="hover:text-slate-900">
                  About & Methodology
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-900 tracking-wide">Governance & Support</h3>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>
                <a href="/privacy" onClick={handleNav('/privacy')} className="hover:text-slate-900">
                  Privacy Policy (RA 10173 Notice)
                </a>
              </li>
              <li>
                <a href="/terms" onClick={handleNav('/terms')} className="hover:text-slate-900">
                  Terms of Use
                </a>
              </li>
              <li>
                <a href="/disclaimer" onClick={handleNav('/disclaimer')} className="hover:text-slate-900">
                  Psychological & Ethical Disclaimer
                </a>
              </li>
              <li>
                <a href="/contact" onClick={handleNav('/contact')} className="hover:text-slate-900">
                  Contact & Feedback
                </a>
              </li>
              <li>
                <a href="/admin" onClick={handleNav('/admin')} className="hover:text-slate-900">
                  Administration Console
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <span>© {new Date().getFullYear()} {brandName}. All rights reserved.</span>
          <span>6 Binary Dimensions · 64 Profiles · Deterministic Scoring</span>
        </div>
      </div>
    </footer>
  );
};
