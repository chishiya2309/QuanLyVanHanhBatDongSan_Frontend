# BÁO CÁO TỔNG HỢP KIỂM THỬ E2E PUPPETEER — RENTOPS

> **Thời điểm chạy:** 2026-12-20T02:03:45.831Z  
> **Chế độ:** `group=active` · **Trình duyệt:** `C:/Program Files/Google/Chrome/Application/chrome.exe`  
> **Base URL:** `http://127.0.0.1:4179`

## 1. Tóm tắt kết quả

| Chỉ số | Giá trị |
|---|---:|
| Tổng số kịch bản E2E đã chạy | **21** |
| Số kịch bản đạt (PASS) | **21** |
| Số kịch bản lỗi (FAIL / TIMEOUT) | **0** |
| Tỉ lệ đạt (Pass Rate) | **100.0%** |
| Tổng thời gian thực thi | **478.91s** |

## 2. Chi tiết từng kịch bản

| # | Script E2E | Nhóm | Use Case | Trạng thái | Lần thử | Thời gian | Ghi chú |
|---:|---|---|---|---|---:|---:|---|
| 1 | `session-splash-browser.mjs` | core | UC02 | **PASS** | 1 | 12.72s | OK |
| 2 | `floor-deletion-browser.mjs` | core | UC13 | **PASS** | 1 | 17.97s | OK |
| 3 | `contract-dialogs-browser.mjs` | core | UC24/UC27/UC31 | **PASS** | 1 | 24.84s | OK |
| 4 | `expiring-lease-report-browser.mjs` | core | UC28/UC31 | **PASS** | 1 | 6.74s | OK |
| 5 | `meter-readings-browser.mjs` | core | UC37 | **PASS** | 1 | 24.59s | OK |
| 6 | `invoice-drafts-browser.mjs` | core | UC48/UC50 | **PASS** | 1 | 2.87s | OK |
| 7 | `provisional-charges-browser.mjs` | core | UC48/UC49 | **PASS** | 1 | 46.27s | OK |
| 8 | `vietqr-payment-browser.mjs` | core | UC44/UC46 | **PASS** | 1 | 9.59s | OK |
| 9 | `funding-sources-browser.mjs` | core | UC56/UC57 | **PASS** | 1 | 38.32s | OK |
| 10 | `profile-browser.mjs` | extended | UC04 | **PASS** | 1 | 23.35s | OK |
| 11 | `recovery-browser.mjs` | extended | UC06 | **PASS** | 1 | 36.87s | OK |
| 12 | `customers-browser.mjs` | extended | UC21 | **PASS** | 1 | 29.40s | OK |
| 13 | `customer-lookup-browser.mjs` | extended | UC22 | **PASS** | 1 | 17.08s | OK |
| 14 | `rental-profile-browser.mjs` | extended | UC23 | **PASS** | 1 | 12.42s | OK |
| 15 | `asset-placements-browser.mjs` | extended | UC18 | **PASS** | 1 | 48.07s | OK |
| 16 | `service-catalog-browser.mjs` | extended | UC19 | **PASS** | 1 | 57.85s | OK |
| 17 | `service-policies-browser.mjs` | extended | UC20 | **PASS** | 1 | 17.43s | OK |
| 18 | `room-services-browser.mjs` | extended | UC14 | **PASS** | 1 | 30.71s | OK |
| 19 | `room-payment-policy-browser.mjs` | extended | UC15 | **PASS** | 1 | 10.58s | OK |
| 20 | `occupancy-report-browser.mjs` | extended | UC70 | **PASS** | 1 | 5.03s | OK |
| 21 | `occupancy-analysis-browser.mjs` | extended | UC71 | **PASS** | 1 | 5.47s | OK |

## 3. Các script Legacy Hallmark / Pre-UC57 (tách khỏi cổng CI mặc định)

> Chạy kèm khi cần kiểm tra thủ công bằng `node tests/browser/run-all-e2e.mjs --include-legacy`.

| Script | Use Case | Lý do tách khỏi bộ active |
|---|---|---|
| `change-password-browser.mjs` | UC05 | Legacy Hallmark fixture (401 refresh flow) |
| `finance-browser.mjs` | UC57/UC74 | Pre-UC57 /cash-ledger inline table replaced by CashLedgerPage |
| `profit-loss-browser.mjs` | UC74 | Pre-UC57 /cash-ledger drill-down replaced by CashLedgerPage |
| `expense-breakdown-browser.mjs` | UC74 | Pre-UC57 /cash-ledger drill-down replaced by CashLedgerPage |
| `host-accounts-browser.mjs` | UC07 | Legacy selector .host-mobile-nav removed in unified layout |
| `customer-accounts-browser.mjs` | UC08 | Legacy Hallmark fixture wording/DOM drift |
| `assets-browser.mjs` | UC17 | Legacy 44px .logout-btn pixel assertion drift |
| `frontend-polish-browser.mjs` | UI/UX | Legacy Hallmark layout audit script |
