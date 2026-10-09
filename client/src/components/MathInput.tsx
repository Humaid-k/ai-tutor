import { useRef } from 'react';
import { useI18n } from '../i18n';
import { Markdown } from './Markdown';

const SYMBOLS: { label: string; insert: string; title: string }[] = [
  { label: '½', insert: '/', title: 'fraction a/b' },
  { label: 'x²', insert: '^2', title: 'square' },
  { label: 'xⁿ', insert: '^', title: 'power' },
  { label: '√', insert: 'sqrt()', title: 'square root' },
  { label: '×', insert: '*', title: 'multiply' },
  { label: '÷', insert: '/', title: 'divide' },
  { label: '( )', insert: '()', title: 'brackets' },
  { label: 'π', insert: 'pi', title: 'pi' },
  { label: '≤', insert: '<=', title: 'less or equal' },
  { label: '≥', insert: '>=', title: 'greater or equal' },
];

/** Converts plain learner math (2x^2 + sqrt(3)/4) to LaTeX for the preview. */
export function toLatex(s: string): string {
  return s
    .replace(/sqrt\(([^()]*)\)/g, '\\sqrt{$1}')
    .replace(/\bpi\b/g, '\\pi')
    .replace(/\*/g, '\\times ')
    .replace(/<=/g, '\\le ')
    .replace(/>=/g, '\\ge ')
    .replace(/\^(\d+|\([^)]*\))/g, (_, p: string) => `^{${p.replace(/^\(|\)$/g, '')}}`)
    .replace(/(\d+|\([^()]*\))\s*\/\s*(\d+|\([^()]*\))/g, (_, a: string, b: string) => `\\frac{${a.replace(/^\(|\)$/g, '')}}{${b.replace(/^\(|\)$/g, '')}}`);
}

export function MathInput({ value, onChange, id, onEnter }: { value: string; onChange: (v: string) => void; id: string; onEnter?: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLInputElement>(null);
  const insert = (s: string) => {
    const el = ref.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const next = value.slice(0, start) + s + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el?.focus();
      const caret = start + (s.endsWith('()') ? s.length - 1 : s.length);
      el?.setSelectionRange(caret, caret);
    });
  };
  return (
    <div className="stack" style={{ gap: '0.35rem' }}>
      <input
        ref={ref}
        id={id}
        type="text"
        dir="ltr"
        inputMode="text"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && onEnter) {
            e.preventDefault();
            onEnter();
          }
        }}
        placeholder="e.g. 3/4, 2x^2 + 1, sqrt(2)"
      />
      <div className="palette" role="toolbar" aria-label="math symbols">
        {SYMBOLS.map((s) => (
          <button key={s.label} type="button" className="btn small" title={s.title} aria-label={s.title} onClick={() => insert(s.insert)}>
            {s.label}
          </button>
        ))}
      </div>
      {value.trim() && (
        <div className="math-preview" aria-label={t.tutor.mathPreview}>
          <Markdown>{`$${toLatex(value)}$`}</Markdown>
        </div>
      )}
    </div>
  );
}
