/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // TEST-4: o E2E da homologação (scripts/e2e-homolog.mjs) compila numa pasta própria, limpa a cada rodada, para a
  // conferência do ref ler só o que foi compilado com as variáveis da homologação. Fora dele, nada muda (.next).
  ...(process.env.E2E_HOMOLOG_TRAVADO === '1' ? { distDir: '.next-homolog' } : {}),
};

export default nextConfig;
