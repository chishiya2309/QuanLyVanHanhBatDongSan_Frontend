import React, { useState } from 'react';
import './hostOnboardingGuide.css';

export const ONBOARDING_COLLAPSED_KEY = 'rentops:onboarding-collapsed';

interface HostOnboardingGuideProps {
  hasRooms: boolean;
  hasOccupiedRooms: boolean;
  onQuickSetupRooms: () => void;
  onNavigate: (path: string) => void;
}

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export const HostOnboardingGuide: React.FC<HostOnboardingGuideProps> = ({
  hasRooms,
  hasOccupiedRooms,
  onQuickSetupRooms,
  onNavigate,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(readCollapsed);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(ONBOARDING_COLLAPSED_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const steps = [
    {
      step: 1,
      title: 'Tạo danh sách phòng trọ',
      description: 'Tạo nhanh cả dãy phòng trệt trong 1 lần nhập, không cần tạo từng khu vực hay tầng.',
      actionLabel: hasRooms ? 'Tạo thêm dãy phòng' : 'Tạo nhanh dãy phòng',
      primary: !hasRooms,
      done: hasRooms,
      onAction: onQuickSetupRooms,
    },
    {
      step: 2,
      title: 'Tạo hợp đồng khách thuê',
      description: 'Ghi tên khách, số điện thoại và tiền phòng để hệ thống tự nối sang tính hóa đơn hàng tháng.',
      actionLabel: 'Mở Quản lý hợp đồng',
      primary: hasRooms && !hasOccupiedRooms,
      done: hasOccupiedRooms,
      onAction: () => onNavigate('/rental-contracts'),
    },
    {
      step: 3,
      title: 'Ghi số điện, nước hàng tháng',
      description: 'Nhập chỉ số công tơ mới, hệ thống tự trừ số cũ và tính ra số tiêu thụ chính xác.',
      actionLabel: 'Ghi chỉ số điện nước',
      primary: false,
      done: false,
      onAction: () => onNavigate('/meter-readings'),
    },
    {
      step: 4,
      title: 'Xem & gửi hóa đơn tiền phòng',
      description: 'Kiểm tra tổng tiền phòng + điện nước tự tính và gửi hóa đơn cho khách thuê.',
      actionLabel: 'Xem danh sách hóa đơn',
      primary: false,
      done: false,
      onAction: () => onNavigate('/invoices'),
    },
  ];

  return (
    <section className="onb-card" aria-labelledby="host-onboarding-title">
      <div className="onb-header">
        <div className="onb-title-wrap">
          <h2 id="host-onboarding-title" className="onb-title">
            Hướng dẫn từng bước cho chủ trọ (4 bước dễ làm)
          </h2>
          <p className="onb-subtitle">
            Làm lần lượt từ Bước 1 đến Bước 4 — dữ liệu sẽ tự động liên kết sang bước tiếp theo.
          </p>
        </div>
        <button
          type="button"
          className="onb-toggle-btn"
          aria-expanded={!collapsed}
          onClick={toggleCollapsed}
        >
          {collapsed ? 'Mở hướng dẫn' : 'Thu gọn hướng dẫn'}
        </button>
      </div>

      {!collapsed && (
        <ol className="onb-steps">
          {steps.map((item) => (
            <li key={item.step} className={`onb-step${item.done ? ' is-done' : ''}`}>
              <div>
                <div className="onb-step-top">
                  <span className="onb-step-num">Bước {item.step}</span>
                  {item.done && <span className="onb-step-status">Đã có dữ liệu</span>}
                </div>
                <h3 className="onb-step-title">{item.title}</h3>
                <p className="onb-step-desc">{item.description}</p>
              </div>
              <button
                type="button"
                className={`onb-step-btn${item.primary ? ' onb-step-btn--primary' : ''}`}
                onClick={item.onAction}
              >
                {item.actionLabel}
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};
