import { m as createFileRoute, p as lazyRouteComponent } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as stringType, t as objectType } from "../_libs/zod.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/alertas.index-CIXraSkI.js
var $$splitComponentImporter = () => import("./alertas.index-BaKcNdpI.mjs");
var busca = objectType({
	severidade: stringType().optional(),
	estado: stringType().optional(),
	fazenda: stringType().optional(),
	q: stringType().optional()
});
var Route = createFileRoute("/alertas/")({
	validateSearch: busca,
	head: () => ({ meta: [
		{ title: "Centro de alertas · Agro Risco" },
		{
			name: "description",
			content: "Triagem de alertas de risco agrícola com severidade, contexto, recomendação, reconhecimento e trilha temporal."
		},
		{
			property: "og:title",
			content: "Centro de alertas · Agro Risco"
		},
		{
			property: "og:description",
			content: "Reconheça, classifique e investigue alertas de risco da frota agrícola."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter, "component")
});
//#endregion
export { Route as t };
