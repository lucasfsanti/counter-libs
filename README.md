# @countergamehouse/libs

Layer Nuxt com a parte funcional comum aos apps da Counter Game House
(pareadores, timer e telão). Sem tela e sem CSS (o visual fica em
`@countergamehouse/components`) e sem regra de jogo (o que é do Commander,
do Pokémon etc. fica em cada pareador). Veja `docs/ESTUDO-TELAO.md`, seção 7.

## Módulos

| Módulo | O que tem | Como usar |
|---|---|---|
| `nuvem` | `useSupabase` (cliente, ou `null` sem histórico online), `listenLive` / `isLiveTopic` (canal ao vivo do Realtime, dividido entre quem ouve), `nuvem/liveSync` (busca periódica, rajadas de avisos, tabelas aceitas), `fetchAllPages` (consulta de 1000 em 1000), `usePaged` e `useShowMore` (paginação de listas carregadas) | composables e `fetchAllPages` sem importar; `@countergamehouse/libs/nuvem/liveSync` |
| `evento` | `evento/tags` (tags livres, filtro, catálogo, seletor em páginas), `useTagFilter` (filtro na URL), `evento/random` (sorteio com semente, embaralhar, ids), `evento/novidades` (tipos e regras dos avisos lidos) | `@countergamehouse/libs/evento/...`; `useTagFilter` sem importar |
| `arte` | `arte/focus` (foco pelo rosto, posição da arte atrás de um nome), `arte/analyse` (`analyseArt`: face-api e smartcrop no navegador, carregados só na primeira análise) | `@countergamehouse/libs/arte/...` |

## Como usar

```jsonc
// package.json
"dependencies": {
  "@countergamehouse/components": "github:lucasfsanti/counter-components#v0.1.0",
  "@countergamehouse/libs": "github:lucasfsanti/counter-libs#v0.1.0"
}
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  extends: ['@countergamehouse/components', '@countergamehouse/libs'],
  runtimeConfig: {
    public: { supabaseAuthKey: 'meu-app:auth' },
  },
})
```

O app diz o nome do seu canal ao vivo e as tabelas que conhece, por exemplo:

```ts
listenLive(`torneio:${id}`, ['tournaments', 'registrations'] as const, table => recarregar(table))
```

O modelo do detector de rostos (`public/models`, 5 MB) fica no app que usa `analyseArt`.

O Vitest dos apps precisa transformar o TypeScript das bibliotecas:
`server: { deps: { inline: [/@countergamehouse\//] } }`.

## Regras

- Sem `.vue` e sem CSS. Sem citar comandante, mesa de 4, Pokémon...: o teste é
  que o código sirva para qualquer jogo.
- Nada global sem pedir: nenhum plugin, atalho ou CSS registrado sozinho.
- Chaves do navegador e nomes de canal vêm do app (dados que já existem continuam
  abrindo).
- Toda regra tem teste (`npm test`, Vitest).
- Mudança compatível por padrão (campo novo opcional, função nova em vez de mudar
  a assinatura); quando quebrar, a versão principal sobe.

## Enquanto o repositório não existe

O pacote mora em `pacotes/counter-libs` na branch do pareador e entra como
`"file:pacotes/counter-libs"`; os testes rodam junto com os do pareador. Para
levar ao repositório próprio: copiar esta pasta para a raiz do `counter-libs`,
criar a tag `v0.1.0` e trocar a dependência do pareador para
`github:lucasfsanti/counter-libs#v0.1.0`.

## O que ainda não veio

- A fila local-first de envio ao Supabase (`syncState` e a parte genérica do
  `useCloudSync`), o login e a conta: estão misturados com as regras do
  Commander e saem num passo próprio.
- Inscrição online, importação de jogadores por lista/CSV e a lista de Eventos.
- O cache de artes (hoje junto da busca no Scryfall, que vai para o módulo `magic`).

## Versões

A cada merge na `main`, a Action `Release` (`.github/workflows/release.yml`) cria a tag `vX.Y.Z` e a release do
GitHub, com as notas dos PRs. A versão é a do `package.json` quando ela for maior que a última tag; senão, a última
tag com o último número + 1 (ex.: `v0.3.0` → `v0.3.1`). Para uma versão com novidade (número do meio), troque a
`version` do `package.json` no próprio PR. Os apps passam a usar a versão nova trocando o `#vX.Y.Z` no `package.json`.
