# Teste de ponta a ponta (2 utilizadores)

`server.js` arranca um "Supabase" local (PGlite) com as mesmas migrações da base de dados real.
`e2e.py` (Playwright) usa a versão Web da app com dois utilizadores: registo, conta, convite por link,
despesas, saldos, acertos (incluindo tentativa de pagamento duplicado), exclusão de participantes,
cêntimos, edição/eliminação, histórico, estatísticas e categorias. Não toca na base de dados real.

```bash
cd tests/e2e && npm i @electric-sql/pglite && node server.js ../../supabase/migrations &
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 EXPO_PUBLIC_SUPABASE_KEY=local EXPO_BASE_URL=/despesas-partilhadas \
  EXPO_PUBLIC_WEB_URL=http://127.0.0.1:8766/despesas-partilhadas npx expo export -p web --output-dir /tmp/dist
python3 serve.py /tmp/dist &   # 127.0.0.1:8766/despesas-partilhadas
mkdir -p /tmp/shots && python3 e2e.py
```

## Idiomas

`languages.py` abre a app com o dispositivo em cada um dos 9 idiomas, percorre os ecrãs e falha se aparecer texto por traduzir.
Recebe os textos em JSON (a partir da raiz do projeto):

```bash
for l in pt en es fr it de zh ja ru; do echo "export * from './src/i18n/$l';"; done \
  | npx esbuild --bundle --format=cjs --platform=node --loader=ts --outfile=/tmp/dicts.cjs
node -e "require('fs').writeFileSync('/tmp/dicts.json', JSON.stringify(require('/tmp/dicts.cjs')))"
python3 tests/e2e/languages.py /tmp/dicts.json
```
Resultado em 23/12/2026: 26/26 (dois utilizadores) e 77/77 (idiomas).
Variáveis opcionais: `CHROME` (caminho do Chrome) e `SHOTS` (pasta das capturas).
