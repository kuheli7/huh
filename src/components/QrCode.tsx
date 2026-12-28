import { encode } from 'uqr'

export function QrCode({ text, label }: { text: string; label: string }) {
  // Two modules of white around it: the pages around it are light blue or navy, and phones need the contrast.
  const { data, size } = encode(text, { border: 2 })
  const path = data.flatMap((row, y) => row.map((on, x) => on ? `M${x} ${y}h1v1h-1z` : '')).join('')
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#0d1838" />
    </svg>
  )
}
