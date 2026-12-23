import type { ReactNode } from 'react';
import { invited } from '@/lib/invited';
// มาจากลิงก์เชิญ: สมัครเสร็จแล้วกลับไปหน้าเชิญก่อน ไม่ต้องสร้าง Workspace เอง
export default async function Layout({ children }: { children: ReactNode }) { await invited(); return children; }
