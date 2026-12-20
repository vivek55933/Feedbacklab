import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs', 'esm', 'iife'],
  globalName: 'FeedbackLabSDK',
  dts: {
    resolve: true,
  },
  noExternal: ['@feedbacklab/shared'],
  clean: true,
  minify: false,
  sourcemap: true,
  target: 'es2020',
});

