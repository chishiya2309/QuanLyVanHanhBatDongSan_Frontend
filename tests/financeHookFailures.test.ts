import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useDashboardOverview } from '../src/hooks/useDashboardOverview';
import { useManualCashForm } from '../src/hooks/useManualCashForm';
import * as dashboard from '../src/services/dashboardApi';
import * as cash from '../src/services/cashLedgerApi';
import * as properties from '../src/services/propertiesApi';
import { AuthApiError } from '../src/services/authErrors';

it.each([
  ['ngày bắt đầu', 'fromDate'],
  ['ngày kết thúc', 'toDate'],
  ['Khu vực', 'scope'],
  ['invalid query', 'form'],
])('keeps the rejected dashboard filter out of navigation for %s', async (reason, key) => {
  const before = window.location.href;
  vi.spyOn(dashboard, 'fetchDashboardFilterOptions').mockResolvedValue({ areas: [], buildings: [] });
  vi.spyOn(dashboard, 'fetchDashboardSummary').mockRejectedValue(new dashboard.DashboardApiError(400, reason));
  vi.spyOn(dashboard, 'fetchDashboardCharts').mockRejectedValue(new dashboard.DashboardApiError(404, 'secondary'));
  const { result } = renderHook(() => useDashboardOverview(true));
  await waitFor(() => expect(result.current.fieldErrors).toEqual({ [key]: reason }));
  expect(result.current.appliedFilter).toBeNull();
  expect(window.location.href).toBe(before);
});

it('keeps panel retries independent and handles loss of dashboard access', async () => {
  const forbidden = new dashboard.DashboardApiError(403, 'forbidden');
  vi.spyOn(dashboard, 'fetchDashboardFilterOptions').mockResolvedValue({ areas: [], buildings: [] });
  vi.spyOn(dashboard, 'fetchDashboardSummary')
    .mockRejectedValueOnce(new dashboard.DashboardApiError(500, 'summary'))
    .mockRejectedValueOnce(new Error('retry summary')).mockRejectedValue(forbidden);
  vi.spyOn(dashboard, 'fetchDashboardCharts')
    .mockRejectedValueOnce(new dashboard.DashboardApiError(500, 'chart'))
    .mockRejectedValueOnce(new Error('retry chart')).mockRejectedValue(forbidden);
  const { result } = renderHook(() => useDashboardOverview(true));
  await waitFor(() => expect(result.current.summaryError).toBe('summary'));
  await act(result.current.retryCharts);
  expect(result.current.chartsError).toBe('retry chart');
  expect(result.current.summaryError).toBe('summary');
  await act(result.current.retrySummary);
  expect(result.current.summaryError).toBe('retry summary');
  await act(result.current.resetDefault);
  expect(result.current.forbidden).toBe(true);
  expect(result.current.summaryLoading || result.current.chartsLoading).toBe(false);
});

it('clears dependent cash filters and releases staged images even when discard fails', async () => {
  vi.spyOn(properties, 'getAreas').mockResolvedValue([]);
  const buildings = vi.spyOn(properties, 'getBuildings').mockRejectedValue(new Error('offline'));
  const rooms = vi.spyOn(properties, 'getRoomsByBuilding').mockResolvedValue([]);
  vi.spyOn(cash, 'fetchManualCashInit').mockResolvedValue({
    idempotencyKey: 'key',
    categories: [{ code: 'REPAIR', name: 'Repair', direction: 'OUT', affectsProfit: true }],
    fundingSources: [
      { id: 'cash', name: 'Cash', type: 'CASH', availableBalance: 1n },
      { id: 'bank', name: 'Bank', type: 'BANK', availableBalance: 1n },
    ],
  });
  const expired = vi.fn();
  const { result } = renderHook(() => useManualCashForm(true, vi.fn(), vi.fn(), expired));
  await waitFor(() => expect(result.current.sourceId).toBe('cash'));
  await act(async () => result.current.setAreaId('a'));
  expect(buildings).toHaveBeenCalledOnce();
  await act(async () => result.current.setBuildingId('b'));
  expect(rooms).toHaveBeenCalledWith('b');
  act(() => result.current.setRoomId('r'));
  await act(async () => {
    result.current.setAreaId('new');
    result.current.setSourceId('bank');
  });
  expect(result.current).toMatchObject({ roomId: '', buildingId: '', method: 'BANK_TRANSFER' });
  const file = new File(['png'], 'a.png', { type: 'image/png' });
  vi.spyOn(cash, 'stageManualAttachments')
    .mockResolvedValueOnce([{ tempId: 'tmp', fileName: file.name, fileSize: file.size, contentType: file.type, previewUrl: '' }])
    .mockRejectedValueOnce(new Error('file rejected'))
    .mockRejectedValueOnce(new AuthApiError(401, 'expired'));
  vi.spyOn(cash, 'fetchStagedAttachmentPreviewUrl').mockResolvedValue('blob:image');
  const discard = vi.spyOn(cash, 'discardStagedAttachments').mockRejectedValue(new Error('offline'));
  await act(() => result.current.uploadFiles([file]));
  act(() => result.current.removeAttachment('tmp'));
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:image');
  expect(discard).toHaveBeenCalledWith(['tmp']);
  expect(result.current.attachments).toEqual([]);
  await act(() => result.current.uploadFiles([file]));
  expect(result.current.fieldErrors.attachments).toBe('file rejected');
  await act(() => result.current.uploadFiles([file]));
  expect(expired).toHaveBeenCalledWith('expired');
  expect(result.current.uploadingFiles).toBe(false);
});
