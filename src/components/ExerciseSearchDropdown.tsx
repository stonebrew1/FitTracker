import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import type { ExerciseCatalogItem } from '../types';

interface ExerciseSearchDropdownProps {
  catalog: ExerciseCatalogItem[];
  value: string;
  onChange: (exerciseName: string) => void;
  placeholder?: string;
}

export function ExerciseSearchDropdown({
  catalog,
  value,
  onChange,
  placeholder = 'Пошук вправи',
}: ExerciseSearchDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery(value);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open, value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || (value && q === value.trim().toLowerCase())) {
      return catalog;
    }
    return catalog.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.muscleGroup?.toLowerCase().includes(q) ?? false) ||
        (item.info?.toLowerCase().includes(q) ?? false)
    );
  }, [catalog, query, value]);

  const handleSelect = (item: ExerciseCatalogItem) => {
    onChange(item.name);
    setQuery(item.name);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative flex-1">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
          strokeWidth={1.5}
          style={{ color: 'var(--text-muted)' }}
        />
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          className="input-field pr-16 pl-10 text-sm"
          placeholder={placeholder}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            if (e.target.value === '') onChange('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              setQuery(value);
            }
          }}
        />
        <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5">
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                onChange('');
                setOpen(true);
              }}
              aria-label="Очистити пошук"
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-label="Розкрити список вправ"
            className="flex h-8 w-8 items-center justify-center rounded-lg"
            style={{ color: 'var(--text-muted)' }}
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
              strokeWidth={1.5}
            />
          </button>
        </div>
      </div>

      {open && (
        <div
          role="listbox"
          className="modal-sheet absolute right-0 left-0 z-40 mt-1.5 max-h-60 overflow-y-auto rounded-[14px] border p-1"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          {filtered.length === 0 ? (
            <p className="px-3 py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              За запитом «{query}» нічого не знайдено
            </p>
          ) : (
            filtered.map((item) => {
              const selected = item.name === value;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => handleSelect(item)}
                  className="flex min-h-11 w-full flex-col justify-center rounded-[10px] px-3 py-2 text-left transition-colors duration-150"
                  style={{
                    backgroundColor: selected ? 'var(--accent)' : 'transparent',
                    color: selected ? 'var(--accent-text)' : 'var(--text)',
                  }}
                >
                  <span className="text-sm font-medium leading-snug">{item.name}</span>
                  {(item.muscleGroup || item.info) && (
                    <span
                      className="mt-0.5 line-clamp-1 text-xs"
                      style={{
                        color: selected ? 'var(--accent-text)' : 'var(--text-muted)',
                        opacity: selected ? 0.85 : 1,
                      }}
                    >
                      {[item.muscleGroup, item.info].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
