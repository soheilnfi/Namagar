import type { Adapter } from "../types";
import { sandbox } from "./sandbox";
import { nobitex } from "./nobitex";
import { broker } from "./broker";
export const ADAPTERS: Record<string, Adapter> = { sandbox, nobitex, "tse-broker": broker };
