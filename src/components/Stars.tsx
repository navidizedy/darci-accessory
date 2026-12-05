import { IconStar } from "./Icons";

export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${value} از ۵`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <IconStar key={i} width={size} height={size} className={i <= Math.round(value) ? "text-ink" : "text-bone"} />
      ))}
    </span>
  );
}
