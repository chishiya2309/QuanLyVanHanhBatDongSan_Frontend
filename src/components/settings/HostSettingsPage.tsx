import React, { useState } from 'react';
import { HostBrandSettingsTab } from './HostBrandSettingsTab';
import { HostContractSettingsTab } from './HostContractSettingsTab';
import { HostBillingSettingsTab } from './HostBillingSettingsTab';
import './hostSettings.css';

type SettingsTabId = 'brand' | 'contract' | 'billing' | 'notifications';

const TABS: { id: SettingsTabId; label: string; ready: boolean }[] = [
  { id: 'brand', label: 'Thông tin hiển thị / Thương hiệu', ready: true },
  { id: 'contract', label: 'Hợp đồng & Nhắc nhở', ready: true },
  { id: 'billing', label: 'Hóa đơn & Dòng tiền', ready: true },
  { id: 'notifications', label: 'Thông báo & Email', ready: false },
];

export const HostSettingsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<SettingsTabId>('brand');

  return (
    <section className="hs-page" aria-label="Cấu hình hệ thống của Host">
      <header className="hs-header">
        <h1 className="hs-title">Cấu hình hệ thống</h1>
        <p className="hs-subtitle">
          Quản lý thông tin thương hiệu, chính sách hợp đồng, lập hóa đơn và kênh thông báo cho không gian vận hành của bạn.
        </p>
      </header>

      <nav className="hs-tabs" role="tablist" aria-label="Nhóm cấu hình">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`hs-tab${activeTab === tab.id ? ' is-active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <div className="hs-content">
        {activeTab === 'brand' ? (
          <HostBrandSettingsTab />
        ) : activeTab === 'contract' ? (
          <HostContractSettingsTab />
        ) : activeTab === 'billing' ? (
          <HostBillingSettingsTab />
        ) : (
          <div className="hs-card">
            <p className="hs-muted">Mục cấu hình này sẽ được kích hoạt ở các bước tiếp theo.</p>
          </div>
        )}
      </div>
    </section>
  );
};
