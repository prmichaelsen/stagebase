import { defineConfig } from 'vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'

const config = defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: { '~': '/src' },
  },
  plugins: [
    tailwindcss(),
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tanstackStart({
      router: {
        // The default ignore prefix is "-", which would hide src/routes/-/*.
        // Override so the /-/ prefix routes are picked up by the generator.
        routeFileIgnorePrefix: '~',
      },
    }),
    viteReact(),
  ],
})

export default config
