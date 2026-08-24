import { m as createFileRoute, p as lazyRouteComponent } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as stringType, t as objectType } from "../_libs/zod.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/equipamentos.index-B4IG527t.js
var $$splitComponentImporter = () => import("./equipamentos.index-BX2cqAYF.mjs");
var busca = objectType({
	q: stringType().optional(),
	faixa: stringType().optional(),
	fazenda: stringType().optional()
});
var Route = createFileRoute("/equipamentos/")({
	validateSearch: busca,
	head: () => ({ meta: [
		{ title: "Equipamentos monitorados · Agro Risco" },
		{
			name: "description",
			content: "Frota agrícola segurada com score de risco, tendência, conectividade do rastreador e último contato."
		},
		{
			property: "og:title",
			content: "Equipamentos monitorados · Agro Risco"
		},
		{
			property: "og:description",
			content: "Inventário da frota com risco, tendência e telemetria do dispositivo."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter, "component")
});
//#endregion
export { Route as t };
