import 'katex/dist/katex.min.css';
import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { VisualBlock } from './Charts';

/**
 * Renders tutor Markdown with LaTeX math. Raw HTML is not enabled, so model
 * output cannot inject markup or scripts.
 */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
        components={{
          code({ className, children: code, ...rest }) {
            const lang = /language-(\w+)/.exec(className ?? '')?.[1];
            if (lang === 'plotdata' || lang === 'chart') {
              const visual = <VisualBlock lang={lang} body={String(code)} />;
              if (visual) return visual;
            }
            return (
              <code className={className} {...rest}>
                {code}
              </code>
            );
          },
          a({ href, children: text }) {
            const safe = href && /^(https?:|mailto:)/.test(href) ? href : undefined;
            return (
              <a href={safe} target="_blank" rel="noopener noreferrer">
                {text}
              </a>
            );
          },
          table({ children: rows }) {
            return (
              <div style={{ overflowX: 'auto' }}>
                <table>{rows}</table>
              </div>
            );
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
