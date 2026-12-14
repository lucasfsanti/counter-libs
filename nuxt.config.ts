// Layer Nuxt com a parte funcional comum aos apps da Counter Game House. Os apps
// entram com
//   extends: ['@countergamehouse/components', '@countergamehouse/libs']
// e recebem os composables (useSupabase, listenLive, usePaged, useShowMore,
// useTagFilter) e utils (fetchAllPages) sem importar. As regras em TS puro são
// importadas pelo caminho:
//   import { normalizeTags } from '@countergamehouse/libs/evento/tags'
export default defineNuxtConfig({
  runtimeConfig: {
    public: {
      // Histórico online (opcional). No build: NUXT_PUBLIC_SUPABASE_URL e
      // NUXT_PUBLIC_SUPABASE_KEY (chave pública; a segurança fica na RLS).
      supabaseUrl: '',
      supabaseKey: '',
      // Onde a sessão de login fica no navegador. Cada app usa a sua.
      supabaseAuthKey: 'counter:auth',
    },
  },
})
