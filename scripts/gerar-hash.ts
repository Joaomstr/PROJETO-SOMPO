/**
 * Gera o hash de uma senha do acesso local — `bun run scripts/gerar-hash.ts`.
 *
 * `src/dominio/acesso-local.ts` já mandava rodar este script, mas ele nunca
 * existiu. Agora existe, e não reimplementa nada: importa a mesma `gerarHash`
 * que o navegador usa, então o formato é o mesmo por construção — se o número
 * de iterações ou o algoritmo mudarem lá, mudam aqui junto.
 *
 * Uso:
 *   bun run scripts/gerar-hash.ts                 # pergunta a senha
 *   bun run scripts/gerar-hash.ts minhaSenha      # senha como argumento
 *
 * A saída vai para `VITE_ACESSO_LOCAL_HASH` na Vercel, ou para o
 * `HASH_PADRAO` do módulo.
 *
 * Uma ressalva que vale repetir aqui: a conferência da senha acontece NO
 * NAVEGADOR, então o hash precisa chegar ao navegador de algum jeito — pelo
 * bundle ou por variável `VITE_`, que o Vite também embute no bundle. Não há
 * como escondê-lo enquanto o acesso local for verificado no cliente. Ele
 * protege contra quem não sabe a senha, não contra quem lê o JavaScript.
 */
import { gerarHash } from "../src/dominio/acesso-local";

const senha = process.argv[2] ?? prompt("Senha nova:");

if (!senha) {
  console.error("Nenhuma senha informada.");
  process.exit(1);
}

const hash = await gerarHash(senha);

console.log(`\nSenha : ${senha}`);
console.log(`Hash  : ${hash}\n`);
console.log("Onde usar:");
console.log("  · Vercel → Settings → Environment Variables → VITE_ACESSO_LOCAL_HASH");
console.log("  · ou HASH_PADRAO em src/dominio/acesso-local.ts\n");
