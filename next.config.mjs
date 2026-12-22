/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  serverExternalPackages: ['pg'],
  outputFileTracingIncludes: { '/api/proto/[name]': ['./private/proto/*.json'] },
  async headers() {
    return [{ source: '/(.*)', headers: [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ] }, ...['embed', 'engine'].map((f) => ({ source: `/quasar/${f}.js`, headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }] }))]; // หน้าเว็บอื่นโหลดตัวฝังได้
  },
};
