import { useEffect, useState } from "react";

interface CurrencyInputProps {
  id?: string;
  value: number | null;
  onChange: (value: number | null) => void;
  placeholder?: string;
  required?: boolean;
  allowEmpty?: boolean;
  className?: string;
}

function formatThousands(digits: string): string {
  if (!digits) return "";
  const stripped = digits.replace(/^0+(?=\d)/, "");
  return stripped.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function CurrencyInput({
  id,
  value,
  onChange,
  placeholder = "0",
  required = false,
  allowEmpty = false,
  className = "",
}: CurrencyInputProps) {
  const [text, setText] = useState<string>(() =>
    value === null || value === 0 ? "" : formatThousands(String(Math.round(value))),
  );

  useEffect(() => {
    const numeric = text === "" ? (allowEmpty ? null : 0) : Number(text.replace(/\./g, ""));
    if (numeric !== value) {
      setText(
        value === null || value === 0
          ? ""
          : formatThousands(String(Math.round(value))),
      );
    }
    // Sync only when external value changes (e.g. "Pakai Harga Jual" prefill)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  function handleChange(raw: string) {
    const digits = raw.replace(/[^0-9]/g, "");
    const formatted = formatThousands(digits);
    setText(formatted);
    if (!digits) {
      onChange(allowEmpty ? null : 0);
      return;
    }
    onChange(Number(digits.replace(/^0+(?=\d)/, "")));
  }

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      required={required}
      value={text}
      onChange={(e) => handleChange(e.target.value)}
      placeholder={placeholder}
      className={`mineral-input tnum ${className}`}
    />
  );
}

interface DecimalInputProps {
  id?: string;
  value: number | null;
  onChange: (value: number | null) => void;
  placeholder?: string;
  required?: boolean;
  allowEmpty?: boolean;
  className?: string;
}

export function DecimalInput({
  id,
  value,
  onChange,
  placeholder = "0",
  required = false,
  allowEmpty = false,
  className = "",
}: DecimalInputProps) {
  const [text, setText] = useState<string>(() =>
    value === null ? "" : String(value),
  );

  useEffect(() => {
    const normalized = text.replace(",", ".");
    const parsed =
      normalized === "" || normalized === "."
        ? allowEmpty
          ? null
          : 0
        : Number(normalized);
    if (parsed !== value) {
      setText(value === null ? "" : String(value));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  function handleChange(raw: string) {
    const cleaned = raw.replace(",", ".").replace(/[^0-9.]/g, "");
    const firstDot = cleaned.indexOf(".");
    const safe =
      firstDot === -1
        ? cleaned
        : `${cleaned.slice(0, firstDot + 1)}${cleaned.slice(firstDot + 1).replace(/\./g, "")}`;
    const trimmedLeading = safe.replace(/^0+(?=\d)/, "");
    setText(trimmedLeading);

    if (!trimmedLeading || trimmedLeading === ".") {
      onChange(allowEmpty ? null : 0);
      return;
    }
    const parsed = Number(trimmedLeading);
    if (Number.isFinite(parsed)) {
      onChange(parsed);
    }
  }

  return (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      required={required}
      value={text}
      onChange={(e) => handleChange(e.target.value)}
      placeholder={placeholder}
      className={`mineral-input tnum ${className}`}
    />
  );
}
