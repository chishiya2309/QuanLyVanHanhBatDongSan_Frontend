import React, { useId, useState } from 'react';
import './commonUx.css';

export interface PlainLanguageTerm {
  term: string;
  meaning: string;
}

interface PlainLanguageHintProps {
  buttonLabel?: string;
  summary?: string;
  terms?: PlainLanguageTerm[];
  defaultOpen?: boolean;
}

export const PlainLanguageHint: React.FC<PlainLanguageHintProps> = ({
  buttonLabel = 'Giải thích các mục dễ hiểu',
  summary,
  terms = [],
  defaultOpen = false,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <div className="plh-wrap">
      <button
        type="button"
        className="plh-trigger"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span aria-hidden="true">?</span>
        <span>{open ? 'Ẩn giải thích' : buttonLabel}</span>
      </button>

      {open && (
        <div id={panelId} className="plh-panel" role="region" aria-label={buttonLabel}>
          {summary && <p style={{ marginBottom: terms.length > 0 ? '8px' : 0 }}>{summary}</p>}
          {terms.length > 0 && (
            <ul className="plh-list">
              {terms.map((item) => (
                <li key={item.term}>
                  <strong>{item.term}:</strong> {item.meaning}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
