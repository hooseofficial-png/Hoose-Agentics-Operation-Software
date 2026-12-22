// หน้า pixel สีน้ำเงินของ HOOSE
export function Logo({ size = 32 }: { size?: number }) {
  return (<svg width={size} height={size} viewBox="0 0 12 12" shapeRendering="crispEdges" aria-label="HOOSE"><rect width="12" height="12" rx="2.5" fill="#0000FF" /><rect x="2" y="4" width="3" height="2" fill="#fff" /><rect x="7" y="4" width="3" height="2" fill="#fff" /><rect x="3" y="4" width="1" height="2" fill="#000" /><rect x="8" y="4" width="1" height="2" fill="#000" /><rect x="3" y="8" width="6" height="1" fill="#000" /><rect x="4" y="9" width="4" height="1" fill="#000" /></svg>);
}
export function AgentFace({ color, size = 36 }: { color: string; size?: number }) {
  return (<svg width={size} height={size} viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true"><rect width="12" height="12" rx="3" fill={color} /><rect x="2" y="4" width="3" height="3" fill="#fff" /><rect x="7" y="4" width="3" height="3" fill="#fff" /><rect x="3" y="5" width="1" height="2" fill="#000" /><rect x="8" y="5" width="1" height="2" fill="#000" /><rect x="4" y="9" width="4" height="1" fill="#000" /></svg>);
}
