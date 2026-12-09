export interface HeroKpiItem {
  label: string;
  value: string | number;
}

export function HeroKpiRow({ items }: { items: HeroKpiItem[] }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
      {items.map((item) => {
        const text = String(item.value);
        const sizeClass =
          text.length >= 7
            ? "text-[22px] leading-[1.45]"
            : "text-[32px] leading-[1.15]";
        return (
          <div
            key={item.label}
            className="border border-[var(--line)] bg-[var(--surface)] px-4 py-3.5 min-w-0"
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
