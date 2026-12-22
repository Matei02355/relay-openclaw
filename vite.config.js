import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rolldownOptions: {
      onLog(level, log, handler) {
        // This is a client-only application. Lucide includes React Server Components directives.
        if (log.code === 'MODULE_LEVEL_DIRECTIVE' && log.message.includes('use client')) return
        handler(level, log)
      },
    },
  },
})
