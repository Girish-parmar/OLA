import qrcode from "qrcode-generator";

const EDGE = 4; // The empty border that scanners need.

/** Always dark on white, also in the dark theme, because many scanners need that. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const code = qrcode(0, "M");
  code.addData(text);
  code.make();
  const count = code.getModuleCount();
  const cells = Array.from({ length: count }, (_, row) => Array.from({ length: count }, (_, column) => (code.isDark(row, column) ? `M${column + EDGE} ${row + EDGE}h1v1h-1z` : "")).join("")).join("");
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${count + EDGE * 2} ${count + EDGE * 2}`} shapeRendering="crispEdges" className="size-36 print:[print-color-adjust:exact]">
      <rect width="100%" height="100%" fill="#fff" />
      <path d={cells} fill="#000" />
    </svg>
  );
}
