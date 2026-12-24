import type { Member, ProcessedPeriod } from "../hooks/useSpotifyData";

/** Paid cells are 1, and older sheet rows may store the same value as text "1". */
export function isPaid(value: unknown): boolean {
  return value === 1 || value === "1";
}

/**
 * Every unpaid period up to the target counts, not only the periods after the last
 * payment: skipping an older semester does not cancel what the email reminder asks for.
 */
export function owedForMember(
  member: Member,
  processedPeriods: ProcessedPeriod[],
  targetIndex: number
): number {
  let total = 0;
  for (let i = 0; i <= targetIndex && i < processedPeriods.length; i++) {
    if (!isPaid(member.data[i])) total += processedPeriods[i].price;
  }
  return total;
}
