import { m as createFileRoute, p as lazyRouteComponent } from "../_libs/@tanstack/react-router+[...].mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/alertas._id-vEV-ubSs.js
var $$splitNotFoundComponentImporter = () => import("./alertas._id-DXaTR-St.mjs");
var $$splitComponentImporter = () => import("./alertas._id-CgSFtlyR.mjs");
var Route = createFileRoute("/alertas/$id")({
	head: () => ({ meta: [
		{ title: "Detalhe do alerta · Agro Risco" },
		{
			name: "description",
			content: "Contexto completo do alerta: fatores de risco, recomendação, histórico de tratativa e trilha de auditoria."
		},
		{
			property: "og:title",
			content: "Detalhe do alerta · Agro Risco"
		},
		{
			property: "og:description",
			content: "Investigue um alerta de risco agrícola e registre a tratativa."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter, "component"),
	notFoundComponent: lazyRouteComponent($$splitNotFoundComponentImporter, "notFoundComponent")
});
//#endregion
export { Route as t };
