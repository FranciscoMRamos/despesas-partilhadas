# Instruções simples

## 1. Usar a app no computador (Web)

Abre **https://franciscomramos.github.io/despesas-partilhadas** → *Criar conta* → já está.

Funciona também no telemóvel pelo navegador. Para ficar como uma "app" no ecrã:
- **iPhone (Safari):** botão Partilhar → *Adicionar ao ecrã principal*.
- **Android (Chrome):** menu ⋮ → *Adicionar ao ecrã principal*.

## 2. Convidar outras pessoas

1. Abre uma conta (ex.: "Despesas de Casa").
2. Toca em **Convidar** → **Partilhar link de convite** e envia o link por WhatsApp, SMS ou email.
3. A pessoa abre o link, cria a conta dela e entra automaticamente na conta partilhada.

Se já tinhas adicionado a pessoa só pelo nome (ex.: "Ana"), toca em **Convidar** ao lado do nome dela: ao entrar, fica com as despesas que já estavam em nome dela.

## 3. Apps Android e iPhone instaláveis (opcional)

A versão Web já funciona em todos os telemóveis. Se quiseres uma app instalável:

### Uma única vez
1. Cria uma conta gratuita em **https://expo.dev/signup**.
2. Em expo.dev: avatar (canto superior direito) → **Account settings** → **Access tokens** → **Create token** → nome "github" → copia o token.
3. No GitHub, abre o repositório → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**:
   - Name: `EXPO_TOKEN`
   - Secret: cola o token → **Add secret**.

### Gerar a app Android (gratuito)
1. No repositório, separador **Actions** → **Apps Android e iOS** → **Run workflow** → plataforma `android`, perfil `preview` → **Run workflow**.
2. Passados ~15 minutos, em expo.dev → o projeto → **Builds** aparece o ficheiro **.apk** com um link/QR code.
3. Envia esse link às pessoas: abrem no Android e instalam (o telemóvel pode pedir para "permitir instalar de fontes desconhecidas").
4. A página do convite tem um botão **Instalar no Android** que abre esse link. Quando gerares um .apk novo, atualiza `ANDROID_INSTALL_URL` em `src/lib/config.ts`.

### Atualizar a app Android sem reinstalar
A partir da versão 1.1.0, mudanças de ecrãs e textos chegam sozinhas às apps instaladas:
1. **Actions** → **Atualizar apps instaladas** → **Run workflow** (com as alterações já no ramo `main`).
2. A app descarrega a atualização ao abrir e mostra-a na abertura seguinte.

Só é preciso gerar um .apk novo quando muda algo nativo (ícone, permissões, novas bibliotecas do telemóvel). Nesse caso, sobe também a `version` em `app.config.ts`.

### iPhone
A Apple só permite instalar apps fora da App Store com uma conta **Apple Developer** (99 €/ano). Com essa conta, escolhe a plataforma `ios` no mesmo botão e a Expo trata do resto (pede-te para entrares na conta Apple). Sem essa conta, usa a versão Web no iPhone (passo 1) — funciona igual.

## 4. Se algo correr mal

- **Não recebo o email de confirmação / recuperação:** ver a secção "Emails" abaixo.
- **Alguém não vê uma despesa:** puxa a lista para baixo para atualizar (a sincronização é automática, mas isto força).

## Emails (confirmação de conta e recuperação de palavra-passe)

O serviço de email incluído no Supabase gratuito só envia para os membros da tua equipa Supabase e tem limite de poucas mensagens por hora. Para que qualquer pessoa receba os emails, liga um serviço de email gratuito (por exemplo, Resend) em
Supabase → o projeto **despesas-partilhadas** → **Authentication** → **Emails** → **SMTP Settings**.
