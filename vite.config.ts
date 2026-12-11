import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // 하위 경로(예: GitHub Pages의 /lineflow/)에 올려도 동작하도록 상대 경로로 빌드한다.
  base: './',
  plugins: [react()],
  test: {
    environment: 'node',
  },
})
