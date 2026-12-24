// Shapes of saved chart settings and drawings, shared by the layout and saved-layouts APIs.
import { z } from "zod";
import { TIMEFRAMES } from "../market/types";
import { TOOL_POINTS } from "./engine";
import { byId } from "./library";
import { isExternal } from "./external";
import { TYPE_FA } from "./transforms";

const Point = z.object({ t: z.number().finite(), p: z.number().finite() });
export const Drawing = z.object({
  id: z.string().max(40), tool: z.enum(Object.keys(TOOL_POINTS) as [string, ...string[]]), a: Point, b: Point, more: z.array(Point).max(100).optional(),
  text: z.string().max(200).optional(), color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(), dash: z.boolean().optional(), locked: z.boolean().optional(), hidden: z.boolean().optional(), width: z.number().min(1).max(12).optional(),
});
const known = (k: string) => byId.has(k) || isExternal(k);
const Params = z.record(z.string().max(20), z.number().finite()).optional();
export const Settings = z.object({
  tf: z.enum(TIMEFRAMES as unknown as [string, ...string[]]),
  type: z.enum(Object.keys(TYPE_FA) as [string, ...string[]]),
  overlays: z.array(z.object({ id: z.string().max(40), kind: z.string().max(30).refine(known), period: z.number().int().min(1).max(500).optional(), params: Params, color: z.string().regex(/^#[0-9a-f]{6}$/i), hidden: z.boolean().optional(), src: z.string().max(40).optional(), tf: z.enum(TIMEFRAMES as unknown as [string, ...string[]]).optional() })).max(30),
  studies: z.array(z.object({ id: z.string().max(40), kind: z.string().max(30).refine(known), params: Params, hidden: z.boolean().optional(), src: z.string().max(40).optional(), tf: z.enum(TIMEFRAMES as unknown as [string, ...string[]]).optional() })).max(10),
  logScale: z.boolean(),
  scaleMode: z.enum(["price", "percent", "indexed"]).optional(),
  volumeProfile: z.boolean().optional(),
  box: z.number().min(0).optional(),
});
/** A drawing template: the style a tool's drawings start with. */
export const DrawStyle = z.object({ tool: z.enum(Object.keys(TOOL_POINTS) as [string, ...string[]]), color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(), dash: z.boolean().optional(), width: z.number().min(1).max(12).optional(), def: z.boolean().optional() });
/** A named chart layout: symbol plus the chart settings. */
export const NamedLayout = z.object({ symbol: z.string().max(80), settings: Settings });
