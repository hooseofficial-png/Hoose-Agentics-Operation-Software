export const metadata = { title: 'HOOSE Ecosystem', description: 'Agentics ทำงานร่วมกัน โดยคนเป็นผู้ควบคุม' };
export const viewport = { width: 'device-width', initialScale: 1 };
export default function Root({ children }: { children: React.ReactNode }) {
  return (<html lang="th"><head>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,500;14..32,600&family=Noto+Sans+Thai:wght@400;500;600&display=swap" rel="stylesheet" />
    <link rel="stylesheet" href="/proto/mascot.css" />
  </head><body style={{ margin: 0, background: '#F6F6F8' }}>{children}</body></html>);
}
