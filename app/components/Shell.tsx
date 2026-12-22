import Link from 'next/link';
import { Logo } from './Logo';
import { Logout } from './Logout';
import type { User } from '@/lib/auth';
const NAV = [['/', 'Overview'], ['/sandbox', 'Sandbox'], ['/library', 'Library'], ['/account', 'บัญชี']] as const;
export function Shell({ user, page, children }: { user: User; page: string; children: React.ReactNode }) {
  const credits = user.plan === 'owner' ? 'Full Option' : user.credits_left.toLocaleString('th-TH') + ' credits';
  return (<>
    <header className="top"><div className="in">
      <Link href="/" aria-label="หน้าแรก"><Logo /></Link>
      <nav className="tabs" aria-label="เมนู">{NAV.map(([h, t]) => <Link key={h} href={h} aria-current={page === h ? 'page' : undefined}>{t}</Link>)}</nav>
      <span style={{ flex: 1 }} />
      <Link href="/account" className="chip" style={{ fontWeight: 600 }}>{credits}</Link>
      <Logout />
    </div></header>
    <main className="wrap">{children}</main>
  </>);
}
