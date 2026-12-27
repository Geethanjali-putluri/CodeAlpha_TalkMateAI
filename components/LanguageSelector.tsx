'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, Sparkles, X } from 'lucide-react';
import { AUTO_DETECT_OPTION, SUPPORTED_LANGUAGES, type LanguageOption } from '@/lib/languages';

interface LanguageSelectorProps {
  value: string;
  onChange: (code: string) => void;
  includeAuto?: boolean;
  label: string;
  detectedCode?: string;
}

export function LanguageSelector({
  value,
  onChange,
  includeAuto = false,
  label,
  detectedCode,
}: LanguageSelectorProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const options: LanguageOption[] = useMemo(
    () => (includeAuto ? [AUTO_DETECT_OPTION, ...SUPPORTED_LANGUAGES] : SUPPORTED_LANGUAGES),
    [includeAuto]
  );

  const selected = useMemo(
    () => options.find((opt) => opt.code.toLowerCase() === value.toLowerCase()) ?? options[0],
    [options, value]
  );

  const detectedOption = useMemo(
    () =>
      detectedCode
        ? SUPPORTED_LANGUAGES.find(
            (opt) =>
              opt.code.toLowerCase() === detectedCode.toLowerCase() ||
              opt.code.toLowerCase().split('-')[0] === detectedCode.toLowerCase().split('-')[0]
          )
        : undefined,
    [detectedCode]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.name.toLowerCase().includes(q) ||
        opt.nativeName.toLowerCase().includes(q) ||
        opt.code.toLowerCase().includes(q)
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    window.setTimeout(() => searchInputRef.current?.focus(), 20);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const handleSelect = (code: string) => {
    onChange(code);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 max-w-full"
      >
        <span className="truncate whitespace-nowrap">
          {selected.code === 'auto' && detectedOption
            ? `Auto · ${detectedOption.name}`
            : selected.name}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={label}
          className="absolute left-0 top-full z-40 mt-2 w-[272px] sm:w-[300px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 dark:border-slate-700/80 dark:bg-[#131A2D] dark:shadow-black/40"
        >
          <div className="flex items-center gap-2 border-b border-slate-200/80 px-3 py-2.5 dark:border-slate-800">
            <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search languages..."
              aria-label="Search languages"
              className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="rounded-md p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <ul
            role="listbox"
            className="max-h-72 overflow-y-auto py-1.5 tm-scroll"
          >
            {filtered.length === 0 ? (
              <li className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No languages match &ldquo;{query}&rdquo;
              </li>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.code.toLowerCase() === selected.code.toLowerCase();
                return (
                  <li key={opt.code} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => handleSelect(opt.code)}
                      className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm transition-colors ${
                        isSelected
                          ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                          : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {opt.code === 'auto' && (
                          <Sparkles className="h-3.5 w-3.5 shrink-0 text-violet-500" aria-hidden="true" />
                        )}
                        <span className="min-w-0">
                          <span className="block font-medium truncate">{opt.name}</span>
                          <span className="block text-xs text-slate-400 dark:text-slate-500 truncate">
                            {opt.nativeName}
                          </span>
                        </span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        {opt.code !== 'auto' && (
                          <span className="font-mono text-[11px] uppercase text-slate-400 dark:text-slate-500">
                            {opt.code}
                          </span>
                        )}
                        {isSelected && <Check className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
