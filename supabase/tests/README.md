# Testes da base de dados

`logic_test.sql` cria utilizadores fictícios, testa convites, divisão com cêntimos,
saldos, pagamentos sem duplicação, permissões (RLS) e remoção protegida.
Termina sempre com `raise exception 'TESTES_OK: ...'`, o que anula tudo — não deixa dados.
Executar no SQL Editor do Supabase.
