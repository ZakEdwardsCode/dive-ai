"use client";

import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownProps {
  children: string;
  streaming?: boolean;
}

function TableWrap({ children }: { children?: ReactNode }) {
  return <div className="md-table-wrap">{children}</div>;
}

export default function Markdown({ children, streaming = false }: MarkdownProps) {
  return (
    <div className={`md${streaming ? " md--streaming" : ""}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ children: linkChildren, ...props }) => (
            <a {...props} target="_blank" rel="noopener noreferrer">
              {linkChildren}
            </a>
          ),
          table: ({ children: tableChildren }) => (
            <TableWrap>
              <table>{tableChildren}</table>
            </TableWrap>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
