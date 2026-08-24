import { m as createFileRoute, p as lazyRouteComponent } from "../_libs/@tanstack/react-router+[...].mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/equipamentos._id-DtweCKEL.js
var $$splitNotFoundComponentImporter = () => import("./equipamentos._id-Cf9iysfR.mjs");
var $$splitComponentImporter = () => import("./equipamentos._id-D84q4NTt.mjs");
var Route = createFileRoute("/equipamentos/$id")({
	head: () => ({ meta: [
		{ title: "Ficha do equipamento · Agro Risco" },
		{
			name: "description",
			content: "Telemetria, histórico de score, fatores de risco explicáveis e recomendações para um equipamento agrícola segurado."
		},
		{
			property: "og:title",
			content: "Ficha do equipamento · Agro Risco"
		},
		{
			property: "og:description",
			content: "Risco explicável, telemetria e alertas do equipamento monitorado."
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter, "component"),
	notFoundComponent: lazyRouteComponent($$splitNotFoundComponentImporter, "notFoundComponent")
});
//#endregion
export { Route as t };
