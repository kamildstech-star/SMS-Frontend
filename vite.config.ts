import { defineConfig, loadEnv, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

const authPaths = new Set(['/login', '/logout', '/forgot-password', '/reset-password'])
const proxyAuthPosts: Plugin = {
  name: 'route-auth-posts-to-laravel',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      // GET requests to login/reset must render the Vue app; only POST goes to Laravel.
      if (req.method === 'POST' && req.url && authPaths.has(req.url.split('?')[0])) {
        req.url = '/__sms_auth' + req.url
      }
      next()
    })
  },
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'SMS_')
  const target = env.SMS_BACKEND_URL || 'http://127.0.0.1:8000'
  const backend = { target, changeOrigin: false }
  return {
    plugins: [proxyAuthPosts, vue(), tailwindcss()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '^/(api|sanctum)(/|$)': backend,
        '^/__sms_auth/(login|logout|forgot-password|reset-password)(?:[?]|$)': { ...backend, rewrite: path => path.slice('/__sms_auth'.length) },
      },
    },
  }
})
