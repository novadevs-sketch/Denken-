import katex from 'katex';
import { Fragment, useEffect, useRef } from 'react';

function KatexNode({ tex, displayMode }: { tex: string; displayMode: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    katex.render(tex, ref.current, {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  }, [tex, displayMode]);

  return (
    <span
      ref={ref}
      className={displayMode ? 'my-3 block overflow-x-auto py-1 text-center' : 'inline-block px-0.5 align-middle'}
    />
  );
}

export function decodeBasicHtmlToText(htmlOrText: string): string {
  if (!htmlOrText) return '';
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlOrText, 'text/html');
  return doc.body.textContent || htmlOrText;
}

export function MathText({ text, className = '' }: { text: string; className?: string }) {
  const tokens = text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);

  return (
    <span className={className}>
      {tokens.map((token, idx) => {
        if (token.startsWith('$$') && token.endsWith('$$') && token.length > 4) {
          return <KatexNode key={idx} tex={token.slice(2, -2).trim()} displayMode={true} />;
        }
        if (token.startsWith('$') && token.endsWith('$') && token.length > 2) {
          return <KatexNode key={idx} tex={token.slice(1, -1).trim()} displayMode={false} />;
        }
        return <Fragment key={idx}>{token}</Fragment>;
      })}
    </span>
  );
}
