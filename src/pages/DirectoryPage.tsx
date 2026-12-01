import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { CLUSTER_CATALOG, DEFAULT_DIMENSIONS, type ClusterId } from '../shared/framework.ts';
import { getAllProfiles } from '../shared/profiles64.ts';
import { TypeEmblem } from '../components/TypeEmblem.tsx';

export const DirectoryPage: React.FC = () => {
  const { navigate, profileOverrides, dimensions } = useApp();

  const initialCluster = (() => {
    const params = new URLSearchParams(window.location.search);
    const c = params.get('cluster');
    if (c === 'architects' || c === 'diplomats' || c === 'stewards' || c === 'artisans') {
      return c;
    }
    return 'all';
  })();

  const [search, setSearch] = useState('');
  const [clusterFilter, setClusterFilter] = useState<'all' | ClusterId>(initialCluster);
  const [poleFilters, setPoleFilters] = useState<Record<number, string>>({});

  const allProfiles = useMemo(() => getAllProfiles(profileOverrides), [profileOverrides]);
  const sortedDims = useMemo(
    () => [...(dimensions.length ? dimensions : DEFAULT_DIMENSIONS)].sort((a, b) => a.orderIndex - b.orderIndex),
    [dimensions]
  );

  const filteredProfiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allProfiles.filter((p) => {
      if (clusterFilter !== 'all' && p.clusterId !== clusterFilter) return false;

      for (const [idxStr, requiredLetter] of Object.entries(poleFilters)) {
        const idx = Number(idxStr);
        if (requiredLetter && p.code[idx] !== requiredLetter) return false;
      }

      if (q) {
        const hay = `${p.code} ${p.formattedCode} ${p.archetypeName} ${p.tagline} ${p.clusterName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [allProfiles, clusterFilter, poleFilters, search]);

  const togglePoleFilter = (dimIndex: number, letter: string) => {
    setPoleFilters((prev) => {
      const current = prev[dimIndex];
      if (current === letter) {
        const copy = { ...prev };
        delete copy[dimIndex];
        return copy;
      }
      return { ...prev, [dimIndex]: letter };
    });
  };

  const hasActiveFilters =
    clusterFilter !== 'all' || search.trim().length > 0 || Object.keys(poleFilters).length > 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <div className="space-y-2 max-w-2xl">
        <div className="text-xs font-medium text-blue-700 tracking-wide">
          64 Personality Profiles
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
          Personality Types Directory
        </h1>
        <p className="text-sm sm:text-base text-slate-600">
          Browse all 64 behavioral combinations generated across our six dimensions. Filter by archetype cluster or individual pole preferences.
        </p>
      </div>

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="flex flex-col md:flex-row gap-4 justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by code (e.g. OALSDV) or archetype name..."
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setClusterFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                clusterFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              All 64
            </button>
            {(Object.keys(CLUSTER_CATALOG) as ClusterId[]).map((cid) => (
              <button
                key={cid}
                type="button"
                onClick={() => setClusterFilter(cid)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  clusterFilter === cid ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {CLUSTER_CATALOG[cid].name}
              </button>
            ))}
          </div>
        </div>

        {/* 6 Dimension Pole Filters */}
        <div className="pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {sortedDims.map((dim, idx) => {
            const activeLetter = poleFilters[idx];
            return (
              <div key={dim.id} className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-500 truncate">
                  {dim.shortName}
                </div>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-md border border-slate-200">
                  <button
                    type="button"
                    onClick={() => togglePoleFilter(idx, dim.poleACode)}
                    className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer truncate ${
                      activeLetter === dim.poleACode
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    {dim.poleACode} · {dim.poleALabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePoleFilter(idx, dim.poleBCode)}
                    className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer truncate ${
                      activeLetter === dim.poleBCode
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    {dim.poleBCode} · {dim.poleBLabel}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
          <span>Showing {filteredProfiles.length} of 64 profiles</span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setClusterFilter('all');
                setPoleFilters({});
              }}
              className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-800 font-medium cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Grid of 64 Types */}
      {filteredProfiles.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900">No personality profiles match these filters.</p>
          <p className="text-xs text-slate-500">Try clearing one or more dimension filters or broadening your search.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProfiles.map((profile) => (
            <button
              key={profile.code}
              type="button"
              onClick={() => navigate(`/types/${profile.code}`)}
              className="bg-white border border-slate-200 hover:border-blue-400 rounded-xl p-5 text-left transition-colors flex flex-col justify-between space-y-4 cursor-pointer"
            >
              <div className="flex items-start gap-4">
                <TypeEmblem code={profile.code} size={52} className="shrink-0" />
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-mono text-slate-500">
                    {profile.formattedCode} · {profile.clusterName}
                  </div>
                  <h2 className="font-display text-base font-bold text-slate-900 truncate">
                    {profile.archetypeName}
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                    {profile.tagline}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span className="truncate">{profile.traits.slice(0, 3).join(' · ')}</span>
                <span className="font-semibold text-blue-700 shrink-0 ml-2">View profile</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
