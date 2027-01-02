const STYLE_ID = 'donghua-pavilion-styles';

export function ensurePavilionStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .dp-seal-btn {
      position: fixed;
      top: 20px;
      z-index: 10000;
      width: 44px;
      height: 44px;
      display: grid;
      place-items: center;
      cursor: pointer;
      color: #eef9f4;
      border-radius: 12px;
      border: 1px solid rgba(214, 178, 110, 0.45);
      background:
        radial-gradient(circle at 30% 20%, rgba(114, 230, 204, 0.18), transparent 65%),
        linear-gradient(145deg, #13252a, #0a1216);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 236, 194, 0.18);
      transition: transform 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
    }
    .dp-seal-btn:hover {
      transform: translateY(-1px);
      border-color: rgba(114, 230, 204, 0.72);
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.55), 0 0 16px rgba(72, 214, 185, 0.22);
    }
    .dp-seal-btn:active {
      transform: translateY(0);
    }

    .dp-panel {
      position: fixed;
      top: 74px;
      right: 20px;
      z-index: 10002;
      width: 332px;
      max-height: min(72vh, 620px);
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 14px;
      border-radius: 16px;
      color: #e9f4ef;
      font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
      background:
        radial-gradient(circle at 85% 0%, rgba(72, 214, 185, 0.14), transparent 48%),
        linear-gradient(180deg, rgba(15, 25, 31, 0.96), rgba(8, 13, 17, 0.98));
      border: 1px solid rgba(214, 178, 110, 0.38);
      backdrop-filter: blur(12px);
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 236, 194, 0.12);
    }

    .dp-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-bottom: 8px;
      border-bottom: 1px solid rgba(214, 178, 110, 0.2);
    }
    .dp-title {
      font-size: 13px;
      font-weight: 600;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #f2dfb3;
    }
    .dp-sub {
      font-size: 11px;
      color: rgba(233, 244, 239, 0.58);
    }

    .dp-banner {
      padding: 8px 10px;
      border-radius: 10px;
      font-size: 11.5px;
      line-height: 1.35;
      color: #bdf5e7;
      background: rgba(72, 214, 185, 0.1);
      border: 1px solid rgba(114, 230, 204, 0.28);
    }
    .dp-banner.is-warn {
      color: #ffd99c;
      background: rgba(245, 178, 76, 0.12);
      border-color: rgba(245, 178, 76, 0.38);
    }

    .dp-scroll {
      display: flex;
      flex-direction: column;
      gap: 6px;
      overflow: auto;
      padding-right: 2px;
    }
    .dp-scroll::-webkit-scrollbar { width: 6px; }
    .dp-scroll::-webkit-scrollbar-thumb {
      background: rgba(214, 178, 110, 0.28);
      border-radius: 999px;
    }

    .dp-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 8px;
      padding: 7px 9px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid rgba(255, 255, 255, 0.07);
      transition: border-color 120ms ease, background 120ms ease;
    }
    .dp-row:hover {
      background: rgba(72, 214, 185, 0.06);
      border-color: rgba(214, 178, 110, 0.28);
    }
    .dp-row.is-listening {
      border-color: rgba(114, 230, 204, 0.85);
      background: rgba(72, 214, 185, 0.14);
      box-shadow: 0 0 0 1px rgba(114, 230, 204, 0.25);
    }

    .dp-action-name {
      font-size: 12.5px;
      font-weight: 500;
      color: #edf7f2;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .dp-keycap {
      appearance: none;
      min-width: 78px;
      padding: 4px 9px;
      border-radius: 8px;
      cursor: pointer;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      letter-spacing: 0.04em;
      color: #c8f7ec;
      background: rgba(11, 21, 26, 0.9);
      border: 1px solid rgba(114, 230, 204, 0.34);
      transition: all 120ms ease;
    }
    .dp-keycap:hover {
      border-color: rgba(242, 223, 179, 0.7);
      color: #fff6df;
    }
    .dp-keycap.is-empty {
      color: rgba(233, 244, 239, 0.45);
      border-color: rgba(255, 255, 255, 0.14);
    }
    .dp-keycap.is-listening {
      animation: dp-pulse 1.1s ease-in-out infinite;
      border-color: #7ef2d8;
      color: #ffffff;
    }

    .dp-assign-card {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border-radius: 12px;
      background: rgba(10, 18, 23, 0.82);
      border: 1px solid rgba(214, 178, 110, 0.25);
    }
    .dp-assign-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(104px, 44%);
      align-items: center;
      gap: 7px;
      padding: 5px 7px;
      border-radius: 9px;
      background: rgba(255, 255, 255, 0.025);
      border: 1px solid rgba(255, 255, 255, 0.06);
    }
    .dp-assign-row.is-missing {
      border-color: rgba(245, 178, 76, 0.45);
    }

    .dp-select {
      appearance: none;
      width: 100%;
      padding: 5px 24px 5px 8px;
      border-radius: 8px;
      font-size: 11.5px;
      color: #eef8f3;
      cursor: pointer;
      background-color: #0d171c;
      border: 1px solid rgba(214, 178, 110, 0.28);
      background-image: linear-gradient(45deg, transparent 50%, #e6cb92 50%), linear-gradient(135deg, #e6cb92 50%, transparent 50%);
      background-position: calc(100% - 12px) calc(50% - 2px), calc(100% - 7px) calc(50% - 2px);
      background-size: 5px 5px, 5px 5px;
      background-repeat: no-repeat;
    }
    .dp-select:focus {
      outline: none;
      border-color: rgba(114, 230, 204, 0.75);
    }

    .dp-pill-badge {
      padding: 2px 6px;
      border-radius: 6px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10.5px;
      color: #e8cfa0;
      background: rgba(214, 178, 110, 0.12);
      border: 1px solid rgba(214, 178, 110, 0.28);
    }

    .dp-footer {
      display: flex;
      gap: 8px;
      padding-top: 6px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
    }
    .dp-btn {
      flex: 1;
      padding: 7px 10px;
      border-radius: 9px;
      cursor: pointer;
      font-size: 12px;
      font-weight: 500;
      color: #eef8f3;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(214, 178, 110, 0.32);
      transition: background 120ms ease, border-color 120ms ease;
    }
    .dp-btn:hover {
      background: rgba(72, 214, 185, 0.14);
      border-color: rgba(114, 230, 204, 0.65);
    }
    .dp-btn.is-primary {
      background: linear-gradient(135deg, rgba(56, 178, 154, 0.32), rgba(214, 178, 110, 0.24));
      border-color: rgba(126, 242, 216, 0.65);
    }

    @keyframes dp-pulse {
      0%, 100% { box-shadow: 0 0 0 0 rgba(126, 242, 216, 0.45); }
      50% { box-shadow: 0 0 0 6px rgba(126, 242, 216, 0); }
    }
  `;
  document.head.append(style);
}