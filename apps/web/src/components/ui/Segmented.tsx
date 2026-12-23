import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

/** One choice out of a few, on native radios so arrow keys work. */
export function Segmented<T extends string>({
  name,
  label,
  value,
  options,
  onChange,
}: {
  name: string;
  /** Read by screen readers to say what is being chosen. */
  label: string;
  /** null when the items behind this control differ from each other. */
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="inline-flex shrink-0 rounded-control border border-line-strong p-0.5">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label key={option.value} className="relative cursor-pointer">
          <input
            type="radio"
            name={name}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="peer absolute inset-0 cursor-pointer opacity-0"
          />
          <span
            className={cn(
              "flex min-h-10 items-center gap-1 rounded-[4px] px-3 text-caption font-medium whitespace-nowrap text-slate transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ledger lg:min-h-7",
              value === option.value && "bg-ledger text-ledger-ink"
            )}
          >
            {value === option.value ? <Check aria-hidden="true" className="size-3" /> : null}
            {option.label}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
