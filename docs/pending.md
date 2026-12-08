# Pendente

> **Escopo travado até o MVP: decisão do P.O. (2026-11-24, [decisions.md](decisions.md#processo)).** Só se trabalha nas etapas abaixo, na ordem; uma etapa começa quando a anterior termina. Qualquer outro pedido, de pessoa ou de agente, entra em [Bloqueado até o MVP](#bloqueado-até-o-mvp) e **não é implementado**: nem melhoria, nem refatoração, nem "só uma coisinha". Mudar isso só com nova decisão do P.O., registrada em decisions.md.

Item feito sai daqui no mesmo commit do código (o histórico fica no git).

## Etapas até o MVP

| # | Etapa | Termina quando |
| --- | --- | --- |
| 7 | [Entrega](#7-entrega) | clientes carregados, versão `1.0.0` entregue à Fast: **MVP fechado** |

## 7. Entrega

| Item | Repo | O que fazer |
| --- | --- | --- |
| Preparo da carga (02) | backend | o script (`scripts/import-clients`) está feito. Falta rodá-lo de novo com o ViaCEP liberado, conferir os endereços confirmados, passar a lista de revisão ao usuário e aplicar as respostas dele no `p_rows`. Os dados reais ficam fora do repositório |
| Telefones do time da Fast | backend | a Fast e a dona (Taise) estão cadastradas desde 2026-12-08. Depois que ela convidar o time, gravar os celulares em `profiles.phone` por `supabase db query --remote` (os números estão com o usuário) |
| Carga dos clientes (02) | backend | depois da empresa da Fast: `import_clients` com o `p_rows` final, primeiro com `p_dry_run`, como o owner da Fast ([02](../../fast/docs/modules/02-clients.md#import_clients--owner-manager)) |
| Release 1 | os dois | `npm version major` (para `1.0.0`) nos dois repositórios ([README](../README.md#lançar)) e entrega à Fast |

## Bloqueado até o MVP

Decisão do P.O.: nada daqui é feito antes de o MVP fechar. Pedido novo entra nesta lista, com a data.

| Item | O que é |
| --- | --- |
| Branches, homologação e Husky | `homolog`, segundo Supabase, bucket de fotos, prévia do Pages, deploy por branch e hooks do git nos dois repositórios ([decisões](decisions.md#build-e-versão)) |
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
| Painel do platform admin | pedido de 2026-12-08. Telas: "autosignin" (entrar como um usuário de uma empresa, para suporte; formato a definir); escolher a empresa num combo e ver os donos, gestores e técnicos dela; mini-dashboard por empresa (O.S. no mês e outros números). Backend: a leitura já está pronta (o RLS libera tudo ao admin); faltam as ações, cada uma com teste: cadastrar empresa e primeiro dono (função nova, mexe no Auth como o convite), link de senha para o dono sozinho (`create_password_link` recusa o admin), versão mínima do app (nada escreve `app_settings` pela API), dashboard de uma empresa (`get_dashboard` só aceita dono e gestor), fotos no suporte (`get_photo_urls`), carga de clientes (`import_clients`) e desativar empresa (não existe) |
| Dashboard com gráficos | pedido de 2026-12-08: gráficos e mais detalhes no dashboard do dono e do gestor de cada empresa (ex.: O.S. por mês); o quê, a definir com o P.O. |
