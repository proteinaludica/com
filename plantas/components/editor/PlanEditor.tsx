"use client";

import Link from "next/link";
import { BrandLink } from "@/components/Brand";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { signedUrls } from "@/lib/storage";
import { fmtNumber, isLowRes, parsePtNumber } from "@/lib/raster";
import { fitView, panBy, screenToImage, zoomAt, type View } from "@/lib/viewport";
import {
  doorLeaves,
  AREA_TOLERANCE,
  areaDiff,
  bbox,
  edgeOrientation,
  labelPoint,
  pointInPolygon,
  furnitureInside,
  HOLD_TO_MOVE_MS,
  polygonArea,
  rectFromCorners,
  rescalePts,
  round,
  scaleFromMeasures,
  snap,
  splitWithWall,
  translatePts,
  joinAcrossWall,
  wallBetween,
  measureAxis,
  type Measure,
  type Pt,
  compareRooms,
  edgeSpan,
  linkedEdges,
  moveLinked,
  shiftIfOnWall,
  snapBoxToWalls,
  snapOpeningToWall,
  type EdgeRef,
  type RoomChange,
} from "@/lib/geometry";
import {
  EL_TYPES,
  EMPTY_TRACE,
  FURNITURE,
  drawSym,
  pieceSize,
  ROOM_TYPES,
  elLabel,
  newId,
  normalizeTrace,
  roomFill,
  type El,
  type ElType,
  type Room,
  type RoomType,
  type TraceData,
} from "@/lib/trace";
import type { Plan, Project } from "@/lib/types";
import { swingSide } from "@/lib/planSvg";
import { Icon } from "./icons";
import { useAutosave } from "./useAutosave";
import { ObraPanel } from "./ObraPanel";
import { DEFAULT_WORKS, withApartDefaults, type Work } from "@/lib/geometry/obra";

type Mode = "ver" | "calibrar" | "divisoes" | "elementos" | "moveis" | "obra";
type VariantRow = { id: string; name: string; is_original: boolean; locked: boolean; data: TraceData };
type Sel = { kind: "room" | "el"; id: string } | null;
type Scale = { sx: number; sy: number };
type Calib = { measures: Measure[] };
type Action =
  | { kind: "pan"; moved: boolean; start: { x: number; y: number } }
  | { kind: "draw"; start: Pt; cur: Pt; startScreen: { x: number; y: number } }
  | { kind: "edge"; roomId: string; edge: number; before: TraceData; links: EdgeRef[]; walls: ReturnType<typeof edgeSpan>[]; startC: number }
  | { kind: "moveEl"; id: string; off: Pt; before: TraceData; moved: boolean; startScreen: { x: number; y: number } }
  | { kind: "moveRoom"; id: string; start: Pt; before: TraceData; moved: boolean; startScreen: { x: number; y: number }; t0: number }
  | { kind: "tap"; startScreen: { x: number; y: number } };

// cores das medidas: pegas das paredes verticais e largura a verde; das horizontais e comprimento a vermelho
const DIM_GREEN = "#1e8e3e";
const DIM_RED = "#d93025";
const HANDLE_PX = 22; // raio de toque das pegas, em píxeis do ecrã
const MIN_ROOM = 0.3; // m

