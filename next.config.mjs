/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  serverExternalPackages: ['pg', 'pdfkit'],
  outputFileTracingIncludes: { '/api/proto/[name]': ['./private/proto/*.json'], '/api/outcomes/file': ['./server/fonts/*.ttf'] },
  // ลิงก์ชื่อเดิม (Quasar) ยังใช้ได้
  async redirects() { return [{ source: '/quasar', destination: '/ghola', permanent: false }]; },
  async rewrites() { return [{ source: '/quasar/:file', destination: '/ghola/:file' }, { source: '/api/quasar/:path*', destination: '/api/ghola/:path*' }]; },
  async headers() {
    return [{ source: '/(.*)', headers: [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ] }, ...['embed', 'engine'].map((f) => ({ source: `/:app(ghola|quasar)/${f}.js`, headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }] }))]; // หน้าเว็บอื่นโหลดตัวฝังได้
  },
};
