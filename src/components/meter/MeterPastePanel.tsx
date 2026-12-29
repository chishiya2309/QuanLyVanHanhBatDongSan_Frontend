import React, { useMemo, useState } from 'react';
import type { MeterItem } from '../../types/meterReading';
import { parseMeterPaste } from '../../utils/meterPasteParser';

interface MeterPastePanelProps {
  items: MeterItem[];
  disabled: boolean;
  onApply: (matches: { item: MeterItem; endIndex: string }[]) => void;
}

export const MeterPastePanel: React.FC<MeterPastePanelProps> = ({
  items,
  disabled,
  onApply,
}) => {
  const [rawText, setRawText] = useState('');
  const [appliedCount, setAppliedCount] = useState<number | null>(null);

  const parsed = useMemo(() => parseMeterPaste(rawText, items), [rawText, items]);

  const handleApply = () => {
    if (disabled || parsed.matched.length === 0) return;
    onApply(parsed.matched);
    setAppliedCount(parsed.matched.length);
  };

  return (
    <details className="mr-paste-panel">
      <summary>Dán nhanh chỉ số từ Excel / Google Sheets</summary>
      <div className="mr-paste-body">
        <p className="mr-field-help">
          Copy trực tiếp từ Excel hoặc Google Sheets theo 2 cột <strong>Mã phòng | Chỉ số cuối</strong> (hoặc 3 cột <strong>Mã phòng | Tên dịch vụ | Chỉ số cuối</strong>) rồi dán vào ô bên dưới.
        </p>
        <textarea
          className="mr-paste-textarea"
          rows={4}
          aria-label="Dán bảng chỉ số từ Excel hoặc Google Sheets"
          placeholder={'P101\t1250\nP102\t980\nP103\t1410'}
          value={rawText}
          disabled={disabled}
          onChange={(e) => {
            setRawText(e.target.value);
            setAppliedCount(null);
          }}
        />
        {rawText.trim().length > 0 && (
          <div className="mr-paste-summary" role="status">
            <span>
              Khớp <strong>{parsed.matched.length}</strong> dòng có thể điền
              {parsed.unmatchedLines.length > 0 ? ` · Bỏ qua ${parsed.unmatchedLines.length} dòng chưa khớp` : ''}.
            </span>
          </div>
        )}
        {appliedCount !== null && (
          <p className="mr-paste-applied" role="status">
            Đã điền và chọn lưu {appliedCount} mục vào bảng bên dưới. Kiểm tra lại rồi bấm &quot;Lưu các mục đã chọn&quot;.
          </p>
        )}
        <div className="mr-actions">
          <button
            type="button"
            className="mr-button mr-button--primary"
            disabled={disabled || parsed.matched.length === 0}
            onClick={handleApply}
          >
            Điền {parsed.matched.length > 0 ? `${parsed.matched.length} dòng ` : ''}vào bảng &amp; chọn lưu
          </button>
          {rawText.length > 0 && (
            <button
              type="button"
              className="mr-button"
              disabled={disabled}
              onClick={() => {
                setRawText('');
                setAppliedCount(null);
              }}
            >
              Xóa ô dán
            </button>
          )}
        </div>
      </div>
    </details>
  );
};
