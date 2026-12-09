import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

/**
 * Multi-select Service Category dropdown storing selected values in an array.
 */
export function MultiCategoryDropdown({
  options,
  selected = [],
  onChange,
  placeholder = 'Select Service Category...',
  buttonClassName = '',
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const normalizedOptions = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  function toggleValue(value) {
    const exists = selected.includes(value);
    const next = exists ? selected.filter((item) => item !== value) : [...selected, value];
    onChange(next);
  }

  const displayText =
    selected.length > 0
      ? normalizedOptions
          .filter((opt) => selected.includes(opt.value))
          .map((opt) => opt.label)
          .join(', ') || selected.join(', ')
      : placeholder;

  return (
    <div ref={containerRef} className="relative w-full min-w-0">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex w-full min-w-0 items-center justify-between gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-left text-xs transition focus:border-orbis-blue-500 focus:bg-white focus:outline-none sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm ${buttonClassName}`}
      >
        <span
          className={`min-w-0 flex-1 truncate ${
            selected.length > 0 ? 'font-medium text-slate-900' : 'text-slate-400'
          }`}
        >
          {displayText}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
            open ? 'rotate-180 text-orbis-blue-600' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-multiselectable="true"
          className="absolute left-0 z-30 mt-1.5 w-full min-w-[210px] max-w-[calc(100vw-3rem)] rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg ring-1 ring-orbis-blue-100 sm:right-0 sm:min-w-[220px]"
        >
          <div className="max-h-56 space-y-0.5 overflow-y-auto">
            {normalizedOptions.map((opt) => {
              const isSelected = selected.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => toggleValue(opt.value)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition ${
                    isSelected
                      ? 'bg-orbis-blue-50 text-orbis-blue-900'
                      : 'text-slate-700 hover:bg-orbis-gold-50/70'
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                      isSelected
                        ? 'border-orbis-blue-600 bg-orbis-blue-600 text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                  </span>
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-1 flex items-center justify-between border-t border-slate-100 px-2 pt-1.5 text-[11px]">
            <span className="font-semibold text-orbis-blue-700">
              {selected.length} selected
            </span>
            <div className="flex items-center gap-2">
              {selected.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className="font-semibold text-slate-500 hover:text-rose-600"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="orbis-btn-primary rounded-lg px-2.5 py-1 font-semibold text-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
