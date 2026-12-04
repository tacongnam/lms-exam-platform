'use client';

import * as React from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

/**
 * Renders HTML with embedded inline ($...$) and display ($$...$$) LaTeX expressions
 * directly inside the same content string.
 */
function renderMixedHtmlAndLatex(input: string): string {
  if (!input) return '';

  // 1. Replace display math $$...$$ first
  let out = input.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr: string) => {
    try {
      return katex.renderToString(expr.trim(), { throwOnError: false, displayMode: true });
    } catch {
      return expr;
    }
  });

  // 2. Replace inline math $...$
  out = out.replace(/\$([^$\n]+?)\$/g, (_, expr: string) => {
    try {
      return katex.renderToString(expr.trim(), { throwOnError: false, displayMode: false });
    } catch {
      return expr;
    }
  });

  return out;
}

export function MathContent({
  html,
  latex,
  inline = false,
}: {
  html: string;
  latex?: string | null;
  inline?: boolean;
}) {
  const rendered = React.useMemo(() => {
    const combined = latex ? `${html}\n$$${latex}$$` : html;
    return renderMixedHtmlAndLatex(combined);
  }, [html, latex]);

  if (inline) {
    return (
      <span
        className="prose prose-sm dark:prose-invert max-w-none break-words inline [&>p]:inline"
        dangerouslySetInnerHTML={{ __html: rendered }}
      />
    );
  }

  return (
    <div
      className="prose prose-sm dark:prose-invert max-w-none break-words"
      dangerouslySetInnerHTML={{ __html: rendered }}
    />
  );
}
