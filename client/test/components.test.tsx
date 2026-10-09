import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PublicQuestion } from '../../shared/src/types';
import { Markdown } from '../src/components/Markdown';
import { toLatex } from '../src/components/MathInput';
import { QuestionCard } from '../src/components/QuestionCard';
import { dictionaries, I18nProvider } from '../src/i18n';

const mcq: PublicQuestion = {
  id: 'q1',
  type: 'mcq',
  prompt: 'Which is bigger?',
  options: ['1/3', '1/6'],
  difficulty: 2,
  concept: 'Comparing fractions',
  hintsAvailable: 1,
  hintsShown: [],
  solution: null,
  status: 'open',
};

describe('QuestionCard', () => {
  it('submits the selected option index with optional confidence', async () => {
    const onSubmit = vi.fn();
    render(
      <I18nProvider lang="en">
        <QuestionCard q={mcq} busy={false} onSubmit={onSubmit} onHint={vi.fn()} onReveal={vi.fn()} />
      </I18nProvider>,
    );
    const check = screen.getByRole('button', { name: /Check answer/ });
    expect(check).toBeDisabled();
    await userEvent.click(screen.getByLabelText(/1\/3/));
    await userEvent.click(screen.getByRole('button', { name: '4' }));
    await userEvent.click(check);
    expect(onSubmit).toHaveBeenCalledWith('0', 4, expect.any(Number));
  });

  it('shows hints, disables the hint button when none remain, and hides help in exams', async () => {
    const onHint = vi.fn();
    const { rerender } = render(
      <I18nProvider lang="en">
        <QuestionCard q={{ ...mcq, hintsShown: ['Think about pizza slices'] }} busy={false} onSubmit={vi.fn()} onHint={onHint} onReveal={vi.fn()} />
      </I18nProvider>,
    );
    expect(screen.getByText(/Think about pizza slices/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hint/ })).toBeDisabled();
    rerender(
      <I18nProvider lang="en">
        <QuestionCard q={mcq} busy={false} allowHelp={false} onSubmit={vi.fn()} onHint={onHint} onReveal={vi.fn()} />
      </I18nProvider>,
    );
    expect(screen.queryByRole('button', { name: /Hint/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Show solution/ })).toBeNull();
  });

  it('shows the solution only when the server provides it', () => {
    render(
      <I18nProvider lang="en">
        <QuestionCard q={{ ...mcq, status: 'revealed', solution: 'Thirds are bigger.' }} busy={false} onSubmit={vi.fn()} onHint={vi.fn()} onReveal={vi.fn()} />
      </I18nProvider>,
    );
    expect(screen.getByText('Thirds are bigger.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Check answer/ })).toBeNull();
  });
});

describe('Markdown', () => {
  it('renders LaTeX and does not render raw HTML from the model', () => {
    const { container } = render(<Markdown>{'Area $\\frac{1}{2}$ <img src=x onerror="alert(1)"> <script>alert(1)</script>'}</Markdown>);
    expect(container.querySelector('.katex')).not.toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
  });

  it('draws chart blocks as SVG and ignores javascript: links', () => {
    const md = '```chart\n{"type":"bar","labels":["A","B"],"values":[1,2]}\n```\n\n[click](javascript:alert(1))';
    const { container } = render(<Markdown>{md}</Markdown>);
    expect(container.querySelector('svg rect')).not.toBeNull();
    expect(container.querySelector('a')?.getAttribute('href')).toBeNull();
  });
});

describe('i18n', () => {
  it('switches the document direction for Arabic', () => {
    render(<I18nProvider lang="ar">x</I18nProvider>);
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
  });

  it('has the same keys in English and Arabic', () => {
    const keys = (o: object, p = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : typeof v === 'string' ? [`${p}${k}`] : []));
    expect(keys(dictionaries.ar).sort()).toEqual(keys(dictionaries.en).sort());
  });
});

describe('math input preview', () => {
  it('converts plain notation to LaTeX', () => {
    expect(toLatex('3/4')).toBe('\\frac{3}{4}');
    expect(toLatex('x^2 + sqrt(2)')).toBe('x^{2} + \\sqrt{2}');
    expect(toLatex('2*pi')).toBe('2\\times \\pi');
  });
});
