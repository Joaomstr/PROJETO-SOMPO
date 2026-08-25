import js from "@eslint/js";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import react from "eslint-plugin-react";
import tseslint from "typescript-eslint";

/**
 * Regras que valem para o projeto inteiro, seja o arquivo JavaScript ou
 * TypeScript. Ficam separadas porque a base tem as duas linguagens de
 * propósito: o front é JS e o Campo 3D é TS, e uma regra que valesse só de um
 * lado deixaria metade do código sem cobertura.
 */
const regrasComuns = {
  ...reactHooks.configs.recommended.rules,
  // Sem isto o `no-unused-vars` acusa como não usado todo componente que só
  // aparece dentro de JSX — `<Shell>` não conta como leitura de `Shell` para o
  // parser. Eram 401 falsos positivos, um por import de componente.
  "react/jsx-uses-vars": "error",
  "react/jsx-uses-react": "error",
  "no-restricted-imports": [
    "error",
    {
      paths: [
        {
          name: "server-only",
          message:
            "TanStack Start does not use the Next.js `server-only` package. Rename the module to `*.server.js` or mark it with `@tanstack/react-start/server-only`.",
        },
      ],
    },
  ],
  "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
};

const plugins = { "react-hooks": reactHooks, "react-refresh": reactRefresh, react };

/**
 * `ecmaVersion` acompanha o `target` do tsconfig (ES2022). Enquanto o front era
 * TypeScript isto não aparecia: o parser do TS ignora a opção. Com arquivos
 * .js passando pelo parser padrão, 2020 recusava campo de classe (`estado;`,
 * ES2022) e separador numérico (`5_000`, ES2021) como erro de sintaxe.
 *
 * Os globais são os dois conjuntos porque a aplicação é SSR: o mesmo `src/`
 * tem tela de navegador e server function lendo `process.env`.
 */
const languageOptions = {
  ecmaVersion: 2022,
  globals: { ...globals.browser, ...globals.node },
};

export default tseslint.config(
  { ignores: ["dist", ".output", ".vinxi", ".vercel", "src/routeTree.gen.ts"] },
  {
    // O front: telas, componentes, domínio, server functions e o endpoint
    // público. `parserOptions.ecmaFeatures.jsx` é o que faz o parser padrão
    // aceitar JSX em arquivo .jsx — sem isso, toda tela vira erro de sintaxe.
    extends: [js.configs.recommended],
    files: ["**/*.{js,jsx}"],
    languageOptions: {
      ...languageOptions,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins,
    rules: regrasComuns,
  },
  {
    // O que sobrou em TypeScript: o motor do simulador, o domínio do Campo 3D,
    // o tradutor REV J e a tela que monta os três.
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions,
    plugins,
    rules: {
      ...regrasComuns,
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  eslintPluginPrettier,
);
