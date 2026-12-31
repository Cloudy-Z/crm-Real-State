import { defineConfig } from 'vitest/config'
import base from '../vitest.config'

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: ['tests/unit/sharedPopupSafety.acceptance.js'],
    server: { deps: { inline: ['frappe-ui'] } },
  },
})
