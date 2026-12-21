# Despesas Partilhadas

Aplicação de gestão de despesas partilhadas, inspirada no Tricount, para famílias, casais e grupos de amigos.
Funciona em **Android**, **iPhone** e **Web** (computador), com uma base de dados central e sincronização em tempo real.

- **Versão Web:** https://franciscomramos.github.io/despesas-partilhadas
- **Instruções simples (para quem não programa):** [INSTRUCOES.md](INSTRUCOES.md)

## Funcionalidades (versão 1)

- Registo, entrada e recuperação de palavra-passe por email
- Várias contas partilhadas (Casa, Casal, Viagem…) com nome, descrição, ícone e cor; editar, arquivar e eliminar
- Participantes com ou sem conta na app; convites por link partilhável e por email; administradores
- Despesas: descrição, valor, categoria, data, quem pagou, quem entra na divisão, notas
- 13 categorias pré-definidas + categorias personalizadas por conta
- **Divisão igualitária** com cêntimos sempre certos (ex.: 10 € ÷ 3 = 3,34 + 3,33 + 3,33)
- **Acertar contas:** saldos líquidos e **número mínimo de transferências**; marcar como paga; histórico de pagamentos
- Início com saldos, totais do mês/ano e despesas recentes
- Estatísticas: por categoria, por participante, por conta, evolução mensal e comparação entre meses, com filtros
- Histórico de todas as despesas com pesquisa, filtros e ordenação
- Histórico de alterações de cada conta
- Modo claro e escuro; adaptado a telemóvel, tablet e computador

## Tecnologia

| Camada | Tecnologia |
| --- | --- |
| App | React Native + Expo (SDK 58) + TypeScript + Expo Router |
| Dados | Supabase (PostgreSQL, Auth, Realtime) |
| Testes | Vitest (algoritmo) + testes SQL na base de dados |
| Publicação | GitHub Pages (Web) · Expo EAS (Android/iOS) |

## Estrutura

```
src/app/            ecrãs (cada ficheiro é uma rota)
src/components/     componentes visuais (UI, gráficos, formulário de despesa)
src/lib/settle.ts   algoritmo de divisão e de acerto de contas
src/lib/api.ts      comunicação com o Supabase
src/providers/      sessão, tema e sincronização em tempo real
supabase/migrations esquema da base de dados, regras de segurança (RLS) e funções
tests/              testes automáticos
```

## Segurança e consistência

- Todos os valores em **cêntimos inteiros** (nunca há erros de arredondamento).
- **Row Level Security** em todas as tabelas: cada pessoa só vê as contas em que participa.
- As alterações passam por **funções na base de dados** que validam permissões e correm em transação, com bloqueio por conta: duas pessoas a editar ao mesmo tempo nunca deixam os saldos inconsistentes.
- Pagamentos com **chave de idempotência** e verificação de saldo: a mesma transferência nunca é contada duas vezes.
- A chave do Supabase no código é a *publishable key*, pública por natureza. Não há segredos no repositório.

## Preparado para o futuro

O modelo já separa a despesa (`expenses`) das partes de cada pessoa (`expense_shares`) e guarda o método de divisão (`split_method`) e a moeda. Divisão por percentagens, despesas recorrentes, orçamentos, recibos, notificações e conversão de moedas podem ser adicionados sem mudar o que existe.

## Desenvolvimento

```bash
npm install
npm test          # testes do algoritmo
npm run web       # abrir no navegador
npm start         # abrir no telemóvel com a app Expo Go
```