export function PlanEditor() {
  const { id, planId } = useParams<{ id: string; planId: string }>();
  const router = useRouter();
  const [project, setProject] = useState<Pick<Project, "id" | "name"> | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [floorH, setFloorH] = useState<number | null>(null);
  const [works, setWorks] = useState<Work[]>(DEFAULT_WORKS);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View | null>(null);

  // Escala e calibração
  const [scale, setScale] = useState<Scale | null>(null);
  const [measures, setMeasures] = useState<(Measure & { input: string })[]>([]);
  const [pending, setPending] = useState<Pt | null>(null);

  // Retraço (variante de trabalho)
  const [variantId, setVariantId] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [linked, setLinked] = useState(true);
  const [piece, setPiece] = useState<string>(FURNITURE[0].id);
  const [furnGroup, setFurnGroup] = useState("Todos");
  const [sumSel, setSumSel] = useState<string[]>([]);
  const [data, setData] = useState<TraceData>(EMPTY_TRACE);
  const [dirty, setDirty] = useState(false);
  const dataRef = useRef<TraceData>(EMPTY_TRACE);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  const past = useRef<TraceData[]>([]);
  const future = useRef<TraceData[]>([]);
  const [hist, setHist] = useState({ p: 0, f: 0 });

  const [mode, setMode] = useState<Mode>("ver");
  const [sel, setSel] = useState<Sel>(null);
  const [elType, setElType] = useState<ElType>("porta");
  const [joinFrom, setJoinFrom] = useState<string | null>(null);
  const [opacity, setOpacity] = useState(0.6);
  const [draft, setDraft] = useState<Pt[] | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const [max, setMax] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [varMenu, setVarMenu] = useState(false);
  const [textures, setTextures] = useState(true); // materiais do chão (madeira, mosaico, pedra) // planta em ecrã inteiro (só a planta e a ferramenta escolhida)

  const boxRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; mid: { x: number; y: number } } | null>(null);
  const action = useRef<Action | null>(null);

  /* ---------- Carregar ---------- */
  useEffect(() => {
    (async () => {
      try {
        const sb = supabase();
        const [p, pl, v] = await Promise.all([
          sb.from("projects").select("id,name").eq("id", id).maybeSingle(),
          sb.from("plans").select("*").eq("id", planId).maybeSingle(),
          sb.from("variants").select("id,name,data,locked,is_original,created_at").eq("plan_id", planId).order("created_at"),
        ]);
        if (p.error) throw p.error;
        if (pl.error) throw pl.error;
        if (v.error) throw v.error;
        setProject(p.data);
        const planRow = pl.data as Plan | null;
        setPlan(planRow);
        setFloorH(planRow?.ceiling_h != null ? Number(planRow.ceiling_h) : null);
        // preços à parte: se a coluna ainda não existir, o resto do editor abre na mesma
        const pr = await sb.from("projects").select("prices").eq("id", id).maybeSingle();
        if (!pr.error && Array.isArray(pr.data?.prices)) setWorks(withApartDefaults(pr.data.prices as Work[]));
        if (planRow?.scale_x_px_per_m && planRow.scale_y_px_per_m) setScale({ sx: planRow.scale_x_px_per_m, sy: planRow.scale_y_px_per_m });
        const cal = (planRow?.calib ?? null) as Calib | null;
        if (cal?.measures?.length) setMeasures(cal.measures.map((m) => ({ ...m, input: fmtNumber(m.meters, 2) })));
        const rows: VariantRow[] = (v.data ?? []).map((r) => ({
          id: r.id,
          name: r.name,
          is_original: !!r.is_original,
          locked: !!r.locked,
          data: normalizeTrace(r.data),
        }));
        // A original é a marcada como tal; se nenhuma estiver, a mais antiga.
        const origIdx = Math.max(0, rows.findIndex((r) => r.is_original));
        if (rows.length) rows[origIdx] = { ...rows[origIdx], is_original: true };
        setVariants(rows);
        const row = rows[origIdx];
        if (row) {
          setVariantId(row.id);
          setLocked(row.locked);
          setData(row.data);
        }
        if (planRow?.image_path) {
          const urls = await signedUrls([planRow.image_path]);
          setImgUrl(urls[planRow.image_path] ?? null);
        }
        if (!planRow?.scale_x_px_per_m) setMode("calibrar");
      } catch (e) {
        setErro(e instanceof Error ? e.message : String(e));
      }
    })();
  }, [id, planId]);

  /* ---------- Gravação automática ---------- */
  const saveTrace = useCallback(
    async (d: TraceData) => {
      const sb = supabase();
      if (variantId) {
        const { error } = await sb.from("variants").update({ data: d }).eq("id", variantId);
        if (error) throw error;
        setVariants((vs) => vs.map((v) => (v.id === variantId ? { ...v, data: d } : v)));
      } else {
        const { data: row, error } = await sb
          .from("variants")
          .insert({ plan_id: planId, name: "Original", is_original: false, locked: false, data: d })
          .select("id")
          .single();
        if (error) throw error;
        setVariantId(row.id);
      }
    },
    [variantId, planId],
  );
  const saveStatus = useAutosave(data, dirty, saveTrace);

  /* ---------- Histórico ---------- */
  const commit = useCallback((next: TraceData, before?: TraceData) => {
    past.current.push(before ?? dataRef.current);
    if (past.current.length > 100) past.current.shift();
    future.current = [];
    dataRef.current = next;
    setData(next);
    setDirty(true);
    setHist({ p: past.current.length, f: future.current.length });
  }, []);
  function undo() {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(dataRef.current);
    dataRef.current = prev;
    setData(prev);
    setDirty(true);
    setSel(null);
    setHist({ p: past.current.length, f: future.current.length });
  }
  function redo() {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(dataRef.current);
    dataRef.current = next;
    setData(next);
    setDirty(true);
    setSel(null);
    setHist({ p: past.current.length, f: future.current.length });
  }

  /* ---------- Vista ---------- */
  const imgW = plan?.image_w ?? 1;
  const imgH = plan?.image_h ?? 1;
  const minScale = useCallback(() => {
    const box = boxRef.current;
    if (!box) return 0.01;
    return fitView(imgW, imgH, box.clientWidth, box.clientHeight).scale * 0.5;
  }, [imgW, imgH]);
  const fit = useCallback(() => {
    const box = boxRef.current;
    if (!box || !plan?.image_w) return;
    setView(fitView(imgW, imgH, box.clientWidth, box.clientHeight));
  }, [imgW, imgH, plan]);
  useEffect(() => {
    if (loaded) fit();
  }, [loaded, fit]);
  // teclado: Delete / Backspace apaga o que está selecionado (fora de campos de texto)
  const delRef = useRef<() => void>(() => {});
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        delRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // ao entrar ou sair do ecrã inteiro, a área muda de tamanho: reenquadrar
  useEffect(() => {
    if (!loaded) return;
    const raf = requestAnimationFrame(() => fit());
    return () => cancelAnimationFrame(raf);
  }, [max, loaded, fit]);
  useEffect(() => {
    if (!max) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMax(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [max]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      const r = box!.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      setView((v) => (v ? zoomAt(v, factor, e.clientX - r.left, e.clientY - r.top, minScale()) : v));
    }
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => box.removeEventListener("wheel", onWheel);
  }, [minScale, imgUrl]);

  /* ---------- Conversões ---------- */
  const editable = !locked;
  const sx = scale?.sx ?? 1;
  const sy = scale?.sy ?? 1;
  const toM = (p: { x: number; y: number }): Pt => [p.x / sx, p.y / sy];
  const X = (m: number) => m * sx;
  const Y = (m: number) => m * sy;

  function local(e: React.PointerEvent) {
    const r = boxRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function imgPt(s: { x: number; y: number }) {
    return view ? screenToImage(view, s.x, s.y) : { x: 0, y: 0 };
  }

  /* ---------- Acertos ---------- */
  const rooms = data.rooms;
  const selRoom = sel?.kind === "room" ? (rooms.find((r) => r.id === sel.id) ?? null) : null;
  // caixa de medidas: divisão escolhida ou retângulo a ser desenhado
  const liveBox = (() => {
    const pts = draft && draft.length >= 3 ? draft : selRoom && (mode === "divisoes" || mode === "ver") ? selRoom.pts : null;
    if (!pts) return null;
    const b = bbox(pts);
    if (b.w < 0.01 || b.h < 0.01) return null;
    return { name: draft ? "Nova divisão" : selRoom!.name, area: polygonArea(pts), w: b.w, h: b.h, rect: pts.length === 4 };
  })();
  const selEl = sel?.kind === "el" ? (data.els.find((e) => e.id === sel.id) ?? null) : null;

  function hitRoom(m: Pt): Room | null {
    const hits = rooms.filter((r) => pointInPolygon(m, r.pts));
    if (!hits.length) return null;
    return hits.sort((a, b) => polygonArea(a.pts) - polygonArea(b.pts))[0];
  }
  function hitEl(m: Pt, only?: "movel" | "aberturas"): El | null {
    const tol = view ? HANDLE_PX / view.scale / Math.min(sx, sy) : 0.3;
    const list = data.els.filter((e) => (only === "movel" ? e.type === "movel" : only === "aberturas" ? e.type !== "movel" : true));
    // as aberturas ficam por cima dos móveis
    const ordered = [...list.filter((e) => e.type !== "movel"), ...list.filter((e) => e.type === "movel")];
    return (
      ordered.find((e) => {
        if (e.type === "movel") {
          const z = pieceSize(e);
          return Math.abs(m[0] - e.x) <= z.w / 2 && Math.abs(m[1] - e.y) <= z.h / 2;
        }
        const hw = Math.max(e.ori === "h" ? e.w / 2 : (e.d ?? 0.15) / 2, tol);
        const hh = Math.max(e.ori === "v" ? e.w / 2 : (e.d ?? 0.15) / 2, tol);
        return Math.abs(m[0] - e.x) <= hw && Math.abs(m[1] - e.y) <= hh;
      }) ?? null
    );
  }
  function hitEdge(s: { x: number; y: number }, r: Room): number | null {
    if (!view) return null;
    for (let i = 0; i < r.pts.length; i++) {
      const a = r.pts[i];
      const b = r.pts[(i + 1) % r.pts.length];
      const mx = view.tx + X((a[0] + b[0]) / 2) * view.scale;
      const my = view.ty + Y((a[1] + b[1]) / 2) * view.scale;
      if (Math.hypot(s.x - mx, s.y - my) <= HANDLE_PX) return i;
    }
    return null;
  }

  /* ---------- Gestos ---------- */
  function onPointerDown(e: React.PointerEvent) {
    // toques nos botões e caixas por cima da planta (🗑, ↶, zoom, avisos) não podem chegar à planta:
    // senão o toque «seleciona nada» e tira a seleção antes de o botão a apagar
    if ((e.target as Element).closest("button, input, select, textarea, a, [data-ui]")) return;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const s = local(e);
    pointers.current.set(e.pointerId, s);
    if (pointers.current.size === 2) {
      action.current = null;
      setDraft(null);
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
      return;
    }
    if (pointers.current.size > 2) return;
    const m = toM(imgPt(s));

    if (mode === "calibrar") {
      action.current = { kind: "tap", startScreen: s };
      return;
    }
    if (editable && scale) {
      if (selRoom && mode === "divisoes") {
        const edge = hitEdge(s, selRoom);
        if (edge != null) {
          const ref = { roomId: selRoom.id, edge };
          const links = linked ? linkedEdges(rooms, ref) : [];
          const walls = [edgeSpan(selRoom.pts, edge), ...links.map((l) => edgeSpan(rooms.find((r) => r.id === l.roomId)!.pts, l.edge))];
          action.current = { kind: "edge", roomId: selRoom.id, edge, before: data, links, walls, startC: walls[0].c };
          return;
        }
        // arrastar dentro da divisão escolhida move-a inteira
        if (pointInPolygon(m, selRoom.pts)) {
          action.current = { kind: "moveRoom", id: selRoom.id, start: m, before: data, moved: false, startScreen: s, t0: e.timeStamp };
          return;
        }
      }
      if (mode === "elementos" || mode === "moveis") {
        const el = hitEl(m, mode === "moveis" ? "movel" : "aberturas");
        if (el) {
          setSel({ kind: "el", id: el.id });
          action.current = { kind: "moveEl", id: el.id, off: [el.x - m[0], el.y - m[1]], before: data, moved: false, startScreen: s };
          return;
        }
        action.current = { kind: "tap", startScreen: s };
        return;
      }
      if (mode === "divisoes") {
        action.current = { kind: "draw", start: m, cur: m, startScreen: s };
        return;
      }
    }
    action.current = { kind: "pan", moved: false, start: s };
  }

  function onPointerMove(e: React.PointerEvent) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = local(e);
    pointers.current.set(e.pointerId, cur);

    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const p0 = pinch.current;
      setView((v) => (v && p0.dist ? zoomAt(panBy(v, mid.x - p0.mid.x, mid.y - p0.mid.y), dist / p0.dist, mid.x, mid.y, minScale()) : v));
      pinch.current = { dist, mid };
      return;
    }
    const act = action.current;
    if (!act) return;
    const m = toM(imgPt(cur));
    if (act.kind === "tap" && Math.hypot(cur.x - act.startScreen.x, cur.y - act.startScreen.y) > 8) {
      action.current = { kind: "pan", moved: true, start: act.startScreen };
      setView((v) => (v ? panBy(v, cur.x - prev.x, cur.y - prev.y) : v));
      return;
    }
    if (act.kind === "pan") {
      if (Math.hypot(cur.x - act.start.x, cur.y - act.start.y) > 6) act.moved = true;
      setView((v) => (v ? panBy(v, cur.x - prev.x, cur.y - prev.y) : v));
    } else if (act.kind === "draw") {
      act.cur = m;
      setDraft(rectFromCorners([snap(act.start[0]), snap(act.start[1])], [snap(m[0]), snap(m[1])]));
    } else if (act.kind === "edge") {
      const r0 = act.before.rooms.find((q) => q.id === act.roomId);
      if (!r0) return;
      const to = snap(act.walls[0].o === "h" ? m[1] : m[0]);
      const nextRooms = moveLinked(act.before.rooms, { roomId: act.roomId, edge: act.edge }, to, act.links);
      if (nextRooms.some((q) => polygonArea(q.pts) < 0.05)) return;
      const delta = to - act.startC;
      const nextEls = act.before.els.map((el) => {
        if (el.type === "movel") return el;
        let p: Pt = [el.x, el.y];
        for (const w of act.walls) {
          if (w.o !== el.ori) continue; // só as aberturas ao longo desta parede
          const q = shiftIfOnWall(p, w, delta);
          if (q !== p) {
            p = q;
            break;
          }
        }
        return p[0] === el.x && p[1] === el.y ? el : { ...el, x: round(p[0], 4), y: round(p[1], 4) };
      });
      setData({ rooms: nextRooms, els: nextEls });
    } else if (act.kind === "moveRoom") {
      if (!act.moved) {
        if (Math.hypot(cur.x - act.startScreen.x, cur.y - act.startScreen.y) <= 6) return;
        // deslizar logo = mexer a vista; só arrasta a divisão inteira depois de segurar o dedo um pouco
        if (e.timeStamp - act.t0 < HOLD_TO_MOVE_MS) {
          action.current = { kind: "pan", moved: true, start: act.startScreen };
          setView((v) => (v ? panBy(v, cur.x - prev.x, cur.y - prev.y) : v));
          return;
        }
      }
      act.moved = true;
      const dx = snap(m[0] - act.start[0]);
      const dy = snap(m[1] - act.start[1]);
      setData((d) => ({
        ...d,
        rooms: act.before.rooms.map((q) => (q.id === act.id ? { ...q, pts: translatePts(q.pts, dx, dy) } : q)),
      }));
    } else if (act.kind === "moveEl") {
      // um toque com o dedo mexe sempre uns píxeis: só arrasta depois de 6 px
      if (!act.moved) {
        const cur = local(e);
        if (Math.hypot(cur.x - act.startScreen.x, cur.y - act.startScreen.y) <= 6) return;
      }
      act.moved = true;
      let nx = snap(m[0] + act.off[0], 0.01);
      let ny = snap(m[1] + act.off[1], 0.01);
      const el = act.before.els.find((q) => q.id === act.id);
      if (el?.type === "movel" && !e.altKey) {
        const z = pieceSize(el);
        [nx, ny] = snapBoxToWalls(nx, ny, z.w, z.h, rooms);
      } else if (el) {
        // portas e janelas deslizam ao longo da parede; só saem dela se arrastares mais de 40 cm para o lado
        if (el.ori === "h" && Math.abs(ny - el.y) < 0.4) ny = el.y;
        if (el.ori === "v" && Math.abs(nx - el.x) < 0.4) nx = el.x;
      }
      setData((d) => ({ ...d, els: d.els.map((q) => (q.id === act.id ? { ...q, x: nx, y: ny } : q)) }));
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    const s = local(e);
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    const act = action.current;
    action.current = null;
    if (!act) return;
    const m = toM(imgPt(s));
    const isTap = (from: { x: number; y: number }) => Math.hypot(s.x - from.x, s.y - from.y) < 8;

    if (act.kind === "tap" && isTap(act.startScreen)) {
      if (mode === "calibrar") return calibTap(imgPt(s));
      if (mode === "elementos" && editable && scale) return placeEl(m);
      if (mode === "moveis" && editable && scale) return placePiece(m);
    }
    if (act.kind === "pan" && !act.moved) return tapSelect(m);
    if (act.kind === "draw") {
      setDraft(null);
      if (isTap(act.startScreen)) return tapSelect(m);
      const pts = rectFromCorners([snap(act.start[0]), snap(act.start[1])], [snap(m[0]), snap(m[1])]);
      const b = bbox(pts);
      if (b.w < MIN_ROOM || b.h < MIN_ROOM) return;
      const n = rooms.length + 1;
      const room: Room = { id: newId("r"), name: `Divisão ${n}`, type: "quarto", pts };
      commit({ ...data, rooms: [...rooms, room] });
      setSel({ kind: "room", id: room.id });
    }
    if (act.kind === "edge") commit(data, act.before);
    if (act.kind === "moveRoom") {
      if (act.moved) commit(data, act.before);
      else tapSelect(m);
    }
    if (act.kind === "moveEl" && act.moved) {
      // ao largar uma porta ou janela perto de uma parede na mesma direção, encaixa nela
      const els = data.els.map((q) => (q.id === act.id && isOpening(q) ? snapOpeningToWall(q, data.rooms, q.ori) : q));
      commit({ ...data, els }, act.before);
    }
  }

  function tapSelect(m: Pt) {
    const el = hitEl(m);
    if (el) {
      setSel({ kind: "el", id: el.id });
      setJoinFrom(null);
      return;
    }
    const r = hitRoom(m);
    if (joinFrom && r && r.id !== joinFrom) return joinRooms(joinFrom, r.id);
    setSel(r ? { kind: "room", id: r.id } : null);
  }

  /* ---------- Calibração ---------- */
  function calibTap(p: { x: number; y: number }) {
    if (measures.length >= 2 && !pending) {
      setAviso("Já tens 2 medidas. Apaga uma para fazer outra.");
      return;
    }
    if (!pending) {
      setPending([p.x, p.y]);
      return;
    }
    setMeasures((ms) => [...ms, { a: pending, b: [p.x, p.y], meters: 0, input: "" }]);
    setPending(null);
  }

  async function saveScale() {
    setAviso(null);
    const parsed = measures.map((m) => ({ a: m.a, b: m.b, meters: parsePtNumber(m.input) ?? 0 }));
    if (parsed.some((m) => !(m.meters > 0))) {
      setAviso("Escreve a medida real (em metros) de cada traço.");
      return;
    }
    const next = scaleFromMeasures(parsed);
    if (!next || !plan) {
      setAviso("Faz pelo menos um traço com 2 toques na planta.");
      return;
    }
    if (parsed.length === 2) {
      const axes = parsed.map(measureAxis);
      if (!(axes.includes("x") && axes.includes("y")))
        setAviso("Com 2 medidas, uma deve ser horizontal e a outra vertical. Usei só a primeira para as duas direções.");
    }
    try {
      const { error } = await supabase()
        .from("plans")
        .update({ scale_x_px_per_m: next.sx, scale_y_px_per_m: next.sy, calib: { measures: parsed } })
        .eq("id", plan.id);
      if (error) throw error;
      if (scale && (data.rooms.length || data.els.length)) {
        const re: TraceData = {
          rooms: data.rooms.map((r) => ({ ...r, pts: rescalePts(r.pts, scale, next) })),
          els: data.els.map((el) => {
            const [[x, y]] = rescalePts([[el.x, el.y]], scale, next);
            return { ...el, x, y };
          }),
        };
        commit(re);
      }
      setScale(next);
      setPlan({ ...plan, scale_x_px_per_m: next.sx, scale_y_px_per_m: next.sy, calib: { measures: parsed } });
      setMode("divisoes");
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  /* ---------- Obra: pé direito e preços ---------- */
  // pé direito do piso: muda logo no ecrã; grava o último valor pedido (toques seguidos em − / + juntam-se numa gravação)
  const floorSave = useRef<{ timer: ReturnType<typeof setTimeout> | null; saved: number | null }>({ timer: null, saved: null });
  useEffect(() => {
    floorSave.current.saved = plan?.ceiling_h != null ? Number(plan.ceiling_h) : null;
  }, [plan]);
  function saveFloorH(v: number | null) {
    if (v != null && (v <= 1 || v >= 10)) return setAviso("O pé direito tem de estar entre 1 e 10 m.");
    const val = v == null ? null : Math.round(v * 100) / 100;
    setFloorH(val);
    const fs = floorSave.current;
    if (fs.timer) clearTimeout(fs.timer);
    fs.timer = setTimeout(async () => {
      fs.timer = null;
      const { error } = await supabase().from("plans").update({ ceiling_h: val }).eq("id", planId);
      if (error) {
        setFloorH(fs.saved);
        setAviso("Não foi possível gravar o pé direito: " + error.message);
      } else fs.saved = val;
    }, 400);
  }
  async function saveWorks(next: Work[]) {
    const before = works;
    setWorks(next);
    const { error } = await supabase().from("projects").update({ prices: next }).eq("id", id);
    if (error) {
      setWorks(before);
      setAviso("Não foi possível gravar os preços: " + error.message);
    }
  }

  /* ---------- Divisões ---------- */
  function updateRoom(rid: string, patch: Partial<Room>) {
    const d = dataRef.current;
    const cur = d.rooms.find((r) => r.id === rid);
    if (!cur) return;
    const changed = (Object.keys(patch) as (keyof Room)[]).some((k) => JSON.stringify(patch[k] ?? null) !== JSON.stringify(cur[k] ?? null));
    if (!changed) return; // evita entradas falsas no histórico (ex.: sair de um campo sem mudar nada)
    commit({ ...d, rooms: d.rooms.map((r) => (r.id === rid ? { ...r, ...patch } : r)) });
  }
  function deleteRoom(rid: string): number {
    const r = rooms.find((q) => q.id === rid);
    const gone = new Set(r ? furnitureInside(data.els, r.pts).map((q) => q.id) : []);
    commit({ rooms: rooms.filter((q) => q.id !== rid), els: data.els.filter((q) => !gone.has(q.id)) });
    setSel(null);
    return gone.size;
  }
  function joinRooms(aId: string, bId: string) {
    const a = rooms.find((r) => r.id === aId);
    const b = rooms.find((r) => r.id === bId);
    setJoinFrom(null);
    if (!a || !b) return;
    // tira a parede entre as duas (se houver) e as portas/vãos que estavam nela
    const wall = wallBetween(a.pts, b.pts);
    const u = joinAcrossWall(a.pts, b.pts);
    if (!u) {
      setAviso("Só dá para juntar divisões vizinhas (encostadas ou com uma parede entre elas).");
      return;
    }
    const inWall = (el: El) => {
      if (!wall || wall.gap <= 0.001 || !isOpening(el)) return false;
      const w = bbox(wall.rect);
      return el.x >= w.x0 - 0.05 && el.x <= w.x1 + 0.05 && el.y >= w.y0 - 0.05 && el.y <= w.y1 + 0.05;
    };
    commit({
      ...data,
      els: data.els.filter((el) => !inWall(el)),
      rooms: rooms
        .filter((r) => r.id !== bId)
        .map((r) => (r.id === aId ? { ...r, pts: u.map(([x, y]) => [round(x, 4), round(y, 4)] as Pt) } : r)),
    });
    setSel({ kind: "room", id: aId });
    setAviso(`Parede tirada: «${b.name}» juntou-se a «${a.name}».`);
  }
  /** Acrescenta uma parede de 10 cm a meio da divisão (┃ vertical = eixo x; ━ horizontal = eixo y). */
  function splitRoom(r: Room, axis: "x" | "y") {
    const b = bbox(r.pts);
    const at = snap(axis === "x" ? (b.x0 + b.x1) / 2 : (b.y0 + b.y1) / 2);
    const parts = splitWithWall(r.pts, axis, at);
    if (!parts) return setAviso("Esta divisão é pequena demais para levar uma parede.");
    const second: Room = { id: newId("r"), name: `${r.name} (2)`, type: r.type, pts: parts[1] };
    commit({ ...data, rooms: [...rooms.map((q) => (q.id === r.id ? { ...q, pts: parts[0], declared_area: null } : q)), second] });
    setSel({ kind: "room", id: r.id });
    if (!linked) setLinked(true);
    setAviso("Parede acrescentada. Arrasta a pega da parede nova para a pores no sítio: a divisão do outro lado acompanha.");
  }
  /** Copia a divisão para o lado (50 cm), para depois a arrastar. */
  function copyRoom(r: Room) {
    const copy: Room = { id: newId("r"), name: `${r.name} (cópia)`, type: r.type, pts: translatePts(r.pts, 0.5, 0.5), ceiling_h: r.ceiling_h };
    commit({ ...data, rooms: [...rooms, copy] });
    setSel({ kind: "room", id: copy.id });
    setAviso("Divisão copiada. Segura o dedo dentro dela e arrasta para a pores no sítio.");
  }

  /* ---------- Elementos ---------- */
  function placeEl(m: Pt) {
    const t = EL_TYPES.find((q) => q.id === elType)!;
    let el: El = { id: newId("e"), type: t.id, label: t.label, x: snap(m[0]), y: snap(m[1]), ori: "h", w: t.w, d: t.d };
    // portas e janelas tocadas perto de uma parede encaixam nela, já na direção certa
    if (isOpening(el)) el = snapOpeningToWall(el, rooms);
    commit({ ...data, els: [...data.els, el] });
    setSel({ kind: "el", id: el.id });
  }
  function placePiece(m: Pt) {
    const pc = FURNITURE.find((f) => f.id === piece)!;
    const [x, y] = snapBoxToWalls(snap(m[0], 0.01), snap(m[1], 0.01), pc.w, pc.d, rooms);
    const el: El = { id: newId("m"), type: "movel", sym: pc.id, label: pc.label, x, y, ori: "h", w: pc.w, d: pc.d, rot: 0 };
    commit({ ...dataRef.current, els: [...dataRef.current.els, el] });
    setSel({ kind: "el", id: el.id });
  }
  /** Porta ou janela: roda 90° e, se houver parede nessa direção ali perto, encaixa nela. */
  function rotateEl(eid: string) {
    const d = dataRef.current;
    const el = d.els.find((q) => q.id === eid);
    if (!el) return;
    const o = el.ori === "h" ? "v" : "h";
    const turned = snapOpeningToWall({ ...el, ori: o, swing: undefined }, d.rooms, o);
    commit({ ...d, els: d.els.map((q) => (q.id === eid ? turned : q)) });
  }
  function rotatePiece(eid: string) {
    const el = dataRef.current.els.find((q) => q.id === eid);
    if (!el) return;
    updateEl(eid, { rot: ((el.rot ?? 0) + 1) % 4 });
  }
  function duplicatePiece(eid: string) {
    const el = dataRef.current.els.find((q) => q.id === eid);
    if (!el) return;
    const z = pieceSize(el);
    const horizontal = (el.rot ?? 0) % 2 === 0;
    const copy: El = { ...el, id: newId("m"), x: round(el.x + (horizontal ? z.w : 0), 4), y: round(el.y + (horizontal ? 0 : z.h), 4) };
    commit({ ...dataRef.current, els: [...dataRef.current.els, copy] });
    setSel({ kind: "el", id: copy.id });
  }

  function updateEl(eid: string, patch: Partial<El>) {
    const d = dataRef.current;
    const cur = d.els.find((q) => q.id === eid);
    if (!cur) return;
    const changed = (Object.keys(patch) as (keyof El)[]).some((k) => JSON.stringify(patch[k] ?? null) !== JSON.stringify(cur[k] ?? null));
    if (!changed) return;
    commit({ ...d, els: d.els.map((q) => (q.id === eid ? { ...q, ...patch } : q)) });
  }
  function deleteEl(eid: string) {
    commit({ ...data, els: data.els.filter((q) => q.id !== eid) });
    setSel(null);
  }
  // apagar só o que está selecionado (divisão, porta, janela ou móvel); a variante fica; ↶ desfaz
  const selLabel = selRoom ? `«${selRoom.name}»` : selEl ? `«${selEl.label}»` : null;
  const canDeleteSel = !!selLabel && editable && !!scale;
  useEffect(() => {
    delRef.current = deleteSelected;
  });
  function deleteSelected() {
    if (!canDeleteSel) return;
    const name = selLabel;
    let extra = "";
    if (selRoom) {
      const n = deleteRoom(selRoom.id);
      if (n) extra = ` e ${n} ${n === 1 ? "móvel" : "móveis"} lá dentro`;
    } else if (selEl) deleteEl(selEl.id);
    setAviso(`Apagado: ${name}${extra}. Para voltar atrás, carrega em ↶.`);
  }

  /* ---------- Variantes ---------- */
  const cur = variants.find((v) => v.id === variantId);
  const isOrig = cur ? cur.is_original : true;
  const orig = variants.find((v) => v.is_original);
  const changes = useMemo(() => (!isOrig && orig ? compareRooms(orig.data.rooms, data.rooms) : null), [isOrig, orig, data.rooms]);
  const changedIds = useMemo(() => new Set((changes ?? []).filter((c) => c.changed).map((c) => c.id)), [changes]);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);

  function loadVariant(row: VariantRow) {
    past.current = [];
    future.current = [];
    setHist({ p: 0, f: 0 });
    dataRef.current = row.data;
    setDirty(false);
    setVariantId(row.id);
    setLocked(row.locked);
    setData(row.data);
    setSel(null);
    setJoinFrom(null);
    setSumSel([]);
    setRenaming(null);
    setConfirmDel(false);
    if (row.locked || (row.is_original === false && mode === "calibrar")) setMode("ver");
  }

  async function flush() {
    if (dirty && variantId) {
      await saveTrace(dataRef.current);
      setDirty(false);
    }
  }

  async function switchVariant(vid: string) {
    if (vid === variantId) return;
    try {
      await flush();
      const row = variants.find((v) => v.id === vid);
      if (!row) return;
      // usa os dados mais recentes desta variante (se for a atual, já foram gravados)
      loadVariant(row.id === variantId ? { ...row, data: dataRef.current } : row);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  function nextName(): string {
    const used = new Set(variants.map((v) => v.name));
    for (let i = 0; i < 26; i++) {
      const n = `Variante ${String.fromCharCode(65 + i)}`;
      if (!used.has(n)) return n;
    }
    return `Variante ${variants.length}`;
  }

  async function newVariant() {
    try {
      await flush();
      const sb = supabase();
      const o = variants.find((v) => v.is_original);
      if (!o) {
        setAviso("Primeiro desenha as divisões da planta original.");
        return;
      }
      // A original fica protegida quando passa a ter variantes.
      if (!o.locked) {
        const { error } = await sb.from("variants").update({ locked: true, is_original: true }).eq("id", o.id);
        if (error) throw error;
      }
      const base = isOrig ? (variantId === o.id ? dataRef.current : o.data) : dataRef.current;
      const name = nextName();
      const { data: row, error } = await sb
        .from("variants")
        .insert({ plan_id: planId, name, is_original: false, locked: false, data: base })
        .select("id,name,is_original,locked")
        .single();
      if (error) throw error;
      const newRow: VariantRow = { id: row.id, name: row.name, is_original: false, locked: false, data: base };
      setVariants((vs) => [...vs.map((v) => (v.id === o.id ? { ...v, locked: true, is_original: true, data: v.id === variantId ? dataRef.current : v.data } : v)), newRow]);
      loadVariant(newRow);
      setMode("divisoes");
      setAviso(`${name} criada a partir de ${isOrig ? "Original" : (cur?.name ?? "")}. A original não muda.`);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  async function renameVariant(vid: string, name: string) {
    const n = name.trim();
    setRenaming(null);
    if (!n) return;
    const { error } = await supabase().from("variants").update({ name: n }).eq("id", vid);
    if (error) return setErro(error.message);
    setVariants((vs) => vs.map((v) => (v.id === vid ? { ...v, name: n } : v)));
  }

  async function deleteVariant(vid: string) {
    setConfirmDel(false);
    const row = variants.find((v) => v.id === vid);
    if (!row || row.is_original) return;
    const { error } = await supabase().from("variants").delete().eq("id", vid);
    if (error) return setErro(error.message);
    const rest = variants.filter((v) => v.id !== vid);
    setVariants(rest);
    const o = rest.find((v) => v.is_original) ?? rest[0];
    if (o) loadVariant(o);
  }

  /* ---------- Fixar original ---------- */
  async function setLock(v: boolean) {
    try {
      if (!variantId) await saveTrace(data);
      const sb = supabase();
      const vid = variantId;
      if (!vid) {
        setAviso("Ainda a gravar. Tenta outra vez dentro de 1 segundo.");
        return;
      }
      const { error } = await sb
        .from("variants")
        .update({ locked: v, is_original: v ? true : undefined })
        .eq("id", vid);
      if (error) throw error;
      setLocked(v);
      setVariants((vs) => vs.map((q) => (q.id === vid ? { ...q, locked: v, is_original: v ? true : q.is_original } : q)));
      setMode("ver");
      setSel(null);
      setAviso(
        v
          ? "Original fixada. Usa «+ Nova variante» para testar alterações."
          : "Original desbloqueada. Atenção: as variantes comparam com ela.",
      );
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  /* ---------- Totais ---------- */
  const totals = useMemo(() => {
    const interior = rooms.filter((r) => r.type !== "ext");
    const calc = interior.reduce((s, r) => s + polygonArea(r.pts), 0);
    const ext = rooms.filter((r) => r.type === "ext").reduce((s, r) => s + polygonArea(r.pts), 0);
    const declared = interior.reduce((s, r) => s + (r.declared_area ?? 0), 0);
    return { calc, ext, declared };
  }, [rooms]);

  const low = plan?.image_w && plan.image_h ? isLowRes(plan.image_w, plan.image_h) : false;
  const k = view?.scale ?? 1; // para tamanhos constantes no ecrã
  const scaleTxt = scale
    ? Math.abs(scale.sx - scale.sy) / scale.sx < 0.005
      ? `${fmtNumber(scale.sx, 1)} px/m`
      : `X ${fmtNumber(scale.sx, 1)} · Y ${fmtNumber(scale.sy, 1)} px/m`
    : "sem escala";

  // versões (Original e variantes): ficam na barra de cima, à frente do caminho
  // versões (Original e variantes): controlo segmentado na barra de cima; ações da variante ao lado
  const versionsBar =
    variants.length > 0 || rooms.length > 0 ? (
      <>
        <div className="flex flex-none items-center gap-0.5 rounded-xl bg-[rgba(15,23,42,.06)] p-[3px]" role="tablist" aria-label="Versões">
          {variants.map((v) =>
            renaming === v.id ? (
              <input
                key={v.id}
                autoFocus
                defaultValue={v.name}
                className="field h-[34px] min-h-0 w-32 py-1 text-[14px]"
                onBlur={(e) => renameVariant(v.id, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  if (e.key === "Escape") setRenaming(null);
                }}
              />
            ) : (
              <button
                key={v.id}
                role="tab"
                aria-selected={v.id === variantId}
                onClick={() => switchVariant(v.id)}
                className={`flex h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[9px] px-3 text-[13px] font-semibold ${
                  v.id === variantId ? "bg-paper text-ink shadow-[0_1px_3px_rgba(15,23,42,.18)]" : "text-[#334155] dark:text-mut"
                }`}
              >
                {v.is_original && v.locked && <Icon name="lock" size={12} />}
                {v.is_original ? "Original" : v.name}
              </button>
            ),
          )}
          <button
            className="grid h-[34px] w-[34px] place-items-center rounded-[9px] text-blue disabled:opacity-40"
            onClick={newVariant}
            disabled={!scale || rooms.length === 0}
            aria-label="Nova variante"
            title="Nova variante"
          >
            <Icon name="plus" size={18} />
          </button>
        </div>
        {cur && !cur.is_original && renaming !== cur.id && (
          <div className="relative flex-none">
            <button
              className="btn btn-sm"
              aria-expanded={varMenu}
              aria-label={`Opções da ${cur.name}`}
              onClick={() => {
                setVarMenu((o) => !o);
                setConfirmDel(false);
              }}
            >
              ⋯
            </button>
            {varMenu && (
              <div className="glass absolute right-0 top-full z-40 mt-2 flex w-[230px] flex-col gap-1 rounded-2xl p-2">
                <button
                  className="rounded-xl px-3 py-2.5 text-left text-[14px] font-semibold hover:bg-[rgba(15,23,42,.06)]"
                  onClick={() => {
                    setVarMenu(false);
                    setRenaming(cur.id);
                  }}
                >
                  Mudar o nome da variante
                </button>
                {confirmDel ? (
                  <div className="rounded-xl bg-[rgba(179,38,30,.08)] p-2">
                    <p className="px-1 pb-2 text-[13px]">Apagar a «{cur.name}» inteira, com tudo o que tem?</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        className="btn btn-sm btn-danger"
                        onClick={() => {
                          setVarMenu(false);
                          deleteVariant(cur.id);
                        }}
                      >
                        Sim, apagar
                      </button>
                      <button className="btn btn-sm" onClick={() => setConfirmDel(false)}>
                        Não
                      </button>
                    </div>
                  </div>
                ) : (
                  <button className="rounded-xl px-3 py-2.5 text-left text-[14px] font-semibold text-neg hover:bg-[rgba(179,38,30,.08)]" onClick={() => setConfirmDel(true)}>
                    Apagar a variante inteira…
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </>
    ) : null;

  const saveTxt =
    saveStatus === "saving" || saveStatus === "pending" ? "a gravar…" : saveStatus === "error" ? "erro a gravar" : dirty ? "gravado" : "sem alterações";

  const TOOLS: [Mode, string, string][] = [
    ["ver", "Ver", "ver"],
    ["calibrar", "Escala", "escala"],
    ["divisoes", "Divisões", "divisoes"],
    ["elementos", "Portas", "portas"],
    ["moveis", "Móveis", "moveis"],
    ["obra", "Obra", "obra"],
  ];

  /* ---------- Render ---------- */
  return (
    <div className={`flex h-dvh flex-col ${max ? "" : "gap-3 p-3"}`}>
      {!max && (
        <header className="glass flex min-h-[60px] flex-none items-center gap-3 rounded-[20px] py-2 pl-2.5 pr-3">
          <BrandLink />
          <div className="flex min-w-0 flex-1 flex-col leading-tight">
            <Link href={project ? `/projetos/${project.id}` : "/"} className="truncate text-[15px] font-bold tracking-tight">
              {project?.name ?? "…"}
            </Link>
            <span className="truncate text-[12px] text-mut">
              {plan?.floor_name ?? "…"} · {scaleTxt} · {saveTxt}
            </span>
          </div>
          <div className="flex min-w-0 items-center gap-2 overflow-x-auto">{versionsBar}</div>
          {scale && rooms.length > 0 && (
            <div className="flex flex-none rounded-xl bg-[rgba(15,23,42,.06)] p-[3px]">
              <span className="grid h-[34px] w-12 place-items-center rounded-[9px] bg-ink text-[13px] font-bold text-paper">2D</span>
              <Link
                href={`/projetos/${id}/pisos/${planId}/3d${variantId ? `?v=${variantId}` : ""}`}
                className="grid h-[34px] w-12 place-items-center rounded-[9px] text-[13px] font-bold text-[#334155] dark:text-mut"
                onClick={async (e) => {
                  e.preventDefault();
                  try {
                    await flush();
                  } finally {
                    router.push(`/projetos/${id}/pisos/${planId}/3d${variantId ? `?v=${variantId}` : ""}`);
                  }
                }}
              >
                3D
              </Link>
            </div>
          )}
          {scale && rooms.length > 0 && (
            <Link
              className="btn btn-pri flex-none"
              href={`/projetos/${id}/pisos/${planId}/comparar`}
              onClick={async (e) => {
                e.preventDefault();
                try {
                  await flush();
                } finally {
                  router.push(`/projetos/${id}/pisos/${planId}/comparar`);
                }
              }}
            >
              <Icon name="compare" size={18} />
              Comparar
            </Link>
          )}
        </header>
      )}
      {low && !max && <p className="glass rounded-2xl bg-yel px-4 py-2 text-[13px]">Resolução baixa: as cotas podem não se ler bem.</p>}
      {erro && <p className="glass rounded-2xl px-4 py-2 text-neg">Erro: {erro}</p>}
      {aviso && (
        <p className="glass flex items-center gap-3 rounded-2xl px-4 py-2 text-[14px]">
          <span className="flex-1">{aviso}</span>
          <button className="btn btn-sm" onClick={() => setAviso(null)}>
            OK
          </button>
        </p>
      )}

      <div className={`flex min-h-0 flex-1 flex-col lg:flex-row ${max ? "" : "gap-3"}`}>
        {/* Ferramentas (escondidas em ecrã inteiro: fica a última escolhida) */}
        {!max && (
          <nav aria-label="Ferramentas" className="glass relative flex flex-none gap-1.5 overflow-x-auto rounded-[22px] p-2 lg:flex-col lg:overflow-visible" role="tablist">
            {TOOLS.filter(([m]) => !(m === "calibrar" && !isOrig)).map(([m, label, icon]) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                className="tool"
                disabled={(m !== "ver" && m !== "obra" && locked) || (m !== "ver" && m !== "calibrar" && !scale)}
                onClick={() => {
                  setMode(m);
                  setPending(null);
                  setJoinFrom(null);
                }}
              >
                <Icon name={icon} size={22} />
                {label}
              </button>
            ))}
            <span className="mx-1 w-px flex-none bg-[rgba(15,23,42,.1)] lg:mx-auto lg:my-1 lg:h-px lg:w-9" />
            <button className="tool" aria-expanded={layersOpen} aria-pressed={layersOpen} onClick={() => setLayersOpen((o) => !o)}>
              <Icon name="camadas" size={20} />
              Camadas
            </button>
            {layersOpen && (
              <div className="glass absolute left-2 top-full z-30 mt-2 w-[250px] rounded-2xl p-4 lg:left-full lg:top-auto lg:bottom-2 lg:ml-3 lg:mt-0">
                <label className="label" htmlFor="opac">
                  Planta original por baixo
                </label>
                <input id="opac" type="range" min={0} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full" />
                <label className="mt-3 flex min-h-[40px] items-center justify-between gap-2 text-[14px] font-semibold">
                  Materiais do chão
                  <input type="checkbox" checked={textures} onChange={(e) => setTextures(e.target.checked)} className="h-5 w-5" />
                </label>
              </div>
            )}
          </nav>
        )}

        {/* Planta */}
        <div
          ref={boxRef}
          className={`relative min-h-[45vh] flex-1 touch-none select-none overflow-hidden ${max ? "bg-[var(--canvas)]" : "canvas-card"}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          style={{ cursor: mode === "ver" ? "grab" : "crosshair" }}
        >
          {imgUrl && (
            <div
              className="absolute left-0 top-0"
              style={{
                width: imgW,
                height: imgH,
                transformOrigin: "0 0",
                transform: view ? `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})` : undefined,
                visibility: view ? "visible" : "hidden",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imgUrl}
                alt=""
                draggable={false}
                onLoad={() => setLoaded(true)}
                className="absolute inset-0 h-full w-full max-w-none bg-white"
                style={{ opacity: scale && rooms.length ? opacity : 1 }}
              />
              <svg className="absolute inset-0 overflow-visible" width={imgW} height={imgH} viewBox={`0 0 ${imgW} ${imgH}`}>
                {scale && <FloorDefs px={X(1)} py={Y(1)} />}
                {/* Paredes: contorno grosso por baixo das divisões; os intervalos entre elas ficam escuros, como paredes */}
                {scale && textures && (
                  <g fill="#2a313b" stroke="#2a313b" strokeWidth={X(0.22)} strokeLinejoin="miter">
                    {rooms.map((r) => (
                      <polygon key={r.id} points={r.pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")} />
                    ))}
                  </g>
                )}
                {/* Divisões */}
                {scale &&
                  rooms.map((r) => {
                    const pts = r.pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ");
                    const isSel = selRoom?.id === r.id;
                    const isJoin = joinFrom === r.id;
                    const area = polygonArea(r.pts);
                    const diff = r.declared_area ? areaDiff(area, r.declared_area) : 0;
                    const lp = labelPoint(r.pts);
                    const fs = 13 / k;
                    // Só mostra o texto se couber na divisão (no ecrã)
                    const rb = bbox(r.pts);
                    const wScr = X(rb.w) * k;
                    const hScr = Y(rb.h) * k;
                    const showName = wScr > r.name.length * 7.5 + 8 && hScr > 34;
                    const showArea = wScr > 62 && hScr > 18;
                    return (
                      <g key={r.id}>
                        <polygon
                          points={pts}
                          fill={textures ? `url(#mat-${materialOf(r.type)})` : changedIds.has(r.id) ? "#ffd84d" : roomFill(r.type)}
                          fillOpacity={textures ? 0.94 : changedIds.has(r.id) ? 0.6 : 0.45}
                          stroke="rgba(30,38,50,.55)"
                          strokeWidth={1.2}
                          vectorEffect="non-scaling-stroke"
                        />
                        {/* alterações em relação à Original: marcador amarelo por cima do material */}
                        {textures && changedIds.has(r.id) && <polygon points={pts} fill="#ffd84d" fillOpacity={0.38} />}
                        {(isSel || isJoin) && (
                          <polygon
                            points={pts}
                            fill="#0a66ff"
                            fillOpacity={0.1}
                            stroke="#0a66ff"
                            strokeWidth={3}
                            vectorEffect="non-scaling-stroke"
                            strokeDasharray={isJoin ? "6 4" : undefined}
                            filter="url(#sel-glow)"
                          />
                        )}
                        {(showName || showArea || isSel) && (
                          <text
                            x={X(lp[0])}
                            y={Y(lp[1])}
                            textAnchor="middle"
                            fontSize={fs}
                            fill="#17191c"
                            style={{ paintOrder: "stroke" }}
                            stroke="#fff"
                            strokeWidth={3 / k}
                          >
                            {(showName || isSel) && (
                              <tspan x={X(lp[0])} dy={showArea || isSel ? -fs * 0.2 : fs * 0.35} fontWeight={600}>
                                {r.name}
                              </tspan>
                            )}
                            {(showArea || isSel) && (
                              <tspan x={X(lp[0])} dy={showName || isSel ? fs * 1.2 : fs * 0.35}>
                                {fmtNumber(area, 2)} m²{Math.abs(diff) > AREA_TOLERANCE ? " ⚠" : ""}
                              </tspan>
                            )}
                          </text>
                        )}
                      </g>
                    );
                  })}

                {/* Pegas das paredes da divisão selecionada */}
                {scale &&
                  editable &&
                  selRoom &&
                  mode === "divisoes" &&
                  selRoom.pts.map((a, i) => {
                    const b = selRoom.pts[(i + 1) % selRoom.pts.length];
                    const h = edgeOrientation(selRoom.pts, i) === "h";
                    const cx = X((a[0] + b[0]) / 2);
                    const cy = Y((a[1] + b[1]) / 2);
                    const L = 30 / k;
                    const T = 12 / k;
                    return (
                      <rect
                        key={i}
                        x={cx - (h ? L : T) / 2}
                        y={cy - (h ? T : L) / 2}
                        width={h ? L : T}
                        height={h ? T : L}
                        rx={T / 2}
                        fill={h ? DIM_RED : DIM_GREEN}
                        stroke="#fff"
                        strokeWidth={2}
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })}

                {/* Retângulo a ser desenhado */}
                {draft && (
                  <polygon
                    points={draft.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")}
                    fill="var(--blue)"
                    fillOpacity={0.15}
                    stroke="var(--blue)"
                    strokeWidth={2}
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {draft && (
                  <text
                    x={X(bbox(draft).x0 + bbox(draft).w / 2)}
                    y={Y(bbox(draft).y0) - 6 / k}
                    textAnchor="middle"
                    fontSize={13 / k}
                    fill="var(--blue)"
                    stroke="#fff"
                    strokeWidth={3 / k}
                    style={{ paintOrder: "stroke" }}
                  >
                    {fmtNumber(bbox(draft).w, 2)} × {fmtNumber(bbox(draft).h, 2)} m
                  </text>
                )}

                {/* Elementos */}
                {scale &&
                  data.els
                    .filter((el) => el.type === "movel")
                    .map((el) => <PieceShape key={el.id} el={el} X={X} Y={Y} k={k} selected={selEl?.id === el.id} />)}
                {scale &&
                  data.els
                    .filter((el) => el.type !== "movel")
                    .map((el) => (
                      <ElShape key={el.id} el={el} X={X} Y={Y} k={k} selected={selEl?.id === el.id} swing={el.type === "porta" ? swingSide(el, data) : undefined} />
                    ))}

                {/* Calibração */}
                {mode === "calibrar" &&
                  measures.map((m, i) => (
                    <g key={i}>
                      <line
                        x1={m.a[0]}
                        y1={m.a[1]}
                        x2={m.b[0]}
                        y2={m.b[1]}
                        stroke="#d23"
                        strokeWidth={3}
                        vectorEffect="non-scaling-stroke"
                      />
                      {[m.a, m.b].map((p, j) => (
                        <circle
                          key={j}
                          cx={p[0]}
                          cy={p[1]}
                          r={6 / k}
                          fill="#d23"
                          stroke="#fff"
                          strokeWidth={2}
                          vectorEffect="non-scaling-stroke"
                        />
                      ))}
                      <text
                        x={(m.a[0] + m.b[0]) / 2}
                        y={(m.a[1] + m.b[1]) / 2 - 8 / k}
                        textAnchor="middle"
                        fontSize={14 / k}
                        fill="#d23"
                        stroke="#fff"
                        strokeWidth={3 / k}
                        style={{ paintOrder: "stroke" }}
                      >
                        Medida {i + 1}
                        {m.input ? ` · ${m.input} m` : ""}
                      </text>
                    </g>
                  ))}
                {mode === "calibrar" && pending && (
                  <circle
                    cx={pending[0]}
                    cy={pending[1]}
                    r={7 / k}
                    fill="#d23"
                    stroke="#fff"
                    strokeWidth={2}
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>
            </div>
          )}
          {/* Medidas em tempo real da divisão escolhida (ou a desenhar): mudam enquanto se arrastam as paredes */}
          {liveBox && (
            <div className="glass pointer-events-none absolute left-3 top-3 z-10 min-w-[250px] rounded-[20px] px-5 py-4 text-ink">
              <p className="text-[15px] font-bold leading-tight text-[#334155] dark:text-mut">{liveBox.name}</p>
              <p className="mt-1.5 text-[46px] font-extrabold leading-none tracking-tight tabular-nums">
                {fmtNumber(liveBox.area, 2)}
                <span className="ml-1 text-[24px] font-bold text-mut">m²</span>
              </p>
              {/* largura (paredes da esquerda/direita, pegas verdes) × comprimento (paredes de cima/baixo, pegas vermelhas) */}
              <div className="mt-3 flex gap-5">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-mut">Largura</p>
                  <p className="text-[28px] font-extrabold leading-none tracking-tight tabular-nums" style={{ color: DIM_GREEN }}>
                    {fmtNumber(liveBox.w, 2)} m
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-mut">Comprimento</p>
                  <p className="text-[28px] font-extrabold leading-none tracking-tight tabular-nums" style={{ color: DIM_RED }}>
                    {fmtNumber(liveBox.h, 2)} m
                  </p>
                </div>
              </div>
              {!liveBox.rect && <p className="mt-1 text-[13px] text-mut">medidas máximas (divisão em L)</p>}
            </div>
          )}
          {!loaded && !erro && <p className="absolute inset-0 grid place-items-center text-mut">A carregar a planta…</p>}
          <div data-ui className="glass absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-[18px] px-1.5 py-1.5">
            <button className="pill-btn" onClick={undo} disabled={!hist.p || locked} aria-label="Anular" title="Anular">
              <Icon name="undo" size={20} />
            </button>
            <button className="pill-btn" onClick={redo} disabled={!hist.f || locked} aria-label="Refazer" title="Refazer">
              <Icon name="redo" size={20} />
            </button>
            <button
              className="pill-btn text-neg"
              onClick={deleteSelected}
              disabled={!canDeleteSel}
              aria-label={selLabel ? `Apagar ${selLabel}` : "Apagar o que está selecionado"}
              title={selLabel ? `Apagar ${selLabel}` : "Seleciona uma divisão, porta ou móvel para apagar"}
            >
              <Icon name="trash" size={20} />
            </button>
            <span className="mx-1 h-6 w-px bg-[rgba(15,23,42,.12)]" />
            <button
              className="pill-btn"
              aria-label="Afastar"
              onClick={() =>
                boxRef.current &&
                setView((v) => (v ? zoomAt(v, 1 / 1.4, boxRef.current!.clientWidth / 2, boxRef.current!.clientHeight / 2, minScale()) : v))
              }
            >
              <Icon name="minus" size={20} />
            </button>
            <button className="pill-btn" onClick={fit} aria-label="Ajustar ao ecrã" title="Ajustar ao ecrã">
              <Icon name="fit" size={20} />
            </button>
            <button
              className="pill-btn"
              aria-label="Aproximar"
              onClick={() =>
                boxRef.current &&
                setView((v) => (v ? zoomAt(v, 1.4, boxRef.current!.clientWidth / 2, boxRef.current!.clientHeight / 2, minScale()) : v))
              }
            >
              <Icon name="plus" size={20} />
            </button>
            <span className="mx-1 h-6 w-px bg-[rgba(15,23,42,.12)]" />
            <button
              className="pill-btn"
              aria-label={max ? "Sair do ecrã inteiro" : "Planta em ecrã inteiro"}
              title={max ? "Sair do ecrã inteiro" : "Planta em ecrã inteiro"}
              onClick={() => setMax((m) => !m)}
            >
              <Icon name={max ? "close" : "expand"} size={20} />
            </button>
          </div>
          <p
            className={`${max ? "hidden" : "hidden xl:block"} glass pointer-events-none absolute bottom-[76px] left-1/2 max-w-[70%] -translate-x-1/2 rounded-full px-3 py-1 text-center text-[12px] text-ink`}
          >
            {hint(mode, !!scale, locked, !!pending, !!joinFrom)}
          </p>
        </div>

        {/* Painel */}
        <aside className={`${max ? "hidden" : "flex"} glass max-h-[45vh] flex-none flex-col overflow-hidden rounded-[24px] lg:max-h-none lg:w-[320px]`}>
          <button
            className="flex items-center justify-between px-4 py-2 text-[13px] font-semibold text-mut lg:hidden"
            onClick={() => setPanelOpen((o) => !o)}
          >
            {panelOpen ? "Esconder painel ▾" : "Mostrar painel ▴"}
          </button>
          <div className={`${panelOpen ? "block" : "hidden"} overflow-auto px-4 pb-6 pt-2 lg:block lg:pt-4`}>
            {mode === "calibrar" && (
              <CalibPanel
                measures={measures}
                pending={!!pending}
                onInput={(i, v) => setMeasures((ms) => ms.map((m, j) => (j === i ? { ...m, input: v } : m)))}
                onDelete={(i) => setMeasures((ms) => ms.filter((_, j) => j !== i))}
                onSave={saveScale}
                scaleTxt={scaleTxt}
              />
            )}

            {mode === "elementos" && (
              <div className="grid gap-3">
                <p className="label">Tipo a colocar</p>
                <div className="flex flex-wrap gap-2">
                  {EL_TYPES.map((t) => (
                    <button key={t.id} className={`btn ${elType === t.id ? "btn-pri" : ""}`} onClick={() => setElType(t.id)}>
                      {t.label}
                    </button>
                  ))}
                </div>
                {selEl && (
                  <ElPanel
                    key={selEl.id + JSON.stringify(selEl)}
                    el={selEl}
                    swing={selEl.swing ?? swingSide(selEl, data)}
                    onChange={(p) => updateEl(selEl.id, p)}
                    onRotate={() => rotateEl(selEl.id)}
                    onDelete={() => deleteEl(selEl.id)}
                  />
                )}
              </div>
            )}

            {mode === "moveis" && (
              <div className="grid gap-3">
                {selEl?.type === "movel" && (
                  <div className="grid gap-2 rounded-lg border border-rule bg-paper p-3">
                    <p className="font-semibold">{selEl.label}</p>
                    <p className="text-[14px] tabular-nums text-mut">
                      {fmtNumber(pieceSize(selEl).w, 2)} × {fmtNumber(pieceSize(selEl).h, 2)} m
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button className="btn" onClick={() => rotatePiece(selEl.id)}>
                        ⟳ Rodar 90°
                      </button>
                      <button className="btn" onClick={() => duplicatePiece(selEl.id)}>
                        + Mais um ao lado
                      </button>
                      <button className="btn btn-danger" onClick={() => deleteEl(selEl.id)}>
                        Apagar
                      </button>
                    </div>
                  </div>
                )}
                <p className="label">Móvel a colocar</p>
                <div className="flex flex-wrap gap-1" role="tablist" aria-label="Grupo de móveis">
                  {["Todos", ...Array.from(new Set(FURNITURE.map((f) => f.group)))].map((g) => (
                    <button
                      key={g}
                      role="tab"
                      aria-selected={furnGroup === g}
                      onClick={() => setFurnGroup(g)}
                      className={`rounded-full border px-2.5 py-1 text-[13px] ${furnGroup === g ? "border-ink bg-ink text-paper" : "border-rule bg-paper"}`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
                {Array.from(new Set(FURNITURE.map((f) => f.group)))
                  .filter((g) => furnGroup === "Todos" || g === furnGroup)
                  .map((g) => (
                  <div key={g}>
                    <p className="mb-1 text-[12px] font-semibold text-mut">{g}</p>
                    <div className="flex flex-wrap gap-2">
                      {FURNITURE.filter((f) => f.group === g).map((f) => (
                        <button
                          key={f.id}
                          className={`btn ${piece === f.id ? "btn-pri" : ""}`}
                          onClick={() => {
                            setPiece(f.id);
                            setSel(null);
                          }}
                        >
                          {f.label}
                          <span className="ml-1 text-[12px] opacity-70">
                            {fmtNumber(f.w, 2)}×{fmtNumber(f.d, 2)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {mode === "divisoes" && editable && (
              <label className="mb-3 flex min-h-[40px] items-center gap-2 text-[14px]">
                <input type="checkbox" checked={linked} onChange={(e) => setLinked(e.target.checked)} className="h-5 w-5" />
                Paredes ligadas (a divisão do lado acompanha)
              </label>
            )}

            {mode === "obra" && (
              <ObraPanel
                data={data}
                floorH={floorH}
                works={works}
                editable={editable}
                onFloorH={saveFloorH}
                onRoom={updateRoom}
                onWorks={saveWorks}
              />
            )}

            {(mode === "divisoes" || mode === "ver") && selRoom && (
              <RoomPanel
                key={selRoom.id + JSON.stringify(selRoom)}
                room={selRoom}
                editable={editable && mode === "divisoes"}
                neighbors={rooms.filter((r) => r.id !== selRoom.id && wallBetween(selRoom.pts, r.pts)).map((r) => ({ id: r.id, name: r.name }))}
                onChange={(p) => updateRoom(selRoom.id, p)}
                onDelete={() => deleteRoom(selRoom.id)}
                onJoinWith={(rid) => joinRooms(selRoom.id, rid)}
                onSplit={(axis) => splitRoom(selRoom, axis)}
                onCopy={() => copyRoom(selRoom)}
              />
            )}
            {mode === "ver" && selEl && (
              <div className="grid gap-2">
                {locked && (
                  <p className="rounded-lg bg-yel px-3 py-2 text-[14px]">
                    A Original está fixada 🔒. Para mudar esta porta, abre uma variante ou carrega em «Desbloquear para corrigir» (em baixo).
                  </p>
                )}
                <ElPanel
                  key={selEl.id + JSON.stringify(selEl)}
                  el={selEl}
                  swing={selEl.swing ?? swingSide(selEl, data)}
                  readOnly={!editable}
                  onChange={(p) => updateEl(selEl.id, p)}
                  onRotate={() => rotateEl(selEl.id)}
                  onDelete={() => deleteEl(selEl.id)}
                />
              </div>
            )}

            {(mode === "divisoes" || mode === "ver") && (
              <AreasTable
                rooms={rooms}
                totals={totals}
                selected={selRoom?.id}
                onSelect={(rid) => setSel({ kind: "room", id: rid })}
                changes={changes}
                origTotal={orig ? orig.data.rooms.filter((r) => r.type !== "ext").reduce((t, r) => t + polygonArea(r.pts), 0) : null}
                sumSel={sumSel}
                onToggleSum={(rid) => setSumSel((ss) => (ss.includes(rid) ? ss.filter((q) => q !== rid) : [...ss, rid]))}
              />
            )}

            {mode !== "calibrar" && data.els.some((e) => e.confirm) && (
              <div className="mt-4">
                <p className="label">A confirmar na visita</p>
                <ul className="list-disc pl-5 text-[14px]">
                  {data.els
                    .filter((e) => e.confirm)
                    .map((e) => (
                      <li key={e.id}>{e.label}</li>
                    ))}
                </ul>
              </div>
            )}

            <div className={`mt-5 border-t border-rule pt-4 ${isOrig ? "" : "hidden"}`}>
              {locked ? (
                <div className="grid gap-2">
                  <p className="text-[14px]">
                    <b>Original fixada.</b> Está protegida contra alterações.
                  </p>
                  <button className="btn w-fit" onClick={() => setLock(false)}>
                    Desbloquear para corrigir
                  </button>
                </div>
              ) : (
                <button className="btn btn-pri w-full" disabled={!scale || rooms.length === 0} onClick={() => setLock(true)}>
                  Fixar como original
                </button>
              )}
            </div>

            {plan && !plan.image_path && (
              <p className="mt-4">
                Este piso não tem imagem.{" "}
                <Link className="underline" href={`/projetos/${id}`}>
                  Voltar
                </Link>
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function hint(mode: Mode, hasScale: boolean, locked: boolean, pending: boolean, joining: boolean): string {
  if (mode === "obra") return "Escreve o pé direito e os preços por m². As contas fazem-se sozinhas.";
  if (locked) return "Original fixada. Dois dedos para mover e aproximar.";
  if (mode === "calibrar")
    return pending ? "Toca no outro extremo da medida." : "Toca nos 2 extremos de uma medida que conheças (ex.: largura da sala).";
  if (!hasScale) return "Começa por calibrar a escala.";
  if (mode === "divisoes")
    return joining
      ? "Toca na divisão a juntar."
      : "Arrasta para desenhar uma divisão. Toca para selecionar. Arrasta as pegas verdes e vermelhas para ajustar paredes; segura o dedo dentro da divisão e arrasta para a mover inteira.";
  if (mode === "elementos") return "Toca numa parede para pôr uma porta ou janela. Arrasta para mover.";
  if (mode === "moveis") return "Escolhe o móvel e toca na planta. Arrasta para mover: encosta sozinho às paredes.";
  return "Arrasta para mover a planta. Dois dedos para aproximar. Toca numa divisão para ver as medidas.";
}

/* ---------- Painéis ---------- */

function CalibPanel({
  measures,
  pending,
  onInput,
  onDelete,
  onSave,
  scaleTxt,
}: {
  measures: (Measure & { input: string })[];
  pending: boolean;
  onInput: (i: number, v: string) => void;
  onDelete: (i: number) => void;
  onSave: () => void;
  scaleTxt: string;
}) {
  return (
    <div className="grid gap-3">
      <h2 className="font-semibold">Escala</h2>
      <ol className="list-decimal pl-5 text-[14px] text-mut">
        <li>Aproxima a planta numa medida que conheças, por exemplo «8.62m» da sala.</li>
        <li>Toca num extremo e depois no outro.</li>
        <li>Escreve a medida real em metros e toca em «Guardar escala».</li>
      </ol>
      <p className="text-[13px] text-mut">Opcional: uma 2.ª medida na outra direção, se a planta estiver deformada.</p>
      {measures.length === 0 && !pending && <p className="rounded-md border border-rule px-3 py-2 text-[14px]">Ainda sem medidas.</p>}
      {measures.map((m, i) => {
        const ax = measureAxis(m);
        return (
          <div key={i} className="flex items-end gap-2">
            <div className="flex-1">
              <label className="label" htmlFor={`m${i}`}>
                Medida {i + 1} ({ax === "x" ? "horizontal" : ax === "y" ? "vertical" : "inclinada"})
              </label>
              <div className="flex items-center gap-2">
                <input
                  id={`m${i}`}
                  className="field text-right"
                  inputMode="decimal"
                  placeholder="4,96"
                  value={m.input}
                  onChange={(e) => onInput(i, e.target.value)}
                />
                <span>m</span>
              </div>
            </div>
            <button className="btn btn-danger" onClick={() => onDelete(i)}>
              Apagar
            </button>
          </div>
        );
      })}
      <button className="btn btn-pri" onClick={onSave} disabled={measures.length === 0}>
        Guardar escala
      </button>
      <p className="text-[13px] text-mut">Escala atual: {scaleTxt}</p>
    </div>
  );
}

function RoomPanel({
  room,
  editable,
  neighbors,
  onChange,
  onDelete,
  onJoinWith,
  onSplit,
  onCopy,
}: {
  room: Room;
  editable: boolean;
  neighbors: { id: string; name: string }[];
  onChange: (p: Partial<Room>) => void;
  onDelete: () => void;
  onJoinWith: (rid: string) => void;
  onSplit: (axis: "x" | "y") => void;
  onCopy: () => void;
}) {
  const area = polygonArea(room.pts);
  const b = bbox(room.pts);
  const [declared, setDeclared] = useState(room.declared_area != null ? fmtNumber(room.declared_area, 2) : "");
  const [name, setName] = useState(room.name);
  const diff = room.declared_area ? areaDiff(area, room.declared_area) : 0;
  return (
    <div className="mb-4 grid gap-3 rounded-lg border border-rule bg-paper p-3" key={room.id}>
      <div className="grid grid-cols-[1.4fr_1fr] gap-2">
        <input
          aria-label="Nome"
          className="field"
          value={name}
          disabled={!editable}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name !== room.name && onChange({ name: name.trim() })}
        />
        <select
          aria-label="Tipo"
          className="field"
          value={room.type}
          disabled={!editable}
          onChange={(e) => onChange({ type: e.target.value as RoomType })}
        >
          {ROOM_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <p className="text-[13px] text-mut">Área calculada</p>
        <p className="text-[44px] font-bold leading-[1.1] tabular-nums">{fmtNumber(area, 2)} m²</p>
        <p className="mt-1 text-[28px] font-semibold leading-tight tabular-nums">
          <span style={{ color: DIM_GREEN }}>{fmtNumber(b.w, 2)}</span> × <span style={{ color: DIM_RED }}>{fmtNumber(b.h, 2)}</span> m
          {room.pts.length > 4 ? (
            <span className="ml-2 align-middle text-[14px] font-normal text-mut">(forma em L: medidas exteriores)</span>
          ) : null}
        </p>
      </div>
      <div className="flex items-center gap-2 border-t border-rule pt-3">
        <label className="text-[14px] text-mut" htmlFor="rdecl">
          Declarada
        </label>
        <input
          id="rdecl"
          className="field w-28 text-right"
          inputMode="decimal"
          value={declared}
          disabled={!editable}
          placeholder="—"
          onChange={(e) => setDeclared(e.target.value)}
          onBlur={() => onChange({ declared_area: parsePtNumber(declared) })}
        />
        <span className="text-[14px] text-mut">m²</span>
        {room.declared_area ? (
          <span
            className={`ml-auto rounded-md px-2.5 py-1 text-[15px] font-semibold tabular-nums ${Math.abs(diff) > AREA_TOLERANCE ? "bg-yel" : "border border-rule"}`}
            title={Math.abs(diff) > AREA_TOLERANCE ? "Acima de 3 %: confere o desenho" : "Dentro de 3 %"}
          >
            {diff > 0 ? "+" : ""}
            {fmtNumber(diff * 100, 1)} %
          </span>
        ) : null}
      </div>
      {editable && (
        <div className="grid gap-3 border-t border-rule pt-3">
          <div className="grid gap-1.5">
            <p className="text-[13px] font-semibold text-mut">Acrescentar parede (divide ao meio)</p>
            <div className="grid grid-cols-2 gap-2">
              <button className="btn w-full" onClick={() => onSplit("x")}>
                <span aria-hidden className="text-[18px] leading-none">┃</span> Vertical
              </button>
              <button className="btn w-full" onClick={() => onSplit("y")}>
                <span aria-hidden className="text-[18px] leading-none">━</span> Horizontal
              </button>
            </div>
          </div>
          <div className="grid gap-1.5">
            <p className="text-[13px] font-semibold text-mut">Tirar parede e juntar com</p>
            {neighbors.length ? (
              <div className="grid grid-cols-2 gap-2">
                {neighbors.map((n) => (
                  <button key={n.id} className="btn w-full truncate" onClick={() => onJoinWith(n.id)} title={`Juntar com ${n.name}`}>
                    <span className="truncate">{n.name}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[13px] text-mut">Não há divisões encostadas a esta.</p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn w-full" onClick={onCopy}>
              ⧉ Copiar
            </button>
            <button className="btn btn-danger w-full" onClick={onDelete}>
              Apagar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Material do chão por tipo de divisão (só visual). */
function materialOf(t: RoomType): "wood" | "tile" | "stone" | "deck" {
  if (t === "wc" || t === "cozinha") return "tile";
  if (t === "arrumos") return "stone";
  if (t === "ext") return "deck";
  return "wood";
}

/**
 * Texturas do chão desenhadas em vetor, à escala real (px e py = píxeis por metro):
 * soalho de 15 cm em réguas desencontradas, mosaico 30 × 30, pedra 60 × 60 e deck exterior.
 */
function FloorDefs({ px, py }: { px: number; py: number }) {
  const W = 1.2 * px; // comprimento de uma régua
  const H = 0.15 * py; // largura de uma régua
  const tones = ["#E4C9A0", "#DDBF93", "#E9D1AB", "#E0C499"];
  const T = 0.3 * px;
  const Ty = 0.3 * py;
  const S = 0.6 * px;
  const Sy = 0.6 * py;
  const D = 0.14 * py;
  const line = Math.max(0.6, px / 120);
  return (
    <defs>
      <pattern id="mat-wood" patternUnits="userSpaceOnUse" width={W * 2} height={H * 4}>
        {tones.map((c, i) => (
          <rect key={i} y={i * H} width={W * 2} height={H} fill={c} />
        ))}
        <path
          d={[0, 1, 2, 3]
            .map((i) => {
              const off = [0.25, 0.75, 0.5, 0.05][i] * W;
              return `M0 ${(i + 1) * H}H${W * 2}M${off} ${i * H}v${H}M${off + W} ${i * H}v${H}`;
            })
            .join("")}
          stroke="#C4A274"
          strokeWidth={line}
          opacity={0.75}
        />
        <path
          d={`M${W * 0.1} ${H * 0.5}q${W * 0.3} ${-H * 0.15} ${W * 0.7} 0M${W * 1.2} ${H * 1.4}q${W * 0.3} ${H * 0.12} ${W * 0.6} 0M${W * 0.4} ${H * 2.6}q${W * 0.4} ${-H * 0.1} ${W * 0.8} 0M${W * 1.1} ${H * 3.5}q${W * 0.25} ${H * 0.15} ${W * 0.7} 0`}
          stroke="#CDAE84"
          strokeWidth={line * 0.8}
          fill="none"
          opacity={0.6}
        />
      </pattern>
      <pattern id="mat-tile" patternUnits="userSpaceOnUse" width={T} height={Ty}>
        <rect width={T} height={Ty} fill="#F4F6F7" />
        <rect x={line} y={line} width={T - 2 * line} height={Ty - 2 * line} rx={line} fill="#E6EBEE" />
        <rect x={line} y={line} width={T - 2 * line} height={(Ty - 2 * line) * 0.45} rx={line} fill="#EDF1F3" />
      </pattern>
      <pattern id="mat-stone" patternUnits="userSpaceOnUse" width={S} height={Sy}>
        <rect width={S} height={Sy} fill="#DDD6CA" />
        <rect x={line} y={line} width={S - 2 * line} height={Sy - 2 * line} fill="#EAE5DD" />
        <path d={`M${S * 0.1} ${Sy * 0.35}c${S * 0.2} ${-Sy * 0.1} ${S * 0.5} ${Sy * 0.12} ${S * 0.8} ${-Sy * 0.03}`} stroke="#D8D0C3" strokeWidth={line} fill="none" />
      </pattern>
      <pattern id="mat-deck" patternUnits="userSpaceOnUse" width={W} height={D * 2}>
        <rect width={W} height={D} fill="#B9A58C" />
        <rect y={D} width={W} height={D} fill="#B09A7F" />
        <path d={`M0 ${D}H${W}M0 ${D * 2}H${W}`} stroke="#8E7A62" strokeWidth={line} />
      </pattern>
      <filter id="sel-glow" x="-5%" y="-5%" width="110%" height="110%">
        <feDropShadow dx="0" dy="0" stdDeviation={Math.max(2, px / 20)} floodColor="#0a66ff" floodOpacity="0.55" />
      </filter>
    </defs>
  );
}

/** Portas, janelas e vãos ficam numa parede; pilares, courettes e móveis não. */
function isOpening(el: El): boolean {
  return el.type !== "movel" && el.type !== "pilar" && el.type !== "courette";
}

function ElPanel({
  el,
  swing = 1,
  readOnly,
  onChange,
  onRotate,
  onDelete,
}: {
  el: El;
  swing?: 1 | -1;
  readOnly?: boolean;
  onChange: (p: Partial<El>) => void;
  onRotate: () => void;
  onDelete: () => void;
}) {
  const [label, setLabel] = useState(el.label);
  const [w, setW] = useState(fmtNumber(el.w, 2));
  return (
    <div className="grid gap-3 rounded-lg border border-rule bg-paper p-3" key={el.id}>
      <p className="font-semibold">{elLabel(el.type)}</p>
      <div>
        <label className="label" htmlFor="elabel">
          Nome
        </label>
        <input
          id="elabel"
          className="field"
          value={label}
          disabled={readOnly}
          onChange={(e) => setLabel(e.target.value)}
          onBlur={() => onChange({ label })}
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor="ew">
            Largura (m)
          </label>
          <input
            id="ew"
            className="field text-right"
            inputMode="decimal"
            value={w}
            disabled={readOnly}
            onChange={(e) => setW(e.target.value)}
            onBlur={() => {
              const v = parsePtNumber(w);
              if (v && v > 0) onChange(el.d != null ? { w: v, d: el.type === "pilar" || el.type === "courette" ? v : el.d } : { w: v });
            }}
          />
        </div>
        <div>
          <span className="label">{el.ori === "h" ? "Agora: horizontal ↔" : "Agora: vertical ↕"}</span>
          <button className="btn w-full" disabled={readOnly} onClick={onRotate}>
            ⟳ Rodar 90°
          </button>
        </div>
      </div>
      {el.type === "porta" && (
        <div className="grid gap-2">
          <span className="label">Abertura da porta</span>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn" disabled={readOnly} onClick={() => onChange({ swing: swing === 1 ? -1 : 1 })}>
              {el.ori === "h" ? "⇅ Abrir para o outro lado" : "⇄ Abrir para o outro lado"}
            </button>
            <button
              className="btn"
              disabled={readOnly || el.leaves === 2}
              onClick={() => onChange({ hinge: (el.hinge ?? "start") === "start" ? "end" : "start", swing })}
            >
              Trocar dobradiça
            </button>
          </div>
          <label className="flex min-h-[40px] items-center gap-2 text-[14px]">
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={el.leaves === 2}
              disabled={readOnly}
              onChange={(e) => onChange({ leaves: e.target.checked ? 2 : 1, swing })}
            />
            Porta dupla (duas folhas)
          </label>
        </div>
      )}
      <label className="flex min-h-[40px] items-center gap-2 text-[14px]">
        <input
          type="checkbox"
          checked={!!el.confirm}
          disabled={readOnly}
          onChange={(e) => onChange({ confirm: e.target.checked })}
          className="h-5 w-5"
        />
        A confirmar na visita
      </label>
      {!readOnly && (
        <button className="btn btn-danger w-fit" onClick={onDelete}>
          Apagar
        </button>
      )}
    </div>
  );
}

function AreasTable({
  rooms,
  totals,
  selected,
  onSelect,
  changes,
  origTotal,
  sumSel,
  onToggleSum,
}: {
  rooms: Room[];
  totals: { calc: number; ext: number; declared: number };
  selected?: string;
  onSelect: (id: string) => void;
  changes: RoomChange[] | null;
  origTotal: number | null;
  sumSel: string[];
  onToggleSum: (id: string) => void;
}) {
  if (!rooms.length && !changes?.length)
    return <p className="text-[14px] text-mut">Ainda sem divisões. Em «Divisões», arrasta sobre a planta para desenhar a primeira.</p>;
  const sum = rooms.filter((r) => sumSel.includes(r.id)).reduce((t, r) => t + polygonArea(r.pts), 0);
  const signed = (v: number) => (Math.abs(v) < 0.005 ? "0" : `${v > 0 ? "+" : "−"}${fmtNumber(Math.abs(v), 2)}`);
  // diferença a verde quando aumenta, a vermelho quando diminui
  const signCls = (v: number) => (Math.abs(v) < 0.005 ? "" : v > 0 ? "font-semibold text-pos" : "font-semibold text-neg");
  const removed = (changes ?? []).filter((c) => c.now == null);
  return (
    <div>
      <p className="label">{changes ? "Áreas: antes e agora (m²)" : "Áreas (faces interiores, sem paredes)"}</p>
      <table className="w-full border-collapse text-[14px] tabular-nums">
        <thead>
          <tr className="text-left text-[12px] text-mut">
            <th className="w-7 py-1" title="Somar">Σ</th>
            <th className="py-1 font-semibold">Divisão</th>
            {changes ? (
              <>
                <th className="py-1 text-right font-semibold">Antes</th>
                <th className="py-1 text-right font-semibold">Agora</th>
                <th className="py-1 text-right font-semibold">Dif.</th>
              </>
            ) : (
              <>
                <th className="py-1 text-right font-semibold">Calc.</th>
                <th className="py-1 text-right font-semibold">Decl.</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rooms.map((r) => {
            const a = polygonArea(r.pts);
            const ch = changes?.find((c) => c.id === r.id);
            const off = !changes && r.declared_area ? Math.abs(areaDiff(a, r.declared_area)) > AREA_TOLERANCE : false;
            const hi = ch ? ch.changed : off;
            return (
              <tr
                key={r.id}
                onClick={() => onSelect(r.id)}
                className={`cursor-pointer border-t border-rule ${hi ? "bg-yel" : ""} ${selected === r.id ? "font-semibold" : ""}`}
              >
                <td className="py-1.5" onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    aria-label={`Somar ${r.name}`}
                    className="h-5 w-5"
                    checked={sumSel.includes(r.id)}
                    onChange={() => onToggleSum(r.id)}
                  />
                </td>
                <td className="py-1.5">
                  <span className="mr-2 inline-block h-3 w-3 rounded-sm align-[-1px]" style={{ background: roomFill(r.type) }} />
                  {r.name}
                  {ch && ch.before == null ? <span className="ml-1 text-[12px]">(nova)</span> : null}
                </td>
                {changes ? (
                  <>
                    <td className="py-1.5 text-right">{ch?.before != null ? fmtNumber(ch.before, 2) : "—"}</td>
                    <td className="py-1.5 text-right">{fmtNumber(a, 2)}</td>
                    <td className={`py-1.5 text-right ${ch?.before != null ? signCls(a - ch.before) : "font-semibold text-pos"}`}>{ch?.before != null ? signed(a - ch.before) : "nova"}</td>
                  </>
                ) : (
                  <>
                    <td className="py-1.5 text-right">{fmtNumber(a, 2)}</td>
                    <td className="py-1.5 text-right">{r.declared_area ? fmtNumber(r.declared_area, 2) : "—"}</td>
                  </>
                )}
              </tr>
            );
          })}
          {removed.map((c) => (
            <tr key={c.id} className="border-t border-rule bg-yel text-mut">
              <td />
              <td className="py-1.5 line-through">{c.name}</td>
              <td className="py-1.5 text-right">{fmtNumber(c.before ?? 0, 2)}</td>
              <td className="py-1.5 text-right">—</td>
              <td className="py-1.5 text-right font-semibold text-neg">removida</td>
            </tr>
          ))}
          <tr className="border-t-2 border-ink font-bold">
            <td />
            <td className="py-1.5">Total útil</td>
            {changes ? (
              <>
                <td className="py-1.5 text-right">{origTotal != null ? fmtNumber(origTotal, 2) : "—"}</td>
                <td className="py-1.5 text-right">{fmtNumber(totals.calc, 2)}</td>
                <td className={`py-1.5 text-right ${origTotal != null ? signCls(totals.calc - origTotal) : ""}`}>{origTotal != null ? signed(totals.calc - origTotal) : ""}</td>
              </>
            ) : (
              <>
                <td className="py-1.5 text-right">{fmtNumber(totals.calc, 2)}</td>
                <td className="py-1.5 text-right">{totals.declared ? fmtNumber(totals.declared, 2) : "—"}</td>
              </>
            )}
          </tr>
          {totals.ext > 0 && (
            <tr className="text-mut">
              <td />
              <td className="py-1">Exterior (varandas)</td>
              <td className="py-1 text-right">{changes ? "" : fmtNumber(totals.ext, 2)}</td>
              <td className="py-1 text-right">{changes ? fmtNumber(totals.ext, 2) : ""}</td>
              {changes && <td />}
            </tr>
          )}
        </tbody>
      </table>
      {sumSel.length > 0 && (
        <div className="mt-3 flex items-center justify-between rounded-lg border-2 border-ink bg-paper px-3 py-2">
          <span className="text-[14px]">
            Soma de {sumSel.filter((id) => rooms.some((r) => r.id === id)).length} divisões
          </span>
          <span className="text-[24px] font-bold tabular-nums">{fmtNumber(sum, 2)} m²</span>
        </div>
      )}
    </div>
  );
}

/* ---------- Móveis ---------- */

function PieceShape({ el, X, Y, k, selected }: { el: El; X: (m: number) => number; Y: (m: number) => number; k: number; selected: boolean }) {
  const z = pieceSize(el);
  const w = X(z.w);
  const h = Y(z.h);
  const x = X(el.x) - w / 2;
  const y = Y(el.y) - h / 2;
  const stroke = selected ? "var(--blue)" : "#4b4f56";
  const common = { vectorEffect: "non-scaling-stroke" as const };
  const fs = Math.min(12 / k, Math.min(w, h) * 0.28);
  const sym = drawSym(el.sym);
  // detalhe simples por tipo (no referencial da peça, rodado)
  const rot = (el.rot ?? 0) % 4;
  const detail: React.ReactNode[] = [];
  const line = (x1: number, y1: number, x2: number, y2: number, key: string) => (
    <line key={key} x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth={1} {...common} />
  );
  // "cabeceira"/costas no lado de cima quando rot=0, a rodar no sentido horário
  const side = (t: number) => {
    // devolve linha paralela ao lado "de trás" a uma fração t da profundidade
    if (rot === 0) return line(x, y + h * t, x + w, y + h * t, "s" + t);
    if (rot === 1) return line(x + w - w * t, y, x + w - w * t, y + h, "s" + t);
    if (rot === 2) return line(x, y + h - h * t, x + w, y + h - h * t, "s" + t);
    return line(x + w * t, y, x + w * t, y + h, "s" + t);
  };
  if (sym.startsWith("cama")) detail.push(side(0.15));
  if (sym.startsWith("sofa")) detail.push(side(0.25));
  if (sym === "roupeiro" || sym === "modulo_cozinha" || sym === "frigorifico") detail.push(line(x, y, x + w, y + h, "d1"));
  if (sym === "placa") {
    const r = Math.min(w, h) * 0.16;
    for (const [fx, fy] of [
      [0.28, 0.3],
      [0.72, 0.3],
      [0.28, 0.7],
      [0.72, 0.7],
    ])
      detail.push(<circle key={`${fx}${fy}`} cx={x + w * fx} cy={y + h * fy} r={r} fill="none" stroke={stroke} strokeWidth={1} {...common} />);
  }
  if (sym === "lava_loica" || sym === "lavatorio" || sym === "sanita" || sym === "bide")
    detail.push(
      <ellipse key="e" cx={x + w / 2} cy={y + h / 2} rx={w * 0.32} ry={h * 0.32} fill="none" stroke={stroke} strokeWidth={1} {...common} />,
    );
  if (sym === "duche") {
    detail.push(line(x, y, x + w, y + h, "d1"));
    detail.push(line(x + w, y, x, y + h, "d2"));
  }
  if (sym === "banheira")
    detail.push(<rect key="b" x={x + w * 0.08} y={y + h * 0.12} width={w * 0.84} height={h * 0.76} rx={Math.min(w, h) * 0.2} fill="none" stroke={stroke} strokeWidth={1} {...common} />);
  if (sym === "maquina_lavar")
    detail.push(<circle key="m" cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.3} fill="none" stroke={stroke} strokeWidth={1} {...common} />);
  const showText = w * k > 46 && h * k > 18;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={selected ? "#dbe8ff" : "#f4f1ea"} fillOpacity={0.92} stroke={stroke} strokeWidth={selected ? 3 : 1.3} {...common} />
      {detail}
      {showText && (
        <text
          x={x + w / 2}
          y={y + h / 2 + fs * 0.35}
          textAnchor="middle"
          fontSize={fs}
          fill="#30343a"
          stroke="#f4f1ea"
          strokeWidth={2.5 / k}
          style={{ paintOrder: "stroke" }}
        >
          {el.label}
        </text>
      )}
    </g>
  );
}

/* ---------- Desenho dos elementos ---------- */

function ElShape({
  el,
  X,
  Y,
  k,
  selected,
  swing,
}: {
  el: El;
  X: (m: number) => number;
  Y: (m: number) => number;
  k: number;
  selected: boolean;
  swing?: 1 | -1;
}) {
  const cx = X(el.x);
  const cy = Y(el.y);
  const along = el.ori === "h" ? X(el.w) : Y(el.w);
  const thick = el.d != null ? (el.ori === "h" ? Y(el.d) : X(el.d)) : Math.max(8 / k, el.ori === "h" ? Y(0.15) : X(0.15));
  const w = el.ori === "h" ? along : thick;
  const h = el.ori === "h" ? thick : along;
  const x = cx - w / 2;
  const y = cy - h / 2;
  const stroke = selected ? "var(--blue)" : el.confirm ? "#d97706" : "#1b1c1e";
  const sw = selected ? 3 : 1.5;
  const common = { vectorEffect: "non-scaling-stroke" as const };
  let body: React.ReactNode;
  switch (el.type) {
    case "pilar":
      body = <rect x={x} y={y} width={w} height={h} fill="#1b1c1e" stroke={stroke} strokeWidth={sw} {...common} />;
      break;
    case "courette":
      body = (
        <g>
          <rect x={x} y={y} width={w} height={h} fill="#9a9ea4" stroke={stroke} strokeWidth={sw} {...common} />
          <line x1={x} y1={y} x2={x + w} y2={y + h} stroke="#fff" strokeWidth={1} {...common} />
          <line x1={x + w} y1={y} x2={x} y2={y + h} stroke="#fff" strokeWidth={1} {...common} />
        </g>
      );
      break;
    case "janela":
      body = <rect x={x} y={y} width={w} height={h} fill="#d8ecff" stroke={stroke} strokeWidth={sw} {...common} />;
      break;
    case "vao":
      body = <rect x={x} y={y} width={w} height={h} fill="#fff" stroke={stroke} strokeWidth={sw} strokeDasharray="4 3" {...common} />;
      break;
    case "correr":
      body = (
        <g>
          <rect x={x} y={y} width={w} height={h} fill="#fff" stroke={stroke} strokeWidth={sw} {...common} />
          {el.ori === "h" ? (
            <line x1={x} y1={cy} x2={x + w} y2={cy} stroke={stroke} strokeWidth={2} {...common} />
          ) : (
            <line x1={cx} y1={y} x2={cx} y2={y + h} stroke={stroke} strokeWidth={2} {...common} />
          )}
        </g>
      );
      break;
    default: {
      // porta: vão + folha(s) com arco (o mesmo desenho do PDF)
      const ls = doorLeaves(el, el.swing ?? swing ?? 1, el.hinge ?? "start", el.leaves ?? 1);
      const toPx = (p: [number, number]) => [X(p[0]), Y(p[1])] as const;
      const d = ls
        .map((l) => {
          const [hx, hy] = toPx(l.hinge);
          const [tx, ty] = toPx(l.tip);
          const [jx, jy] = toPx(l.jamb);
          return `M ${hx} ${hy} L ${tx} ${ty} A ${X(l.r)} ${Y(l.r)} 0 0 ${l.sweep} ${jx} ${jy}`;
        })
        .join(" ");
      body = (
        <g>
          <rect x={x} y={y} width={w} height={h} fill="#fff" stroke={stroke} strokeWidth={sw} {...common} />
          <path d={d} fill="none" stroke={stroke} strokeWidth={1.2} {...common} />
        </g>
      );
    }
  }
  return (
    <g>
      {body}
      {el.confirm && (
        <text x={cx} y={cy - h / 2 - 4 / k} textAnchor="middle" fontSize={14 / k} fill="#d97706" fontWeight={700}>
          ?
        </text>
      )}
    </g>
  );
}
