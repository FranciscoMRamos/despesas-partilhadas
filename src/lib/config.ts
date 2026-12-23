/**
 * Configuração pública da app.
 *
 * A "publishable key" do Supabase é PÚBLICA por natureza (vai dentro de
 * qualquer app/site) — a proteção dos dados é feita pelas regras de
 * segurança (RLS) na base de dados. Nenhuma chave secreta fica no código.
 * Podem ser substituídas por variáveis de ambiente EXPO_PUBLIC_*.
 */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://yxjsbitupwmbgcytfxnu.supabase.co';
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? 'sb_publishable_Zh0fKnAo3rxTrsvw2xcPvg_X66ITT1a';

/** Endereço público da versão Web (usado nos links de convite e emails). */
export const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL ?? 'https://franciscomramos.github.io/despesas-partilhadas').replace(/\/$/, '');

/**
 * Página de instalação da app Android (Expo). Aponta para uma build concreta:
 * atualizar quando se gerar um novo .apk.
 */
export const ANDROID_INSTALL_URL =
  'https://expo.dev/accounts/franciscomramos/projects/despesas-partilhadas/builds/87680451-2a36-4fc3-842a-65535aee65bd';

export const APP_NAME = 'Despesas Partilhadas';

/** Chave local para guardar um convite aberto antes de iniciar sessão. */
export const PENDING_INVITE_KEY = 'pending-invite';
