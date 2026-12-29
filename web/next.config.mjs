/** @type {import('next').NextConfig} */

const nextConfig = {
  // Default in-memory ISR cache is 50MB; with thousands of
  // /realtime paths it fills up and inflates web RSS. The
  // filesystem cache still serves revalidations.
  cacheMaxMemorySize: 10 * 1024 * 1024,

  async headers() {
    return [
      {
        source: '/realtime/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=180'
          },
        ],
      },
    ];
  },

  async redirects() {
    return [
      {
        source: '/realtime/1',
        destination: '/realtime',
        permanent: true
      },
      {
        source: '/realtime/taipei/(.*)',
        destination: '/realtime',
        permanent: true
      },
      {
        source: '/realtime/taipei-(.*)',
        destination: '/realtime',
        permanent: true
      },
      {
        source: '/daily/(.*)',
        destination: '/realtime',
        permanent: true
      },
      {
        source: '/tool/encodeURI',
        destination: '/tool/urlencode',
        permanent: true
      }
    ]
  }
};

export default nextConfig;
