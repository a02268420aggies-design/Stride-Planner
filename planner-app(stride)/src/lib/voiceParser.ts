import { formatLocalDateKey } from "@/lib/recurringTasks";

export type VoiceIntent = "add" | "complete" | "query";

export type ParsedVoiceCommand = {
  intent: VoiceIntent;
  taskText: string;
  date: string | null;
  time: string | null;
  tagQuery: string | null;
  isPriority: boolean;
  inBank: boolean;
  queryScope: "day" | "upcoming" | "bank";
};

const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

function to24Hour(hour: number, minute: number, meridiem?: string): string | null {
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  let h = hour;
  const mer = meridiem?.toLowerCase();
  if (mer === "pm" && h < 12) h += 12;
  if (mer === "am" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function parseVoiceCommand(
  rawText: string,
  options?: {
    baseDate?: Date;
    explicitAction?: VoiceIntent;
    explicitDate?: string;
    explicitTime?: string;
    explicitTag?: string;
    explicitPriority?: boolean;
    explicitInBank?: boolean;
  }
): ParsedVoiceCommand {
  const baseDate = options?.baseDate ?? new Date();
  const todayStr = formatLocalDateKey(baseDate);
  const original = rawText.trim();
  const lower = original.toLowerCase();

  // 1. Determine intent
  let intent: VoiceIntent = options?.explicitAction ?? "add";
  if (!options?.explicitAction) {
    if (
      /^(what('?s| is| are)|show|list|read|tell me|check|do i have|any)\b/i.test(lower) ||
      /\b(daily brief|my schedule|my tasks|on my plate|for today|for tomorrow)\?$/i.test(lower)
    ) {
      intent = "query";
    } else if (
      /^(complete|finish|check off|mark\b.*\b(done|complete|completed)|done with)\b/i.test(lower)
    ) {
      intent = "complete";
    } else {
      intent = "add";
    }
  }

  let working = original;

  // 2. Detect priority cues
  let isPriority = options?.explicitPriority ?? false;
  const priorityPatterns = [
    /\b(high priority|top priority|as a priority|priority|important|urgent|starred?)\b/gi,
  ];
  for (const re of priorityPatterns) {
    if (re.test(working)) {
      if (options?.explicitPriority === undefined) isPriority = true;
      if (intent === "add") {
        working = working.replace(re, " ");
      }
    }
  }

  // 3. Detect Task Bank cues
  let inBank = options?.explicitInBank ?? false;
  const bankPhraseRe = /\b(to|in|into)\s+(my\s+|the\s+)?(task\s*bank|bank)\b/gi;
  if (bankPhraseRe.test(working)) {
    if (options?.explicitInBank === undefined) inBank = true;
    working = working.replace(bankPhraseRe, " ");
  }

  // 4. Detect query scope
  let queryScope: "day" | "upcoming" | "bank" = "day";
  if (intent === "query") {
    if (/\b(task\s*bank|bank)\b/i.test(lower)) {
      queryScope = "bank";
    } else if (/\b(upcoming|next few days|this week|week)\b/i.test(lower)) {
      queryScope = "upcoming";
    }
  }

  // 5. Extract tag reference (#tag or "tag <name>" / "tagged <name>")
  let tagQuery: string | null = options?.explicitTag ?? null;
  if (!tagQuery) {
    const hashTagMatch = /(?:^|\s)#([a-z0-9_-]+)/i.exec(working);
    if (hashTagMatch) {
      tagQuery = hashTagMatch[1];
      working = working.replace(hashTagMatch[0], " ");
    } else {
      const spokenTagMatch = /\b(?:tagged|with tag|under tag|tag)\s+([a-z0-9_-]+)/i.exec(working);
      if (spokenTagMatch) {
        tagQuery = spokenTagMatch[1];
        working = working.replace(spokenTagMatch[0], " ");
      }
    }
  }

  // 6. Extract time (e.g., "at 5:30 pm", "at 14:00", "at 9am", "5pm")
  let time: string | null = options?.explicitTime ?? null;
  if (!time) {
    const timeMatch =
      /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(working) ||
      /\bat\s+(\d{1,2}):(\d{2})\b/i.exec(working);
    if (timeMatch) {
      const parsedTime = to24Hour(
        Number(timeMatch[1]),
        timeMatch[2] ? Number(timeMatch[2]) : 0,
        timeMatch[3]
      );
      if (parsedTime) {
        time = parsedTime;
        working = working.replace(timeMatch[0], " ");
      }
    }
  }

  // 7. Extract date ("today", "tomorrow", YYYY-MM-DD, weekday)
  let date: string | null = options?.explicitDate ?? null;
  if (!date) {
    const isoMatch = /\b(?:on\s+)?(\d{4}-\d{2}-\d{2})\b/i.exec(working);
    if (isoMatch) {
      date = isoMatch[1];
      working = working.replace(isoMatch[0], " ");
    } else if (/\b(?:for\s+|on\s+)?today\b/i.test(working)) {
      date = todayStr;
      working = working.replace(/\b(?:for\s+|on\s+)?today\b/gi, " ");
    } else if (/\b(?:for\s+|on\s+)?tomorrow\b/i.test(working)) {
      date = formatLocalDateKey(addDays(baseDate, 1));
      working = working.replace(/\b(?:for\s+|on\s+)?tomorrow\b/gi, " ");
    } else {
      const weekdayRe = new RegExp(
        `\\b(?:(?:on|for|this|next)\\s+)?(${WEEKDAYS.join("|")})\\b`,
        "i"
      );
      const wdMatch = weekdayRe.exec(working);
      if (wdMatch) {
        const targetDow = WEEKDAYS.indexOf(wdMatch[1].toLowerCase());
        const currentDow = baseDate.getDay();
        let delta = (targetDow - currentDow + 7) % 7;
        if (delta === 0 && /\bnext\b/i.test(wdMatch[0])) {
          delta = 7;
        }
        date = formatLocalDateKey(addDays(baseDate, delta));
        working = working.replace(wdMatch[0], " ");
      }
    }
  }

  if (!date && !inBank) {
    date = todayStr;
  }

  // 8. Clean up command prefixes / filler for taskText
  if (intent === "add") {
    working = working.replace(
      /^(?:please\s+)?(?:add|create|schedule|put|remind me to|new task)\s+(?:a\s+)?(?:task\s+)?(?:to\s+)?/i,
      ""
    );
  } else if (intent === "complete") {
    working = working
      .replace(
        /^(?:please\s+)?(?:complete|finish|check off|done with|mark)\s+(?:the\s+)?(?:task\s+)?/i,
        ""
      )
      .replace(/\s+(?:as\s+)?(?:done|completed?|finished)$/i, "");
  }

  const taskText = working
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, "")
    .trim();

  return {
    intent,
    taskText,
    date,
    time,
    tagQuery,
    isPriority,
    inBank,
    queryScope,
  };
}
