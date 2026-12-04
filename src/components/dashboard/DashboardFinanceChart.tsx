import React, { useMemo, useState } from 'react';
import {
  dashboardMessages,
  type DashboardBlock,
  type DashboardGranularity,
  type FinanceChartPoint,
} from '../../types/dashboardOverview';
import { formatVnDate, formatVnd, formatVndCompact } from '../../utils/dashboardValidation';

interface DashboardFinanceChartProps {
  block: DashboardBlock<FinanceChartPoint[]> | null;
  granularity: DashboardGranularity | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export const DashboardFinanceChart: React.FC<DashboardFinanceChartProps> = ({
  block,
  granularity,
  loading,
  error,
  onRetry,
}) => {
  const [showIncome, setShowIncome] = useState(true);
  const [showExpense, setShowExpense] = useState(true);
  const [showProfit, setShowProfit] = useState(true);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const points = useMemo(() => block?.data ?? [], [block]);

  const geometry = useMemo(() => {
    const left = 72;
    const right = 736;
    const top = 20;
    const bottom = 224;
    const width = right - left;
    const height = bottom - top;

    let maxVal = 0;
    let minVal = 0;
    for (const pt of points) {
      if (showIncome) maxVal = Math.max(maxVal, pt.actualIncome);
      if (showExpense) maxVal = Math.max(maxVal, pt.actualExpense);
      if (showProfit) {
        maxVal = Math.max(maxVal, pt.profit);
        minVal = Math.min(minVal, pt.profit);
      }
    }
    if (maxVal === 0 && minVal === 0) maxVal = 1;
    const range = maxVal - minVal || 1;

    const toY = (val: number) => top + ((maxVal - val) / range) * height;
    const band = points.length > 0 ? width / points.length : width;
    const toX = (idx: number) => left + (idx + 0.5) * band;
    const barWidth = Math.min(20, Math.max(4, band * 0.28));
    const labelStride = Math.max(1, Math.ceil(points.length / 8));
    const ticks = Array.from(new Set([maxVal, Math.round(maxVal / 2), 0, minVal]));

    return { left, right, top, bottom, band, toX, toY, barWidth, labelStride, ticks };
  }, [points, showIncome, showExpense, showProfit]);

  const activePoint = activeIndex !== null ? points[activeIndex] ?? null : null;

  return (
    <section className="dash-ov-chart-panel" aria-labelledby="dash-finance-chart-title">
      <div className="dash-ov-section-head">
        <div>
          <h2 id="dash-finance-chart-title">Biểu đồ Thực thu, Thực chi &amp; Lợi nhuận</h2>
          {granularity && (
            <span className="dash-ov-scope-tag">
              Hiển thị theo {granularity === 'DAILY' ? 'ngày' : 'tháng'}
            </span>
          )}
        </div>

        <div className="dash-ov-legend" role="group" aria-label="Bật hoặc tắt chuỗi dữ liệu">
          <button
            type="button"
            className={`dash-ov-legend-btn is-income ${showIncome ? 'is-on' : ''}`}
            aria-pressed={showIncome}
            onClick={() => setShowIncome(v => !v)}
          >
            Thực thu
          </button>
          <button
            type="button"
            className={`dash-ov-legend-btn is-expense ${showExpense ? 'is-on' : ''}`}
            aria-pressed={showExpense}
            onClick={() => setShowExpense(v => !v)}
          >
            Thực chi
          </button>
          <button
            type="button"
            className={`dash-ov-legend-btn is-profit ${showProfit ? 'is-on' : ''}`}
            aria-pressed={showProfit}
            onClick={() => setShowProfit(v => !v)}
          >
            Lợi nhuận
          </button>
        </div>
      </div>

      {loading && !block && <div className="dash-ov-skeleton-chart" aria-busy="true" />}

      {!loading && (error || block?.status === 'ERROR') && (
        <div className="dash-ov-block-notice is-error" role="alert">
          <p>{error || block?.errorMessage || dashboardMessages.chartLoadError}</p>
          <button type="button" className="dash-ov-btn dash-ov-btn-secondary" onClick={onRetry}>
            Thử lại
          </button>
        </div>
      )}

      {block && block.status === 'OK' && !error && (
        <>
          {block.empty && (
            <p className="dash-ov-empty-hint">Chưa có giao dịch tài chính phát sinh trong khoảng thời gian đã chọn.</p>
          )}

          <div className="dash-ov-svg-wrap">
            <svg
              viewBox="0 0 760 260"
              role="img"
              aria-label="Biểu đồ cột và đường thể hiện thực thu, thực chi và lợi nhuận"
              onPointerLeave={e => {
                if (e.pointerType !== 'touch') setActiveIndex(null);
              }}
            >
              {geometry.ticks.map(tick => (
                <g key={tick}>
                  <line
                    className={tick === 0 ? 'dash-ov-baseline' : 'dash-ov-gridline'}
                    x1={geometry.left}
                    x2={geometry.right}
                    y1={geometry.toY(tick)}
                    y2={geometry.toY(tick)}
                  />
                  <text
                    className="dash-ov-axis-text"
                    x={geometry.left - 8}
                    y={geometry.toY(tick)}
                    textAnchor="end"
                    dominantBaseline="central"
                  >
                    {formatVndCompact(tick)}
                  </text>
                </g>
              ))}

              {points.map((pt, idx) => {
                const zeroY = geometry.toY(0);
                const incomeY = geometry.toY(pt.actualIncome);
                const expenseY = geometry.toY(pt.actualExpense);
                return (
                  <g key={pt.key}>
                    {showIncome && (
                      <rect
                        className="dash-ov-bar-income"
                        x={geometry.toX(idx) - geometry.barWidth - 1}
                        y={incomeY}
                        width={geometry.barWidth}
                        height={Math.max(0, zeroY - incomeY)}
                        rx="2"
                      />
                    )}
                    {showExpense && (
                      <rect
                        className="dash-ov-bar-expense"
                        x={geometry.toX(idx) + 1}
                        y={expenseY}
                        width={geometry.barWidth}
                        height={Math.max(0, zeroY - expenseY)}
                        rx="2"
                      />
                    )}
                    {(idx % geometry.labelStride === 0 || idx === points.length - 1) && (
                      <text
                        className="dash-ov-axis-text"
                        x={geometry.toX(idx)}
                        y={geometry.bottom + 20}
                        textAnchor="middle"
                      >
                        {pt.label}
                      </text>
                    )}
                  </g>
                );
              })}

              {showProfit && points.length > 1 && (
                <polyline
                  className="dash-ov-line-profit"
                  fill="none"
                  points={points.map((pt, idx) => `${geometry.toX(idx)},${geometry.toY(pt.profit)}`).join(' ')}
                />
              )}

              {showProfit &&
                points.map((pt, idx) => (
                  <circle
                    key={`p-${pt.key}`}
                    className={`dash-ov-dot-profit ${activeIndex === idx ? 'is-active' : ''}`}
                    cx={geometry.toX(idx)}
                    cy={geometry.toY(pt.profit)}
                    r={activeIndex === idx ? 5 : 3}
                  />
                ))}

              {points.map((pt, idx) => (
                <rect
                  key={`hit-${pt.key}`}
                  className="dash-ov-hit"
                  x={geometry.left + idx * geometry.band}
                  y={geometry.top}
                  width={geometry.band}
                  height={geometry.bottom - geometry.top}
                  onPointerEnter={e => {
                    if (e.pointerType !== 'touch') setActiveIndex(idx);
                  }}
                  onClick={() => setActiveIndex(prev => (prev === idx ? null : idx))}
                />
              ))}
            </svg>
          </div>

          <div className="dash-ov-tooltip" aria-live="polite" data-testid="finance-chart-tooltip">
            {activePoint ? (
              <>
                <strong>{activePoint.label}</strong>
                {activePoint.partialPeriod && (
                  <span>
                    {' '}
                    (Thực tính: {formatVnDate(activePoint.bucketStartDate)} – {formatVnDate(activePoint.bucketEndDate)})
                  </span>
                )}
                {showIncome && <> · Thực thu: <strong>{formatVnd(activePoint.actualIncome)}</strong></>}
                {showExpense && <> · Thực chi: <strong>{formatVnd(activePoint.actualExpense)}</strong></>}
                {showProfit && <> · Lợi nhuận: <strong>{formatVnd(activePoint.profit)}</strong></>}
              </>
            ) : (
              <span>Di chuột hoặc chạm vào từng điểm trên biểu đồ để xem chi tiết.</span>
            )}
          </div>

          <details className="dash-ov-data-details">
            <summary>Xem bảng số liệu tài chính chi tiết ({points.length} mốc)</summary>
            <div className="dash-ov-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Mốc thời gian</th>
                    <th scope="col">Thực thu</th>
                    <th scope="col">Thực chi</th>
                    <th scope="col">Lợi nhuận</th>
                  </tr>
                </thead>
                <tbody>
                  {points.map((pt, idx) => (
                    <tr
                      key={pt.key}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onFocus={() => setActiveIndex(idx)}
                    >
                      <th scope="row">{pt.label}</th>
                      <td>{formatVnd(pt.actualIncome)}</td>
                      <td>{formatVnd(pt.actualExpense)}</td>
                      <td>{formatVnd(pt.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
};
