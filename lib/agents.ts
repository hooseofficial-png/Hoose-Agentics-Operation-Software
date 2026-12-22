// Agents ตั้งต้นที่ทุก Workspace มี (ระยะ 1) · หน้าตาเป็นไอคอน pixel สีตามทีม
export type Agent = { key: string; name: string; role: string; duty: string; color: string };
export const AGENTS: Agent[] = [
  { key: 'cso', name: 'CSO · Consulting', role: 'Economics professor', duty: 'วิเคราะห์ตัวเลข ตลาด และความคุ้มค่า', color: '#E5484D' },
  { key: 'cmo', name: 'CMO · Marketing', role: 'Art director', duty: 'คิดแนวคิด แคมเปญ และเรื่องเล่าของแบรนด์', color: '#0000FF' },
  { key: 'cpo', name: 'CPO · Video production', role: 'Producer', duty: 'วางแผนถ่ายทำ ตัดต่อ และงานภาพ', color: '#3E63DD' },
  { key: 'coo', name: 'COO · Operations', role: 'Project planner', duty: 'แบ่งงาน วางลำดับ และคุมกำหนดส่ง', color: '#E93D82' },
  { key: 'cto', name: 'CTO · Tech and data', role: 'Integration engineer', duty: 'ระบบ ข้อมูล และการเชื่อมต่อเครื่องมือ', color: '#18181B' },
];
export const byKey = (k: string) => AGENTS.find((a) => a.key === k);
// คำสั่ง / ที่เปิดในระยะ 1 · ราคา credits มาจากฐานข้อมูลจริง
export const ACTIONS = [
  { id: 'ask', t: '/ถาม', d: 'ถามผู้ช่วยกลาง ตอบสั้น' },
  { id: 'think', t: '/คิด', d: 'คิดเป็นขั้น และบอกเรื่องที่คุณต้องตัดสินใจ' },
  { id: 'team', t: '/ประชุมทีม', d: 'ให้ Agents ใน Pool ประชุมกัน แล้วหัวหน้าสรุป' },
  { id: 'deliver', t: '/ส่งมอบ', d: 'ทำผลงานส่งลูกค้า เก็บใน Library ได้' },
  { id: 'agent', t: '/สร้าง Agent', d: 'ออกแบบ Agent ใหม่หนึ่งตัว' },
] as const;
