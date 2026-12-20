import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { DocumentTemplatesPage } from '../src/components/templates/DocumentTemplatesPage';
import { ok } from './apiMock';

async function openTemplates() {
  const template = {
    id: 't1', name: 'Sample', type: 'DEPOSIT_CONTRACT', typeDisplay: 'Đặt cọc', active: true,
    isDefault: false, currentVersionNo: 1, currentFileName: 'sample.docx', currentFileSize: 2048,
  };
  const change = vi.fn();
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const path = new URL(String(input), location.origin).pathname.replace('/api/v1', '');
    switch (path) {
      case '/auth/csrf': return ok({ token: 'csrf', headerName: 'X-CSRF-TOKEN' });
      case '/document-templates': return ok([{ ...template }]);
      case '/document-templates/supported-variables': return ok([
        { key: '{room}', description: 'Mã phòng' }, { key: '{price}', description: 'Giá thuê' },
      ]);
      case '/document-templates/t1':
        if (init.method === 'PUT') {
          const body = JSON.parse(String(init.body));
          change(body);
          template.name = body.name;
        }
        return ok(template);
      case '/document-templates/validate-file':
        return ok({ detectedVariables: ['room'], unsupportedVariables: [], missingRequiredVariables: [], valid: true });
      case '/document-templates/t1/versions':
        change(init.body);
        template.currentVersionNo++;
        return ok({ versionNo: template.currentVersionNo });
      case '/document-templates/t1/default':
        template.isDefault = true;
        return ok(template);
      case '/document-templates/t1/deactivate':
      case '/document-templates/t1/activate':
        template.active = path.endsWith('/activate');
        return ok(template);
      default: throw new Error(path);
    }
  });
  render(<DocumentTemplatesPage />);
  await screen.findByText('Sample');
  return change;
}

it('rejects blank names and refreshes the template after a rename', async () => {
  const change = await openTemplates();
  fireEvent.click(screen.getByTitle(/Chỉnh sửa tên/));
  const name = await screen.findByDisplayValue('Sample');
  fireEvent.change(name, { target: { value: '  ' } });
  fireEvent.click(screen.getByText('Lưu thay đổi'));
  await screen.findByText('Vui lòng nhập tên mẫu tài liệu');
  expect(change).not.toHaveBeenCalled();
  fireEvent.change(name, { target: { value: '  New name  ' } });
  fireEvent.click(screen.getByText('Lưu thay đổi'));
  await screen.findByText('New name');
  expect(change).toHaveBeenCalledWith(expect.objectContaining({ name: 'New name' }));
});

it('validates replacement files and saves a trimmed revision note', async () => {
  const change = await openTemplates();
  fireEvent.click(screen.getByTitle(/Tải lên tệp mẫu mới/));
  const input = screen.getByRole('dialog').querySelector('input[type="file"]')!;
  fireEvent.change(input, { target: { files: [new File(['bad'], 'bad.txt')] } });
  expect(screen.getByText(/Định dạng tệp không được hỗ trợ/)).toBeTruthy();
  expect(change).not.toHaveBeenCalled();
  const file = new File(['fixture'], 'revision.docx');
  fireEvent.change(input, { target: { files: [file] } });
  await screen.findByText(/Phát hiện 1 biến/);
  fireEvent.change(screen.getByPlaceholderText(/Cập nhật điều khoản/), { target: { value: '  Room info  ' } });
  fireEvent.click(screen.getByText('Xác nhận tạo phiên bản mới'));
  await screen.findByText('v2');
  const payload = change.mock.calls[0][0] as FormData;
  expect(payload.get('changeNote')).toBe('Room info');
  expect(payload.get('file')).toEqual(file);
});

it('requires confirmation to deactivate and permits reactivation', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
  await openTemplates();
  fireEvent.click(screen.getByTitle('Ngừng sử dụng mẫu biểu'));
  expect(confirm).toHaveBeenCalledOnce();
  expect(screen.getByText('Đang áp dụng')).toBeTruthy();
  fireEvent.click(screen.getByTitle('Ngừng sử dụng mẫu biểu'));
  fireEvent.click(await screen.findByTitle('Kích hoạt lại'));
  await screen.findByText('Đang áp dụng');
  fireEvent.click(screen.getByRole('checkbox'));
  await waitFor(() => expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true));
});

it('searches supported variables by description', async () => {
  await openTemplates();
  fireEvent.click(screen.getByText('Tra cứu mã biến'));
  await screen.findByText('{price}');
  fireEvent.change(screen.getByPlaceholderText(/Tìm biến/), { target: { value: 'PHÒNG' } });
  expect(screen.queryByText('{price}')).toBeNull();
  expect(screen.getByText('{room}')).toBeTruthy();
});
