# Teste de ponta a ponta (2 utilizadores)

`server.js` arranca um "Supabase" local (PGlite) com as mesmas migrações da base de dados real.
`e2e.py` (Playwright) usa a versão Web da app com dois utilizadores: registo, conta, convite por link,
despesas, saldos, acertos (incluindo tentativa de pagamento duplicado), exclusão de participantes,
cêntimos, edição/eliminação, histórico, estatísticas e categorias. Não toca na base de dados real.

```bash
cd tests/e2e && npm i @electric-sql/pglite && node server.js ../../supabase/migrations &
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 EXPO_PUBLIC_SUPABASE_KEY=local EXPO_BASE_URL=/despesas-partilhadas \
  EXPO_PUBLIC_WEB_URL=http://127.0.0.1:8766/despesas-partilhadas npx expo export -p web --output-dir /tmp/dist
# servir /tmp/dist em 127.0.0.1:8766/despesas-partilhadas (com fallback para index.html) e correr: python3 e2e.py
```
Resultado em 21/12/2026: 26/26 verificações passaram.
