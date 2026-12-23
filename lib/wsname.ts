// ชื่อที่แสดง: hooseofficial → hooseofficial's workspace · ชื่อที่ลงท้ายด้วย workspace อยู่แล้วไม่เติมซ้ำ (ข้อมูลที่บันทึกไว้ไม่เปลี่ยน)
export const wsName = (n: string) => { const t = n.trim(); return !t || /workspace$/i.test(t) ? t || 'Workspace' : t + "'s workspace"; };
