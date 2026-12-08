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
| Campos do cliente (02) | os dois | `clients.trade_name`; tabela `client_private` (`document`: CPF ou CNPJ, só dígitos; `email`), lida e escrita só por owner e manager; `create_client` com os três; no escritório: formulário, detalhe, tabela e busca; o técnico vê "Fantasia (Razão)" ([decisões](decisions.md#02-clientes)) |
| Preparo da carga (02) | backend | script que lê o CSV do ERP e gera o `p_rows` pelas [regras da carga](decisions.md#02-clientes), mais a lista do que não se confirmou para o usuário ler. Os dados reais ficam fora do repositório |
| Importação de clientes (02) | backend | `import_clients(p_company_id, p_rows jsonb, p_dry_run boolean, p_skip_duplicates boolean default true)`, que valida todas as linhas (inclusive o [tamanho do texto](../../fast/docs/api.md#tamanho-do-texto)), mostra os possíveis duplicados (nome normalizado e telefone iguais, ou documento igual, no arquivo ou no banco) e os ignora por padrão, só devolve o resultado com `p_dry_run` e, sem ele, grava tudo ou nada. Cada linha traz nome, fantasia, telefone, documento, email, observações e os endereços (o primeiro vira principal). Formato de `p_rows` e da saída documentado no [02](../../fast/docs/modules/02-clients.md). Migration nova. Sem tela no front. Carga dos clientes em produção |
| Empresa da Fast | backend | cadastrar a Fast e o owner dela direto no banco, como a MIG (a empresa de teste do roteiro, com o platform admin, em 2026-11-30); o owner convida o time |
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
