/**
 * Acesso local — login que NÃO depende do Supabase.
 *
 * Por que existe: enquanto o projeto Supabase não tem as migrações aplicadas
 * nem as variáveis de ambiente no servidor, ninguém consegue entrar no app,
 * e a plataforma inteira (que roda no navegador, com o motor de simulação)
 * fica inacessível. Este módulo destrava a interface sem abrir o banco.
 *
 * ATÉ ONDE ELE VAI — e é importante ser exato aqui:
 *
 *   ✔ destrava toda a navegação e as telas alimentadas pelo motor local:
 *     dashboard, mapa, alertas simulados, equipamentos, IA determinística,
 *     simulação, relatórios, portfólio, auditoria e o seletor "Visualizar como";
 *
 *   ✘ NÃO autentica no servidor. As `serverFn` continuam exigindo um JWT real
 *     do Supabase (`requireSupabaseAuth`) e papel de admin verificado no banco
 *     (`exigirAdmin`). Isso é deliberado: se o acesso local liberasse essas
 *     funções, qualquer pessoa com a URL pública do site teria escrita no banco
 *     da seguradora. A verificação de verdade tem que morar no servidor.
 *
 * Ou seja: é um portão de apresentação e trabalho, não uma fronteira de
 * segurança. A fronteira de segurança continua sendo o Supabase.
 *
 * COMO TROCAR A CREDENCIAL (dois caminhos, com alcances diferentes):
 *
 *   1. Pela tela /acesso-local — vale só para o navegador onde foi feita a
 *      troca (fica em localStorage), e vale na hora, sem redeploy.
 *   2. Pelas variáveis de ambiente VITE_ACESSO_LOCAL_EMAIL e
 *      VITE_ACESSO_LOCAL_HASH na Vercel — vale para todo mundo, em qualquer
 *      dispositivo, e é o único jeito de a credencial não ficar no bundle
 *      público. Exige redeploy. Gere o hash com `bun run scripts/gerar-hash.ts`.
 */

const CHAVE_STORAGE = "sompo.acesso.local.v1";
const ITERACOES = 150000;

/**
 * Credencial padrão de fábrica.
 *
 * ATENÇÃO: este hash viaja no bundle JavaScript, que é público em
 * https://projeto-sompo.vercel.app. Enquanto a senha padrão estiver em uso,
 * trate o site como aberto a quem souber a senha do repositório. Trocar por
 * VITE_ACESSO_LOCAL_HASH na Vercel resolve isso de verdade.
 */
const EMAIL_PADRAO = "admin@agrorisco.local";
const HASH_PADRAO =
  "pbkdf2$150000$k8mBeXsPAfe5OFHaZCtTnA==$DHmV41Ifxucr7WEIrSI6BmtHJqUselmvco8RSap9fNc=";

export interface CredencialLocal {
  email: string;
  /** Formato: pbkdf2$<iteracoes>$<saltBase64>$<hashBase64>. Senha em texto puro nunca é gravada. */
  hash: string;
  /** De onde veio a credencial em uso — mostrado na tela para não haver dúvida. */
  origem: "localStorage" | "variavel-de-ambiente" | "padrao";
  alteradaEm?: string;
}

/* ------------------------------------------------------------------ */
/* Hash                                                                */
/* ------------------------------------------------------------------ */

function base64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function deBase64(txt: string): Uint8Array {
  const bin = atob(txt);
  const saida = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) saida[i] = bin.charCodeAt(i);
  return saida;
}

async function derivar(senha: string, salt: Uint8Array, iteracoes: number): Promise<Uint8Array> {
  const chave = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(senha),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    // `salt` precisa ser um ArrayBuffer "puro" para o tipo do WebCrypto.
    {
      name: "PBKDF2",
      salt: salt.slice().buffer as ArrayBuffer,
      iterations: iteracoes,
      hash: "SHA-256",
    },
    chave,
    256,
  );
  return new Uint8Array(bits);
}

/** Gera o hash de uma senha nova. PBKDF2-SHA256, salt aleatório por credencial. */
export async function gerarHash(senha: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivar(senha, salt, ITERACOES);
  return `pbkdf2$${ITERACOES}$${base64(salt)}$${base64(hash)}`;
}

/** Comparação em tempo constante — não vaza quantos caracteres bateram. */
function iguaisEmTempoConstante(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a[i]! ^ b[i]!;
  return diferenca === 0;
}

export async function conferirSenha(senha: string, hashArmazenado: string): Promise<boolean> {
  const partes = hashArmazenado.split("$");
  if (partes.length !== 4 || partes[0] !== "pbkdf2") return false;
  const iteracoes = Number(partes[1]);
  if (!Number.isFinite(iteracoes) || iteracoes < 1000) return false;
  try {
    const salt = deBase64(partes[2]!);
    const esperado = deBase64(partes[3]!);
    const obtido = await derivar(senha, salt, iteracoes);
    return iguaisEmTempoConstante(obtido, esperado);
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Credencial em uso                                                   */
/* ------------------------------------------------------------------ */

/**
 * Precedência: o que o usuário salvou neste navegador vence a variável de
 * ambiente, que vence o padrão de fábrica. Assim uma troca feita na tela tem
 * efeito imediato, sem depender de redeploy.
 */
export function credencialAtual(): CredencialLocal {
  if (typeof localStorage !== "undefined") {
    try {
      const bruto = localStorage.getItem(CHAVE_STORAGE);
      if (bruto) {
        const salva = JSON.parse(bruto) as Partial<CredencialLocal>;
        if (salva.email && salva.hash) {
          return {
            email: salva.email,
            hash: salva.hash,
            origem: "localStorage",
            ...(salva.alteradaEm ? { alteradaEm: salva.alteradaEm } : {}),
          };
        }
      }
    } catch {
      /* storage corrompido: cai para a variável de ambiente / padrão */
    }
  }

  const emailEnv = import.meta.env["VITE_ACESSO_LOCAL_EMAIL"] as string | undefined;
  const hashEnv = import.meta.env["VITE_ACESSO_LOCAL_HASH"] as string | undefined;
  if (emailEnv && hashEnv) {
    return { email: emailEnv, hash: hashEnv, origem: "variavel-de-ambiente" };
  }

  return { email: EMAIL_PADRAO, hash: HASH_PADRAO, origem: "padrao" };
}

/** true quando ainda estamos na credencial de fábrica — a tela avisa o usuário. */
export function usandoCredencialPadrao(): boolean {
  return credencialAtual().origem === "padrao";
}

export async function salvarCredencial(email: string, senhaNova: string): Promise<CredencialLocal> {
  const credencial: CredencialLocal = {
    email: email.trim().toLowerCase(),
    hash: await gerarHash(senhaNova),
    origem: "localStorage",
    alteradaEm: new Date().toISOString(),
  };
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(CHAVE_STORAGE, JSON.stringify(credencial));
  }
  return credencial;
}

/** Volta para a variável de ambiente (ou o padrão de fábrica), descartando a troca local. */
export function restaurarCredencial() {
  if (typeof localStorage !== "undefined") localStorage.removeItem(CHAVE_STORAGE);
}

/** Confere e-mail + senha contra a credencial em uso. */
export async function autenticarLocalmente(email: string, senha: string): Promise<boolean> {
  const atual = credencialAtual();
  if (email.trim().toLowerCase() !== atual.email.trim().toLowerCase()) return false;
  return conferirSenha(senha, atual.hash);
}
