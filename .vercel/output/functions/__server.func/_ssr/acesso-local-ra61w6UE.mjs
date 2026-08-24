//#region node_modules/.nitro/vite/services/ssr/assets/acesso-local-ra61w6UE.js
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
*      dispositivo. Exige redeploy. Gere o hash com
*      `bun run scripts/gerar-hash.ts`.
*
* O QUE A VARIÁVEL DE AMBIENTE NÃO FAZ: esconder o hash. Uma versão anterior
* deste comentário dizia que ela era "o único jeito de a credencial não ficar
* no bundle público", e isso está errado. Tudo com prefixo `VITE_` é embutido
* no JavaScript do cliente pelo próprio Vite — e teria de ser, porque quem
* confere a senha é o navegador, aqui neste arquivo. Enquanto a conferência
* for no cliente, o hash chega ao cliente. A variável serve para trocar a
* credencial sem mexer no código, não para torná-la secreta.
*/
var CHAVE_STORAGE = "sompo.acesso.local.v1";
var ITERACOES = 15e4;
/**
* Credencial padrão de fábrica: usuário `admin`, senha `admin`.
*
* ATENÇÃO — e agora vale mais do que antes: esta é uma credencial adivinhável
* num site público (https://projeto-sompo.vercel.app). Trate o portal como
* ABERTO a qualquer visitante. O que segura o estrago é o alcance do acesso
* local, descrito no topo deste arquivo: ele destrava a navegação e nada mais.
* Toda `serverFn` continua exigindo JWT do Supabase e papel de admin conferido
* no banco, então ninguém escreve na base por esta porta.
*
* Foi uma escolha deliberada de operação, para a demonstração ser direta. Para
* fechar de novo, troque por VITE_ACESSO_LOCAL_EMAIL / VITE_ACESSO_LOCAL_HASH
* na Vercel (gere o hash com `bun run scripts/gerar-hash.ts`) — mas veja a
* ressalva sobre bundle na função `credencialAtual`.
*/
var USUARIO_PADRAO = "admin";
var HASH_PADRAO = "pbkdf2$150000$omoFyaJRwpqzUDPqv5Xf+Q==$JKCTzaUSmKlLANFKfiOVJ2KODZcr91IC+C8G6j6uq4w=";
function base64(bytes) {
	let s = "";
	for (const b of bytes) s += String.fromCharCode(b);
	return btoa(s);
}
function deBase64(txt) {
	const bin = atob(txt);
	const saida = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) saida[i] = bin.charCodeAt(i);
	return saida;
}
async function derivar(senha, salt, iteracoes) {
	const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(senha), "PBKDF2", false, ["deriveBits"]);
	const bits = await crypto.subtle.deriveBits({
		name: "PBKDF2",
		salt: salt.slice().buffer,
		iterations: iteracoes,
		hash: "SHA-256"
	}, chave, 256);
	return new Uint8Array(bits);
}
/** Gera o hash de uma senha nova. PBKDF2-SHA256, salt aleatório por credencial. */
async function gerarHash(senha) {
	const salt = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16));
	const hash = await derivar(senha, salt, ITERACOES);
	return `pbkdf2$${ITERACOES}$${base64(salt)}$${base64(hash)}`;
}
/** Comparação em tempo constante — não vaza quantos caracteres bateram. */
function iguaisEmTempoConstante(a, b) {
	if (a.length !== b.length) return false;
	let diferenca = 0;
	for (let i = 0; i < a.length; i++) diferenca |= a[i] ^ b[i];
	return diferenca === 0;
}
async function conferirSenha(senha, hashArmazenado) {
	const partes = hashArmazenado.split("$");
	if (partes.length !== 4 || partes[0] !== "pbkdf2") return false;
	const iteracoes = Number(partes[1]);
	if (!Number.isFinite(iteracoes) || iteracoes < 1e3) return false;
	try {
		const salt = deBase64(partes[2]);
		const esperado = deBase64(partes[3]);
		return iguaisEmTempoConstante(await derivar(senha, salt, iteracoes), esperado);
	} catch {
		return false;
	}
}
/**
* Precedência: o que o usuário salvou neste navegador vence a variável de
* ambiente, que vence o padrão de fábrica. Assim uma troca feita na tela tem
* efeito imediato, sem depender de redeploy.
*/
function credencialAtual() {
	if (typeof localStorage !== "undefined") try {
		const bruto = localStorage.getItem(CHAVE_STORAGE);
		if (bruto) {
			const salva = JSON.parse(bruto);
			if (salva.email && salva.hash) return {
				email: salva.email,
				hash: salva.hash,
				origem: "localStorage",
				...salva.alteradaEm ? { alteradaEm: salva.alteradaEm } : {}
			};
		}
	} catch {}
	const emailEnv = {
		"BASE_URL": "/",
		"DEV": false,
		"MODE": "production",
		"PROD": true,
		"SSR": true,
		"TSS_DEV_SERVER": "false",
		"TSS_DEV_SSR_STYLES_BASEPATH": "/",
		"TSS_DEV_SSR_STYLES_ENABLED": "true",
		"TSS_DISABLE_CSRF_MIDDLEWARE_WARNING": "false",
		"TSS_INLINE_CSS_ENABLED": "false",
		"TSS_ROUTER_BASEPATH": "",
		"TSS_SERVER_FN_BASE": "/_serverFn/",
		"VITE_SUPABASE_PROJECT_ID": "mkehammwujmodjwconcl",
		"VITE_SUPABASE_PUBLISHABLE_KEY": "sb_publishable_U937gLlDxWb-LNcTLilI9g_7vDU_Hmt",
		"VITE_SUPABASE_URL": "https://mkehammwujmodjwconcl.supabase.co"
	}["VITE_ACESSO_LOCAL_EMAIL"];
	const hashEnv = {
		"BASE_URL": "/",
		"DEV": false,
		"MODE": "production",
		"PROD": true,
		"SSR": true,
		"TSS_DEV_SERVER": "false",
		"TSS_DEV_SSR_STYLES_BASEPATH": "/",
		"TSS_DEV_SSR_STYLES_ENABLED": "true",
		"TSS_DISABLE_CSRF_MIDDLEWARE_WARNING": "false",
		"TSS_INLINE_CSS_ENABLED": "false",
		"TSS_ROUTER_BASEPATH": "",
		"TSS_SERVER_FN_BASE": "/_serverFn/",
		"VITE_SUPABASE_PROJECT_ID": "mkehammwujmodjwconcl",
		"VITE_SUPABASE_PUBLISHABLE_KEY": "sb_publishable_U937gLlDxWb-LNcTLilI9g_7vDU_Hmt",
		"VITE_SUPABASE_URL": "https://mkehammwujmodjwconcl.supabase.co"
	}["VITE_ACESSO_LOCAL_HASH"];
	if (emailEnv && hashEnv) return {
		email: emailEnv,
		hash: hashEnv,
		origem: "variavel-de-ambiente"
	};
	return {
		email: USUARIO_PADRAO,
		hash: HASH_PADRAO,
		origem: "padrao"
	};
}
/** true quando ainda estamos na credencial de fábrica — a tela avisa o usuário. */
function usandoCredencialPadrao() {
	return credencialAtual().origem === "padrao";
}
async function salvarCredencial(email, senhaNova) {
	const credencial = {
		email: email.trim().toLowerCase(),
		hash: await gerarHash(senhaNova),
		origem: "localStorage",
		alteradaEm: (/* @__PURE__ */ new Date()).toISOString()
	};
	if (typeof localStorage !== "undefined") localStorage.setItem(CHAVE_STORAGE, JSON.stringify(credencial));
	return credencial;
}
/** Volta para a variável de ambiente (ou o padrão de fábrica), descartando a troca local. */
function restaurarCredencial() {
	if (typeof localStorage !== "undefined") localStorage.removeItem(CHAVE_STORAGE);
}
/** Confere e-mail + senha contra a credencial em uso. */
async function autenticarLocalmente(email, senha) {
	const atual = credencialAtual();
	if (email.trim().toLowerCase() !== atual.email.trim().toLowerCase()) return false;
	return conferirSenha(senha, atual.hash);
}
//#endregion
export { restaurarCredencial as a, gerarHash as i, conferirSenha as n, salvarCredencial as o, credencialAtual as r, usandoCredencialPadrao as s, autenticarLocalmente as t };
