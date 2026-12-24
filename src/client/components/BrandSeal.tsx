interface BrandSealProps {
  size?: "sm" | "md" | "lg";
}

export function BrandSeal({ size = "md" }: BrandSealProps) {
  const dims =
    size === "lg"
      ? "h-14 w-14 rounded-[16px]"
      : size === "sm"
        ? "h-7 w-7 rounded-[8px]"
        : "h-9 w-9 rounded-[10px]";

  return (
    <div
      className={`flex shrink-0 items-center justify-center bg-[var(--basalt)] text-[#edeae4] shadow-[0_1px_2px_rgba(18,21,20,0.12),inset_0_1px_0_rgba(255,255,255,0.14)] ${dims}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={size === "lg" ? "h-8 w-8" : size === "sm" ? "h-4 w-4" : "h-5 w-5"}
      >
        <path
          d="M12 3.5L19.5 8.6L16.7 20.5H7.3L4.5 8.6L12 3.5Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M4.5 8.6H19.5M12 3.5L9.5 8.6L12 20.5L14.5 8.6L12 3.5Z"
          stroke="#e4b4ad"
          strokeWidth="1.05"
          strokeLinejoin="round"
          strokeOpacity="0.85"
        />
      </svg>
    </div>
  );
}
