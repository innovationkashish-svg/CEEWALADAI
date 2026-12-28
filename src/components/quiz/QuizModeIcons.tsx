import { useId } from "react";

/** Icons for the quiz start options, used by CEE tests and +2 quizzes. */

/** Instant answer: a green answer bubble with a tick and a quick spark. */
export function InstantAnswerIcon({ size = 28 }: { size?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <defs>
        <linearGradient id={`ia${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34D399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      {/* speech-bubble shaped answer card */}
      <path d="M1.5 8A6 6 0 0 1 7.5 2h12A6 6 0 0 1 25.5 8v9a6 6 0 0 1-6 6H11l-5.6 4.9c-.9.8-2.4.2-2.4-1.1v-4.2A6 6 0 0 1 1.5 17z" fill={`url(#ia${id})`} />
      <path d="M7.6 12.6l3.9 3.9 7.8-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {/* lightning spark: the answer shows instantly */}
      <path d="M27.4 13.5l-5.6 8.3h4.3l-2.2 7.2 7.1-9.6h-4.4l2.6-5.9z" fill="#FBBF24" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

/** Exam timer: a stopwatch. */
export function ExamTimerIcon({ size = 28 }: { size?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <defs>
        <linearGradient id={`et${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#60A5FA" />
          <stop offset="1" stopColor="#6D28D9" />
        </linearGradient>
      </defs>
      <rect x="13" y="2.5" width="6" height="3" rx="1.5" fill="#6D28D9" />
      <path d="M24.2 8.3l1.9-1.9" stroke="#6D28D9" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="16" cy="18" r="11" fill={`url(#et${id})`} />
      <circle cx="16" cy="18" r="8" fill="#fff" />
      <path d="M16 18V12.6" stroke="#6D28D9" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M16 18l3.4 2.2" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="16" cy="18" r="1.5" fill="#6D28D9" />
    </svg>
  );
}
