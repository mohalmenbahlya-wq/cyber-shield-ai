import React from 'react';

function renderInline(text, keyPrefix = 'i') {
  const tokens = String(text || '').split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, idx) => {
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong key={`${keyPrefix}-${idx}`} className="font-bold text-slate-950 dark:text-white">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code
          key={`${keyPrefix}-${idx}`}
          dir="ltr"
          className="px-1.5 py-0.5 mx-0.5 rounded-md bg-slate-200/80 dark:bg-white/10 font-mono text-[0.88em] text-blue-700 dark:text-cyan-200"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-${idx}`}>{tok}</React.Fragment>;
  });
}

// Safe React Markdown renderer (NO dangerouslySetInnerHTML)
export function AiMessageContent({ text = '' }) {
  const normalized = String(text || '').replace(/\r\n/g, '\n');
  const blocks = normalized.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2.5 leading-relaxed">
      {blocks.map((block, bIdx) => {
        if (block.startsWith('```') && block.endsWith('```')) {
          const inner = block.slice(3, -3).replace(/^[a-zA-Z0-9_-]*\n/, '');
          return (
            <pre
              key={`code-${bIdx}`}
              dir="ltr"
              className="overflow-x-auto rounded-xl bg-[#050411] border border-purple-500/30 p-3 text-xs font-mono text-cyan-200"
            >
              <code>{inner.trim()}</code>
            </pre>
          );
        }

        const lines = block.split('\n');
        const elements = [];
        let listItems = [];
        let listType = null;

        const flushList = (keySeed) => {
          if (!listItems.length) return;
          if (listType === 'ol') {
            elements.push(
              <ol key={`ol-${bIdx}-${keySeed}`} className="space-y-1.5 ps-1">
                {listItems.map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="mt-0.5 w-5 h-5 rounded-md bg-cyan-500/15 border border-cyan-400/30 text-cyan-700 dark:text-cyan-300 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                      {item.marker || i + 1}
                    </span>
                    <span className="flex-1">{renderInline(item.text, `ol-${bIdx}-${keySeed}-${i}`)}</span>
                  </li>
                ))}
              </ol>
            );
          } else {
            elements.push(
              <ul key={`ul-${bIdx}-${keySeed}`} className="space-y-1.5 ps-1">
                {listItems.map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-purple-500 dark:bg-cyan-400 shrink-0" />
                    <span className="flex-1">{renderInline(item.text, `ul-${bIdx}-${keySeed}-${i}`)}</span>
                  </li>
                ))}
              </ul>
            );
          }
          listItems = [];
          listType = null;
        };

        lines.forEach((rawLine, lIdx) => {
          const line = rawLine.trim();
          if (!line) {
            flushList(lIdx);
            return;
          }

          if (/^###?\s+/.test(line)) {
            flushList(lIdx);
            elements.push(
              <h4 key={`h-${bIdx}-${lIdx}`} className="font-display font-bold text-sm sm:text-[15px] text-slate-900 dark:text-amber-200 pt-1">
                {renderInline(line.replace(/^###?\s+/, ''), `h-${bIdx}-${lIdx}`)}
              </h4>
            );
            return;
          }

          if (/^[-*_]{3,}$/.test(line)) {
            flushList(lIdx);
            elements.push(<hr key={`hr-${bIdx}-${lIdx}`} className="border-slate-200 dark:border-white/10 my-1" />);
            return;
          }

          const numMatch = line.match(/^(\d+)[.)]\s+(.*)$/);
          if (numMatch) {
            if (listType && listType !== 'ol') flushList(lIdx);
            listType = 'ol';
            listItems.push({ marker: numMatch[1], text: numMatch[2] });
            return;
          }

          const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
          if (bulletMatch) {
            if (listType && listType !== 'ul') flushList(lIdx);
            listType = 'ul';
            listItems.push({ text: bulletMatch[1] });
            return;
          }

          flushList(lIdx);
          elements.push(
            <p key={`p-${bIdx}-${lIdx}`}>
              {renderInline(line, `p-${bIdx}-${lIdx}`)}
            </p>
          );
        });

        flushList('end');
        return <React.Fragment key={`blk-${bIdx}`}>{elements}</React.Fragment>;
      })}
    </div>
  );
}
