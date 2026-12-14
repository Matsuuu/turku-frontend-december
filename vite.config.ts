import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  return {
    base: env.BASE_PATH || '/',
    plugins: [vue(), tailwindcss()],
    build: {
      rollupOptions: {
        input: {
          main: 'index.html',
          admin: 'admin/index.html',
        },
      },
    },
  }
})
