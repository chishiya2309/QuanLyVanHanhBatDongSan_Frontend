import React, { useEffect, useState } from 'react';

interface ReceiptImageLightboxProps {
  open: boolean;
  imageUrl: string;
  altText: string;
  onClose: () => void;
}

export const ReceiptImageLightbox: React.FC<ReceiptImageLightboxProps> = ({
  open,
  imageUrl,
  altText,
  onClose,
}) => {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="uc46-lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Xem phóng to ảnh biên lai chuyển khoản"
    >
      <div className="uc46-lightbox-bar">
        <span>{altText}</span>
        <div className="uc46-lightbox-controls">
          <button
            type="button"
            className="uc46-btn uc46-btn--sm"
            onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.25).toFixed(2))))}
            aria-label="Thu nhỏ ảnh"
          >
            -
          </button>
          <span>{Math.round(scale * 100)}%</span>
          <button
            type="button"
            className="uc46-btn uc46-btn--sm"
            onClick={() => setScale((s) => Math.min(3, Number((s + 0.25).toFixed(2))))}
            aria-label="Phóng to ảnh"
          >
            +
          </button>
          <button
            type="button"
            className="uc46-btn uc46-btn--sm"
            onClick={() => setScale(1)}
          >
            Đặt lại
          </button>
          <button
            type="button"
            className="uc46-btn uc46-btn--primary uc46-btn--sm"
            onClick={onClose}
          >
            Đóng
          </button>
        </div>
      </div>
      <div
        className="uc46-lightbox-stage"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <img
          src={imageUrl}
          alt={altText}
          referrerPolicy="no-referrer"
          className="uc46-lightbox-img"
          style={{ transform: `scale(${scale})` }}
        />
      </div>
    </div>
  );
};
