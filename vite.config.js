import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
    plugins: [react()],
    server: {
        host: true,      // expose ke jaringan lokal (LAN/HP)
        port: 5173,
    }
})