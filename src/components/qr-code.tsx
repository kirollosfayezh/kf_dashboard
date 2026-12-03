import { useMemo } from "react";
import QRCode from "qrcode";

/**
 * A QR code drawn as plain SVG rectangles — no canvas, no image, no HTML
 * injection — so it works under the dashboard's strict content policy.
 * Always dark on white with a quiet border: that is what phone cameras expect,
 * whatever the dashboard theme.
 */
export function QrCode({ value, size = 208, label }: { value: string; size?: number; label: string }) {
  const { count, path } = useMemo(() => {
    const { modules } = QRCode.create(value, { errorCorrectionLevel: "M" });
    const n = modules.size;
    let d = "";
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        if (modules.data[row * n + col]) d += `M${col} ${row}h1v1h-1z`;
      }
    }
    return { count: n, path: d };
  }, [value]);

  const quiet = 4;
  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox={`${-quiet} ${-quiet} ${count + quiet * 2} ${count + quiet * 2}`}
      shapeRendering="crispEdges"
      className="rounded-control"
    >
      <rect x={-quiet} y={-quiet} width={count + quiet * 2} height={count + quiet * 2} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
