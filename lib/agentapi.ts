// ที่อยู่ของ Agent API ที่เผยแพร่ · ตั้ง GHOLA_API_URL เมื่อย้ายไปโดเมนของตัวเอง
export const agentApi = (req: Request) => (process.env.GHOLA_API_URL || new URL(req.url).origin).replace(/\/+$/, '');
