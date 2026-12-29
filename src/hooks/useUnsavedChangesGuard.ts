import { useEffect } from 'react';

export const DEFAULT_UNSAVED_WARNING =
  'Bạn có dữ liệu đang nhập chưa lưu. Bạn có chắc muốn rời khỏi trang này không?';

/**
 * Protects users from accidentally losing unsaved form input when closing or refreshing the browser tab.
 */
export function useUnsavedChangesGuard(
  isDirty: boolean,
  message: string = DEFAULT_UNSAVED_WARNING,
): void {
  useEffect(() => {
    if (!isDirty) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = message;
      return message;
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty, message]);
}
