/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  serverExternalPackages: ['pg'],
  outputFileTracingIncludes: { '/api/proto/[name]': ['./private/proto/*.json'] },
  // GHOLA (ชื่อเดิม Quasar): คนใช้เห็น /ghola และ /api/ghola · โฟลเดอร์ภายในยังชื่อ quasar · ลิงก์เดิมยังใช้ได้
  async redirects() { return [{ source: '/quasar', destination: '/ghola', permanent: false }]; },
  async rewrites() { return [{ source: '/ghola/:file', destination: '/quasar/:file' }, { source: '/api/ghola/:path*', destination: '/api/quasar/:path*' }]; },
  async headers() {
    return [{ source: '/(.*)', headers: [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ] }, ...['embed', 'engine'].map((f) => ({ source: `/:app(ghola|quasar)/${f}.js`, headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }] }))]; // หน้าเว็บอื่นโหลดตัวฝังได้
  },
};
