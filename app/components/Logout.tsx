'use client';
export function Logout() {
  return <button className="btn2" onClick={async () => { await fetch('/api/auth/logout', { method: 'POST' }); location.href = '/login'; }}>ออกจากระบบ</button>;
}
