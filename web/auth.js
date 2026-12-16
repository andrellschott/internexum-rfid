// Versão estática: não há servidor, então a senha é conferida no próprio navegador.
// Serve para o protótipo; não é proteção de verdade (os dados ficam no aparelho).
const PREFIXO = "texto:";
export const gerarHash = (senha) => PREFIXO + senha;
export const conferirSenha = (senha, guardado) => guardado === PREFIXO + senha;
