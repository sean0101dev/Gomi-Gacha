import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.certs/**', '**/.git/**'] },
  },
  test: { include: ['tests/*.test.{js,jsx}'], environment: 'jsdom', restoreMocks: true },
});
