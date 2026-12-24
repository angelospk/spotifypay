import { useState, useEffect } from "react";

export interface Member {
  name: string;
  data: Array<number | string>;
}

export interface SpotifyData {
  periods: string[];
  members: Member[];
  lastUpdated: string;
}

export interface ProcessedPeriod {
  label: string;
  date: Date;
  index: number;
  year: number;
  month: number; // 0-based, 2 = Μάρτιος, 8 = Σεπτέμβριος
  isSep2023: boolean;
  isSep2025: boolean;
  price: number;
}

const API_URL =
  "https://raw.githubusercontent.com/angelospk/spot_cache/refs/heads/main/data.json";

// Greek short month names, indexed by 0-based month number
const GREEK_SHORT_MONTHS = [
  "Ιαν",
  "Φεβ",
  "Μαρ",
  "Απρ",
  "Μαϊ",
  "Ιουν",
  "Ιουλ",
  "Αυγ",
  "Σεπ",
  "Οκτ",
  "Νοε",
  "Δεκ",
];

// The periods come from a Google Sheet that stores midnight Athens time, so
// 1 Sep 2023 is serialised as "2023-08-31T21:00:00.000Z". Reading that in the
// browser's own timezone (or in UTC) lands on the wrong month, which is what
// made every label and price slip by one. Always resolve it back in Athens.
const ATHENS_PERIOD_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: "Europe/Athens",
  year: "numeric",
  month: "numeric",
});

function getPeriodStart(isoDate: string): { year: number; month: number } {
  const parts = ATHENS_PERIOD_FORMAT.formatToParts(new Date(isoDate));
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value);

  return {
    year: get("year"),
    month: get("month") - 1, // 0-based, to match GREEK_SHORT_MONTHS
  };
}

// Greek label for a period start, e.g. "Μαρ 22" or "Σεπ 25"
function formatPeriodLabel({ year, month }: { year: number; month: number }) {
  // Fallback to the numeric month if the lookup ever fails
  const monthLabel = GREEK_SHORT_MONTHS[month] ?? String(month + 1);

  return `${monthLabel} ${(year % 100).toString().padStart(2, "0")}`;
}

const GREEK_FULL_MONTHS = [
  "Ιανουάριος",
  "Φεβρουάριος",
  "Μάρτιος",
  "Απρίλιος",
  "Μάιος",
  "Ιούνιος",
  "Ιούλιος",
  "Αύγουστος",
  "Σεπτέμβριος",
  "Οκτώβριος",
  "Νοέμβριος",
  "Δεκέμβριος",
];

// Τα εξάμηνα ξεκινούν Μάρτιο και Σεπτέμβριο. Το "Μαρ 26" δηλώνει την αρχή του
// εξαμήνου, αλλά διαβαζόταν σαν να ήταν το τέλος του - γι' αυτό γράφουμε και
// τους έξι μήνες που καλύπτει: "Μάρτιος - Αύγουστος 2026".
export function formatSemesterRange(period?: ProcessedPeriod): string {
  if (!period) return "";

  const lastMonth = period.month + 5;
  const endMonth = lastMonth % 12;
  const endYear = period.year + Math.floor(lastMonth / 12);

  if (endYear === period.year) {
    return `${GREEK_FULL_MONTHS[period.month]} - ${GREEK_FULL_MONTHS[endMonth]} ${period.year}`;
  }

  return `${GREEK_FULL_MONTHS[period.month]} ${period.year} - ${GREEK_FULL_MONTHS[endMonth]} ${endYear}`;
}

// Determine price for each period
function getPriceForPeriod({ year, month }: { year: number; month: number }) {
  // Before Sep 2023: 12€
  // Sep 2023 to Aug 2025: 13€
  // Sep 2025 onwards: 15€
  const periodKey = year * 12 + month;

  if (periodKey < 2023 * 12 + 8) return 12;
  if (periodKey < 2025 * 12 + 8) return 13;
  return 15;
}

export function useSpotifyData() {
  const [data, setData] = useState<SpotifyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);
        const response = await fetch(API_URL);
        if (!response.ok) {
          throw new Error("Failed to fetch data");
        }
        const jsonData = await response.json();
        setData(jsonData);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
        console.error("Error fetching Spotify data:", err);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, []);

  // Process periods to include labels and metadata
  const processedPeriods: ProcessedPeriod[] =
    data?.periods.map((period, index) => {
      const start = getPeriodStart(period);
      return {
        label: formatPeriodLabel(start),
        date: new Date(period),
        index,
        year: start.year,
        month: start.month,
        isSep2023: start.year === 2023 && start.month === 8,
        isSep2025: start.year === 2025 && start.month === 8,
        price: getPriceForPeriod(start),
      };
    }) || [];

  // Find current period (closest to today)
  const getCurrentPeriodIndex = (): number => {
    if (!data) return 0;
    const now = new Date();
    let currentIndex = 0;

    for (let i = 0; i < data.periods.length; i++) {
      const periodDate = new Date(data.periods[i]);
      if (periodDate <= now) {
        currentIndex = i;
      } else {
        break;
      }
    }

    return currentIndex;
  };

  const currentPeriodIndex = getCurrentPeriodIndex();
  const currentPeriod = processedPeriods[currentPeriodIndex];
  const nextPeriod = processedPeriods[currentPeriodIndex + 1];

  return {
    data,
    loading,
    error,
    processedPeriods,
    currentPeriod,
    nextPeriod,
    currentPeriodIndex,
  };
}
