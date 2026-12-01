/* Medições da planta para comparar com os orçamentos: soma os pisos com a versão escolhida em cada um. Sem React. */
import { budget, fixturesOf, roomQty, type Work, type WorkBase } from "../geometry/obra";
import { FURNITURE } from "../trace";
import type { Measure, Unit } from "./orcamentos";

const UNIT_OF: Record<WorkBase, Unit> = { chao: "m2", paredes: "m2", teto: "m2", area: "m2", roupeiros: "ml", agua: "un", verba: "vb" };

type FloorInput = {
  floorH: number | null; // pé direito do piso
  data: { rooms: { id: string; type: string; pts: [number, number][]; ceiling_h?: number | null }[]; els: { type: string; x: number; y: number; ori: "h" | "v"; w: number; h?: number; sym?: string }[] };
};

/** Uma medição por trabalho do separador «Obra», somando todos os pisos (exteriores ficam de fora). */
export function measuresFrom(floors: FloorInput[], works: Work[]): Measure[] {
  const qs = floors.flatMap((f) => f.data.rooms.filter((r) => r.type !== "ext").map((r) => roomQty(r, f.data.els, f.floorH)));
  const fx = floors.map((f) => fixturesOf(f.data.els, FURNITURE)).reduce((a, b) => ({ wardrobeM: a.wardrobeM + b.wardrobeM, waterPoints: a.waterPoints + b.waterPoints }), { wardrobeM: 0, waterPoints: 0 });
  return budget(qs, works, fx).lines.map((l) => ({ job_id: l.id, name: l.name, qty: l.qty, missingH: l.missingH, unit: UNIT_OF[l.base] }));
}
