import React, { useMemo } from 'react';
import katex from 'katex';

/**
 * MathText renders text containing LaTeX math formulas (delimited by $...$ or $$...$$)
 * and normal text with beautiful KaTeX typesetting.
 * It also auto-converts common powers like 2^2 or x^3 if written casually.
 */
export default function MathText({ text = '', className = '' }) {
  const renderedContent = useMemo(() => {
    if (!text) return '';

    // Split text by $...$ (inline math) and $$...$$ (display math)
    const regex = /(\$\$[\s\S]+?\$\$|\$[^\$]+?\$)/g;
    const parts = text.split(regex);

    return parts.map((part, index) => {
      if (part.startsWith('$$') && part.endsWith('$$')) {
        const math = part.slice(2, -2).trim();
        try {
          const html = katex.renderToString(math, { displayMode: true, throwOnError: false });
          return (
            <span 
              key={index} 
              className="my-2 block text-center overflow-x-auto" 
              dangerouslySetInnerHTML={{ __html: html }} 
            />
          );
        } catch (e) {
          return <span key={index}>{part}</span>;
        }
      } else if (part.startsWith('$') && part.endsWith('$')) {
        const math = part.slice(1, -1).trim();
        try {
          const html = katex.renderToString(math, { displayMode: false, throwOnError: false });
          return (
            <span 
              key={index} 
              className="inline-math px-0.5" 
              dangerouslySetInnerHTML={{ __html: html }} 
            />
          );
        } catch (e) {
          return <span key={index}>{part}</span>;
        }
      } else {
        // Plain text: handle basic casual exponents like 2^2, x^2 if not in math mode
        // For example: 2^2 -> $2^2$
        const casualMathRegex = /([a-zA-Z0-9]+)\^([a-zA-Z0-9]+)/g;
        if (casualMathRegex.test(part)) {
          const formatted = part.replace(casualMathRegex, (_, base, exp) => {
            try {
              return katex.renderToString(`${base}^{${exp}}`, { displayMode: false, throwOnError: false });
            } catch {
              return `${base}<sup>${exp}</sup>`;
            }
          });
          return <span key={index} dangerouslySetInnerHTML={{ __html: formatted }} />;
        }
        return <span key={index}>{part}</span>;
      }
    });
  }, [text]);

  return <span className={className}>{renderedContent}</span>;
}
