import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import { SECURITY_HEADERS } from './src/lib/securityHeaders'

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => SECURITY_HEADERS,
  images: {
    // Workers can't run Next's image optimizer; images are served straight from R2.
    unoptimized: true,
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
    ],
  },
  // Packages with Workers-specific code. See https://opennext.js.org/cloudflare/howtos/workerd
  serverExternalPackages: ['jose', 'pg-cloudflare'],
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
