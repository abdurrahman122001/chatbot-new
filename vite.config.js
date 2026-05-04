import { defineConfig } from 'vite'
import { resolve } from 'path'

export default defineConfig({
  server: {
    headers: {
      "Content-Security-Policy": "frame-ancestors *",
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        embed: resolve(__dirname, 'embed.html'),
      },
    },
  },
})
