// Features that cost money per use (assistant, API, SMS) wait until the account has proved an address or a number, so
// opening accounts in bulk gains nothing. While the server cannot send email nobody is held back.
import { db } from "./db";
import { configured } from "./channels";
import { getSetting } from "./settings";

export const PROOF_FIRST = "برای این بخش اول ایمیلتان را تأیید کنید";
export const proofWanted = async () => configured().email && (await getSetting("signup")).verifyEmail;
export async function needsProof(userId: number) {
  if (!(await proofWanted())) return false;
  return !(await db.query("SELECT 1 FROM users WHERE id=$1 AND (email_verified_at IS NOT NULL OR phone_verified_at IS NOT NULL)", [userId])).rowCount;
}
