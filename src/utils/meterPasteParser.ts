import type { MeterItem } from '../types/meterReading';

export interface MeterPasteMatch {
  item: MeterItem;
  endIndex: string;
}

export interface MeterPasteResult {
  matched: MeterPasteMatch[];
  unmatchedLines: string[];
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeDecimal(raw: string): string | null {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return null;
  // Support Vietnamese comma decimal (e.g. "125,5" -> "125.5") when only one comma and no dot
  const normalized = cleaned.includes(',') && !cleaned.includes('.')
    ? cleaned.replace(',', '.')
    : cleaned;
  return /^\d+(\.\d+)?$/.test(normalized) ? normalized : null;
}

function splitColumns(line: string): string[] {
  if (line.includes('\t')) return line.split('\t').map((part) => part.trim());
  if (line.includes(';')) return line.split(';').map((part) => part.trim());
  return line.split(',').map((part) => part.trim());
}

function isHeaderRow(cols: string[]): boolean {
  const first = normalizeToken(cols[0] ?? '');
  return (
    first === 'phòng' ||
    first === 'phong' ||
    first === 'mã phòng' ||
    first === 'ma phong' ||
    first === 'room' ||
    first === 'roomcode'
  );
}

/**
 * Parses pasted TSV/CSV rows from Excel or Google Sheets against editable MeterItems.
 * Supported column layouts:
 * - 2 columns: [roomCode, endIndex]
 * - 3 columns: [roomCode, serviceName, endIndex]
 */
export function parseMeterPaste(text: string, items: MeterItem[]): MeterPasteResult {
  const editableItems = items.filter((item) => item.canCreate && !item.readingId);
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const matched: MeterPasteMatch[] = [];
  const unmatchedLines: string[] = [];
  const seenKeys = new Set<string>();

  for (const line of lines) {
    const cols = splitColumns(line);
    if (cols.length < 2) {
      unmatchedLines.push(line);
      continue;
    }
    if (isHeaderRow(cols)) {
      continue;
    }

    const rawRoom = cols[0].replace(/^phòng\s+/i, '');
    const roomKey = normalizeToken(rawRoom);
    const hasServiceCol = cols.length >= 3;
    const serviceKey = hasServiceCol ? normalizeToken(cols[1]) : '';
    const endIndex = normalizeDecimal(hasServiceCol ? cols[2] : cols[1]);

    if (!roomKey || endIndex === null) {
      unmatchedLines.push(line);
      continue;
    }

    const candidates = editableItems.filter((item) => {
      if (normalizeToken(item.roomCode) !== roomKey) return false;
      if (serviceKey && !normalizeToken(item.serviceName).includes(serviceKey)) return false;
      return true;
    });

    if (candidates.length === 0) {
      unmatchedLines.push(line);
      continue;
    }

    // Match the first candidate not yet filled (supports pasting multiple services for the same room)
    const target = candidates.find((item) => !seenKeys.has(`${item.periodId}:${item.requirementId}`)) ?? candidates[0];
    const targetKey = `${target.periodId}:${target.requirementId}`;
    seenKeys.add(targetKey);
    matched.push({ item: target, endIndex });
  }

  return { matched, unmatchedLines };
}
