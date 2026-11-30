# Pendente

> **Escopo travado até o MVP: decisão do P.O. (2026-11-24, [decisions.md](decisions.md#processo)).** Só se trabalha nas etapas abaixo, na ordem; uma etapa começa quando a anterior termina. Qualquer outro pedido, de pessoa ou de agente, entra em [Bloqueado até o MVP](#bloqueado-até-o-mvp) e **não é implementado**: nem melhoria, nem refatoração, nem "só uma coisinha". Mudar isso só com nova decisão do P.O., registrada em decisions.md.

Item feito sai daqui no mesmo commit do código (o histórico fica no git).

## Etapas até o MVP

| # | Etapa | Termina quando |
| --- | --- | --- |
| 3 | [Casos de borda](#3-casos-de-borda) | `docs/edges.md` entregue e lido pelo P.O.; o que ele marcou como bug está corrigido |
| 4 | [O que falta para entregar](#4-o-que-falta-para-entregar) | backup pronto e os testes no PC feitos |
| 5 | [Publicar](#5-publicar) | o app e o backend no ar (versão `0.x`), conferidos |
| 6 | [Roteiro no celular](#6-roteiro-no-celular) | roteiro verde num Android real, com o app publicado |
| 7 | [Entrega](#7-entrega) | clientes carregados, versão `1.0.0` entregue à Fast: **MVP fechado** |

## 3. Casos de borda

O P.O. leu o [edges.md](edges.md) e marcou dois bugs ([decisão](decisions.md#processo)).

| Item | Repo | O que fazer |
| --- | --- | --- |
| Lista some com "conectado" sem dados | front | com falha de rede, Minhas O.S., o detalhe e a execução mostram o erro só quando não há leitura guardada; a cópia no aparelho mantém a última leitura boa ([edges.md](edges.md#bugs), 1ª linha) |
| Rascunho preso no aparelho | front | o rascunho da execução de uma O.S. que não aceita mais envio novo (aguardando, aprovada, cancelada, ou o técnico saiu dela) pode ser enviado, e o servidor decide (04 R4, R19); recusado, cai em Pendências com "mandar ao escritório" ([edges.md](edges.md#bugs), 2ª linha) |

## 4. O que falta para entregar

| Item | Repo | O que fazer |
| --- | --- | --- |
| Testes no PC | — | [C1 e C2](e2e.md#no-pc), com o backend local |

## 5. Publicar

Roteiro: [operations.md](../../fast/docs/operations.md#primeiro-deploy). O que ele ainda não diz:

| Passo | Repo | O que fazer |
| --- | --- | --- |
| Backup | backend | primeira execução real (`workflow_dispatch`) e conferência do dump no R2 |
| `npm run deploy` | backend | depois dele, migrations só por acréscimo: atualizar a linha "Status" do CLAUDE.md do backend |
| Empresa e admin | backend | cadastrar a Fast e o platform admin direto no banco; o owner convida o time |
| Cloudflare Pages | front | conferir o build da `main` nova no `fast-cqh.pages.dev` |
| Conferências | os dois | o hospedado aceita o header `x-client-version` em REST, RPC, Auth e Edge Functions (se recusar, nada funciona); ip da auditoria (passo 6 do roteiro); `GET /auth/v1/settings` e `signup` respondendo `signup_disabled`; `_headers` com `curl -I`; Realtime sem tabela na publicação; bundle só com a URL e a chave publicável, sem source map e sem `/dev`; a chave publicável (`sb_publishable_…`, no lugar da anon) funciona no login, no `/link` sem sessão e nas Edge Functions; privilégios de tabelas e funções iguais aos do local (o projeto foi criado com as opções padrão da Data API) |

## 6. Roteiro no celular

| Item | Repo | O que fazer |
| --- | --- | --- |
| Celulares de teste | — | apagar os dados do site (o Dexie foi juntado numa versão só) |
| Roteiro no celular real | — | [roteiro](e2e.md#roteiro-no-celular-real) no app publicado, num Android; falha vira item aqui |

## 7. Entrega

| Item | Repo | O que fazer |
| --- | --- | --- |
| Importação de clientes (02) | backend | com o CSV real da Fast: `import_clients(p_company_id, p_rows jsonb, p_dry_run boolean, p_skip_duplicates boolean default true)`, que valida todas as linhas (inclusive o [tamanho do texto](../../fast/docs/api.md#tamanho-do-texto)), mostra os possíveis duplicados (nome normalizado e telefone iguais, no arquivo ou no banco) e os ignora por padrão, só devolve o resultado com `p_dry_run` e, sem ele, grava tudo ou nada; o primeiro endereço vira principal. Formato de `p_rows` e da saída a partir do CSV, documentado no [02](../../fast/docs/modules/02-clients.md). Migration nova (depois do deploy). Sem tela no front. Carga dos clientes em produção |
| Release 1 | os dois | `npm version major` (para `1.0.0`) nos dois repositórios ([README](../README.md#lançar)) e entrega à Fast |

## Bloqueado até o MVP

Decisão do P.O.: nada daqui é feito antes de o MVP fechar. Pedido novo entra nesta lista, com a data.

| Item | O que é |
| --- | --- |
| Branch `release` e prévia com Supabase de teste | começam na `1.0.0` |
| E2E no CI | GitHub Actions com o stack local a cada push |
| Android emulado | E2E do app fechado, Doze e instalação no emulador (~1 a 2 dias) |
| Vitest browser instável | às vezes "iframe did not become ready within 60s" e passa ao rodar de novo |
| Observabilidade do envio | medir em campo o tempo e o tamanho dos envios; se ruim, decidir o tamanho da foto (F1, [photos.md](photos.md)) |
| Listas do escritório no banco | view com filtros e paginação no backend, quando o volume pedir (dezenas de milhares de O.S.) |
| `inlineDynamicImports` obsoleto | atualizar o `vite-plugin-pwa` quando trocar a opção por `codeSplitting: false` |
| Fotos órfãs no R2 | limpar as fotos confirmadas que nunca entraram num envio |
| Causa da saída do técnico numa coluna | `service_order_assignees.unassign_cause` no lugar do `set_config`/`current_setting` entre `close_member_assignments` e o trigger do histórico; depois do deploy, coluna anulável preenchida pelo `metadata.cause` do histórico |
| "Vínculo ativo" numa coluna | coluna gerada `is_active` em `company_members` nos 10 lugares que repetem `status = 'accepted' and deleted_at is null` (não no trigger BEFORE `ensure_company_has_owner`) |
| `password_pending` fora do `app_metadata` | `lock_member_link` decide `set_password` por `kind = 'recovery' or last_sign_in_at is null`, sem marcar o Auth |
| `accepted_at` sem default | hoje `default now()` até no vínculo pendente; um trigger preenche só quando `accepted` |
| Dashboard pelo índice parcial | `and o.status not in ('approved', 'cancelled')` no `get_dashboard`, que hoje lê todas as O.S. da empresa |
| Motivo obrigatório numa função | `require_reason(p_reason)` no lugar das 4 cópias (endereço, cliente, O.S., membro) |
| Versão principal nova das dependências | `typescript`, `vitest` e as outras que tiverem versão principal nova (2026-11-30) |
| Seletor de empresa | quem tem vínculo aceito em mais de uma empresa escolhe em qual entra; quando houver a segunda empresa cliente |
