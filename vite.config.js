import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    server: {
      fs: { deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.certs/**', '**/.git/**'] },
      proxy: { '/api': { target: env.GOMI_API_TARGET || 'http://192.168.1.101:8011', changeOrigin: true } },
    },
    preview: {
      proxy: { '/api': { target: env.GOMI_API_TARGET || 'http://192.168.1.101:8011', changeOrigin: true } },
    },
    test: { include: ['tests/*.test.{js,jsx}'], environment: 'jsdom', restoreMocks: true },
  };
});
