import { Redirect } from 'expo-router';

// O separador "Adicionar" abre diretamente o formulário de nova despesa.
export default function AddTab() {
  return <Redirect href="/expense/new" />;
}
