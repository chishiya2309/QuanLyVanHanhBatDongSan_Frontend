import React, { useMemo, useState } from 'react';
import {
  dashboardMessages,
  type DashboardBlock,
  type DashboardGranularity,
  type OccupancyChartPoint,
} from '../../types/dashboardOverview';
import { formatVnDate } from '../../utils/dashboardValidation';

interface DashboardOccupancyChartProps {
  block: DashboardBlock<OccupancyChartPoint[]> | null;
  granularity: DashboardGranularity | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export const DashboardOccupancyChart: React.FC<DashboardOccupancyChartProps> = ({
  block,
  granularity,
  loading,
  error,
  onRetry,
}) => {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const points = useMemo(() => block?.data ?? [], [block]);

  const geometry = useMemo(() => {
    const left = 56;
    const right = 736;
    const top = 20;
    const bottom = 224;
    const width = right - left;
    const height = bottom - top;

    const toY = (pct: number) => top + ((100 - Math.min(100, Math.max(0, pct))) / 100) * height;
    const band = points.length > 0 ? width / points.length : width;
    const toX = (idx: number) => left + (idx + 0.5) * band;
    const labelStride = Math.max(1, Math.ceil(points.length / 8));
    const ticks = [100, 75, 50, 25, 0];

    const validCoords = points
      .map((pt, idx) => ({ pt, idx, rate: pt.occupancyRate }))
      .filter((item): item is { pt: OccupancyChartPoint; idx: number; rate: number } => item.rate !== null);

    const polyline = validCoords.map(c => `${toX(c.idx)},${toY(c.rate)}`).join(' ');
    const areaPath =
      validCoords.length > 1
        ? `M ${toX(validCoords[0].idx)} ${toY(0)} `
          + validCoords.map(c => `L ${toX(c.idx)} ${toY(c.rate)}`).join(' ')
          + ` L ${toX(validCoords[validCoords.length - 1].idx)} ${toY(0)} Z`
        : '';

    return { left, right, top, bottom, band, toX, toY, labelStride, ticks, polyline, areaPath };
  }, [points]);

  const activePoint = activeIndex !== null ? points[activeIndex] ?? null : null;

  return (
    <section className="dash-ov-chart-panel" aria-labelledby="dash-occupancy-chart-title">
      <div className="dash-ov-section-head">
        <div>
          <h2 id="dash-occupancy-chart-title">Biểu đồ Tỷ lệ lấp đầy</h2>
          <span className="dash-ov-scope-tag">
            Tính tại cuối mỗi {granularity === 'MONTHLY' ? 'tháng' : 'ngày'} (phòng giữ chỗ &amp; bảo trì thuộc mẫu số)
          </span>
        </div>
      </div>

      {loading && !block && <div className="dash-ov-skeleton-chart" aria-busy="true" />}

      {!loading && block?.status === 'INSUFFICIENT_HISTORY' && (
        <div className="dash-ov-block-notice is-warn" role="status">
          <p>{block.errorMessage || dashboardMessages.insufficientHistory}</p>
        </div>
      )}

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
            <p className="dash-ov-empty-hint">Chưa có phòng hoạt động trong phạm vi đã chọn (tỷ lệ mặc định 0%).</p>
          )}

          <div className="dash-ov-svg-wrap">
            <svg
              viewBox="0 0 760 260"
              role="img"
              aria-label="Biểu đồ đường thể hiện tỷ lệ lấp đầy phòng theo phần trăm"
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
                    {tick}%
                  </text>
                </g>
              ))}

              {geometry.areaPath && <path className="dash-ov-area-occupancy" d={geometry.areaPath} />}

              {geometry.polyline && (
                <polyline className="dash-ov-line-occupancy" fill="none" points={geometry.polyline} />
              )}

              {points.map((pt, idx) => (
                <g key={pt.key}>
                  {pt.occupancyRate !== null && (
                    <circle
                      className={`dash-ov-dot-occupancy ${activeIndex === idx ? 'is-active' : ''}`}
                      cx={geometry.toX(idx)}
                      cy={geometry.toY(pt.occupancyRate)}
                      r={activeIndex === idx ? 5 : 3}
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
                  <rect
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
                </g>
              ))}
            </svg>
          </div>

          <div className="dash-ov-tooltip" aria-live="polite" data-testid="occupancy-chart-tooltip">
            {activePoint ? (
              <>
                <strong>{activePoint.label}</strong>
                {activePoint.partialPeriod && (
                  <span>
                    {' '}
                    (Thực tính: {formatVnDate(activePoint.bucketStartDate)} – {formatVnDate(activePoint.bucketEndDate)})
                  </span>
                )}
                {' · '}Tỷ lệ lấp đầy:{' '}
                <strong>
                  {activePoint.occupancyRate !== null ? `${activePoint.occupancyRate.toFixed(2)}%` : 'Thiếu dữ liệu'}
                </strong>
                {' · '}
                <span>
                  {activePoint.occupiedRooms} / {activePoint.activeRooms} phòng đang thuê
                </span>
              </>
            ) : (
              <span>Di chuột hoặc chạm vào từng mốc trên biểu đồ để xem chi tiết tỷ lệ lấp đầy.</span>
            )}
          </div>

          <details className="dash-ov-data-details">
            <summary>Xem bảng tỷ lệ lấp đầy chi tiết ({points.length} mốc)</summary>
            <div className="dash-ov-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Mốc thời gian</th>
                    <th scope="col">Đang thuê</th>
                    <th scope="col">Tổng hoạt động</th>
                    <th scope="col">Tỷ lệ lấp đầy</th>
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
                      <td>{pt.occupiedRooms}</td>
                      <td>{pt.activeRooms}</td>
                      <td>{pt.occupancyRate !== null ? `${pt.occupancyRate.toFixed(2)}%` : '—'}</td>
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
