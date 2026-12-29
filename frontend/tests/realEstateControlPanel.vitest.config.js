import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export default defineConfig({
  root,
  plugins: [
    vue(),
    {
      // The regular Vitest setup omits the application's icon plugin. Only decorative icons are stubbed.
      name: 'policy-acceptance-icons',
      enforce: 'pre',
      resolveId(id) {
        if (id.startsWith('~icons/')) return '\0' + id
      },
      load(id) {
        if (id.startsWith('\0~icons/'))
          return 'export default { render() { return null } }'
      },
    },
  ],
  test: {
    globals: true,
    environment: 'happy-dom',
    setupFiles: [path.join(root, 'tests/setup.js')],
    include: ['tests/unit/realEstateControlPanelFrappe.acceptance.js'],
  },
  resolve: { alias: { '@': path.join(root, 'src') } },
})
