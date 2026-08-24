import { defineConfig } from 'vite'
import solid from 'vite-plugin-solid'

export default defineConfig({
  plugins: [solid()],
  server: {
    port: process.env.PORT !== undefined ? Number(process.env.PORT) : 5173,
  },
})
