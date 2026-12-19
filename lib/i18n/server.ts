import { cookies } from "next/headers";
import { LANG_COOKIE, isLang, type Lang } from "./index";
export async function getLang(): Promise<Lang> { const v = (await cookies()).get(LANG_COOKIE)?.value; return isLang(v) ? v : "fa"; }
