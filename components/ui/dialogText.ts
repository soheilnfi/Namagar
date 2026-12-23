/** The confirm button says what will happen ("حذف"), not just "yes"; destructive ones are red. */
const VERBS: [RegExp, string, boolean][] = [
  [/حذف/, "حذف", true], [/پاک/, "پاک شود", true], [/باطل/, "باطل شود", true], [/منع/, "منع شود", true], [/لغو/, "لغو شود", true], [/متوقف/, "متوقف شود", true],
  [/خاموش/, "خاموش شود", true], [/بسته شود/, "بسته شود", true], [/پایان/, "پایان یابد", true], [/برداشته/, "برداشته شود", true], [/تغییر/, "تغییر کند", false], [/به‌روز/, "به‌روز شود", false],
];
export function okLabel(msg: string): { ok: string; danger: boolean } {
  // the question itself decides, not the explanation after it or in brackets
  const q = msg.replace(/\([^)]*\)/g, "").split("؟")[0]; const v = VERBS.map((x) => ({ x, i: q.search(x[0]) })).filter((y) => y.i >= 0).sort((a, b) => b.i - a.i)[0]?.x;
  return v ? { ok: v[1], danger: v[2] } : { ok: "بله", danger: false };
}
