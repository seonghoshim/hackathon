import { defineConfig } from 'vite'

export default defineConfig({
  appType:'mpa',
  server:{ fs:{ deny:['.env','.env.*','*.{crt,pem}','**/.git/**'] } }
})
