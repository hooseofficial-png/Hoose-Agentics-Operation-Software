'use client';
// token จากลิงก์ในอีเมลอยู่หลัง # · อ่านแล้วลบออกจากแถบที่อยู่ทันที · null = กำลังเปิดหน้า
import { useEffect, useState } from 'react';
export function useLinkToken() {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => { const read = () => { const t = location.hash.slice(1); setToken((old) => t || old || ''); if (t) history.replaceState(history.state, '', location.pathname); }; read(); addEventListener('hashchange', read); return () => removeEventListener('hashchange', read); }, []);
  return token;
}
