# @countergamehouse/libs

Layer Nuxt com a parte funcional comum aos apps da Counter Game House
(pareadores, timer e telão). Sem tela e sem CSS (o visual fica em
`@countergamehouse/components`) e sem regra de jogo (o que é do Commander,
do Pokémon etc. fica em cada pareador). Veja `docs/ESTUDO-TELAO.md`, seção 7.

## Módulos

| Módulo | O que tem | Como usar |
|---|---|---|
| `nuvem` | `useSupabase` (cliente, ou `null` sem histórico online), `listenLive` / `isLiveTopic` (canal ao vivo do Realtime, dividido entre quem ouve), `nuvem/liveSync` (busca periódica, rajadas de avisos, tabelas aceitas), `fetchAllPages` (consulta de 1000 em 1000), `usePaged` e `useShowMore` (paginação de listas carregadas), `nuvem/syncQueue` (fila local-first de envio), `nuvem/syncLedger` (o que já foi enviado e o que falta, no localStorage), `nuvem/account` (login e conta), `nuvem/cloudStatus` (estado mostrado), `nuvem/contentHash` | composables e `fetchAllPages` sem importar; `@countergamehouse/libs/nuvem/...` |
| `evento` | `evento/tags` (tags livres, filtro, catálogo, seletor em páginas), `useTagFilter` (filtro na URL), `evento/random` (sorteio com semente, embaralhar, ids), `evento/novidades` (tipos e regras dos avisos lidos), `evento/registrations` (inscrições online aplicadas aos inscritos), `evento/playerList` (lista de jogadores colada ou em CSV), `evento/eventList` (lista de Eventos: juntar site e navegador, ordem, links) | `@countergamehouse/libs/evento/...`; `useTagFilter` sem importar |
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

## Fila de envio e login

Os apps guardam tudo no navegador e enviam ao histórico online quando dá.
A parte comum fica aqui; o que enviar e como é de cada app:

```ts
import { createAccount } from '@countergamehouse/libs/nuvem/account'
import { createIdListStore, createSyncStateStore } from '@countergamehouse/libs/nuvem/syncLedger'
import { createSyncQueue, GONE } from '@countergamehouse/libs/nuvem/syncQueue'

const account = createAccount({
  client: useSupabase,
  roleKey: 'meu-app:organizer',           // papel confirmado, para abrir sem internet
  redirectTo: () => `${location.origin}/conta`,
  onOrganizer: () => queue.flush(),        // logado como organizador, com internet
})
const queue = createSyncQueue<Torneio>({
  items: () => torneios.value,
  id: t => t.id,
  state: createSyncStateStore('meu-app:sync:v1'),
  deletes: createIdListStore('meu-app:delete:v1'),
  canWrite: () => account.isOrganizer.value && account.online.value,
  push: async t => { /* grava; retorna a data do banco, ou GONE se foi excluído do site */ },
  pushDelete: async id => { /* exclui; pode repetir */ },
  onGone: id => remover(id),
})
account.start()
queue.start()
```

- Envia 1 s depois da última mudança (`markUrgent()` para enviar na hora), um envio
  de cada vez, de novo a cada 60 s enquanto houver pendência e quando a internet volta.
- `saveNow(id)` e `remove(id)` esperam o envio e dizem se chegou ao site.
- `cloudStatus(...)` diz o que mostrar: `disabled`, `signed-out`, `player`, `syncing`,
  `offline`, `error`, `pending` ou `synced`.
- O login usa as funções do banco `ensure_profile`, `is_organizer` e `update_profile`
  (nomes trocáveis em `rpc`). Mensagens de erro em português.

## Inscrição online, lista de jogadores e Eventos

O que vale para qualquer jogo; os campos do jogo vêm do app:

```ts
import { applyRegistrations } from '@countergamehouse/libs/evento/registrations'
import { parsePlayerList } from '@countergamehouse/libs/evento/playerList'

const { changes, entrants } = applyRegistrations({
  entrants: torneio.jogadores,
  acceptsNew: torneio.status !== 'top',
  open: torneio.status === 'inscricoes',
  hasPlayed: id => jaJogou(torneio, id),
  add: inscricao => inscrever(torneio, inscricao),
  fieldsOf: inscricao => ({ deck: inscricao.deck }),   // só quando o jogador muda a inscrição
}, inscricoesDoSite)

parsePlayerList(textoColado, { deck: ['deck', 'baralho'] })   // [{ name, email, extra: { deck } }]
```

`mergeEventRows`, `compareEventRows` e `eventCardLinks` montam a lista de Eventos.

## Regras

- Sem `.vue` e sem CSS. Sem citar comandante, mesa de 4, Pokémon...: o teste é
  que o código sirva para qualquer jogo.
- Nada global sem pedir: nenhum plugin, atalho ou CSS registrado sozinho.
- Chaves do navegador e nomes de canal vêm do app (dados que já existem continuam
  abrindo).
- Toda regra tem teste (`npm test`, Vitest).
- Mudança compatível por padrão (campo novo opcional, função nova em vez de mudar
  a assinatura); quando quebrar, a versão principal sobe.

## O que ainda não veio

- O cache de artes (hoje junto da busca no Scryfall, que vai para o módulo `magic`).

## Versões

A cada merge na `main`, a Action `Release` (`.github/workflows/release.yml`) cria a tag `vX.Y.Z` e a release do
GitHub, com as notas dos PRs. A versão é a do `package.json` quando ela for maior que a última tag; senão, a última
tag com o último número + 1 (ex.: `v0.3.0` → `v0.3.1`). Para uma versão com novidade (número do meio), troque a
`version` do `package.json` no próprio PR. Os apps passam a usar a versão nova trocando o `#vX.Y.Z` no `package.json`.
