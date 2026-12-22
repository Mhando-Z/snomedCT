import { conceptDetails, overview, search } from "@/lib/terminology";

export function GET(request) {
  const params = request.nextUrl.searchParams;
  const mode = params.get("view");
  const page = Math.max(1, Math.min(100000, Number.parseInt(params.get("page"), 10) || 1));
  try {
    if (mode === "overview") return Response.json(overview());
    if (mode === "concept") {
      const id = params.get("id") ?? "";
      if (!/^[1-9]\d{5,17}$/.test(id)) return Response.json({ error: "Enter a valid SNOMED CT concept ID." }, { status: 400 });
      const concept = conceptDetails(id, page);
      return concept ? Response.json(concept) : Response.json({ error: "This concept is absent from the release." }, { status: 404 });
    }
    return Response.json(search({
      query: (params.get("q") ?? "").trim().slice(0, 120),
      tag: (params.get("tag") ?? "").slice(0, 100),
      status: params.get("status"),
      written: params.get("written") === "1",
      page,
    }));
  } catch (error) {
    console.error("SNOMED CT data request failed", error);
    return Response.json({ error: "The terminology index is unavailable. Run npm run index:snomed in the app folder, then restart the server." }, { status: 503 });
  }
}
