export interface HeroKpiItem {
  label: string;
  value: string | number;
}

export function HeroKpiRow({ items }: { items: HeroKpiItem[] }) {
  return (
    <div
      role="region"
      aria-label="Key metrics"
      className="flex sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5 overflow-x-auto snap-x snap-mandatory -mx-4 px-4 pb-1 sm:mx-0 sm:px-0 sm:overflow-visible sm:pb-0"
    >
      {items.map((item) => {
        const text = String(item.value);
        const sizeClass =
          text.length >= 7
            ? "text-[20px] sm:text-[22px] leading-[1.35]"
            : "text-[26px] sm:text-[32px] leading-[1.15]";
        return (
          <div
            key={item.label}
            className="min-w-[68%] shrink-0 snap-start sm:min-w-0 sm:shrink border border-[var(--line)] bg-[var(--surface)] px-4 py-3.5"
            style={{ boxShadow: "var(--shadow-md)" }}
          >
            <div
              className={`${sizeClass} font-semibold text-[var(--highlight)] tabular-nums truncate`}
              style={{ fontFamily: "var(--font-display)" }}
              title={text}
            >
              {item.value}
            </div>
            <div className="mt-1 text-[13px] text-[var(--slate)]">
              {item.label}
            </div>
          </div>
        );
      })}
    </div>
  );
}
