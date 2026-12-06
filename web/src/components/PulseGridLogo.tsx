export function PulseGridLogo({
  collapsed = false,
  size = "md",
}: {
  collapsed?: boolean;
  size?: "sm" | "md";
}) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap">
      <span
        aria-hidden="true"
        className={`brand-mark grid shrink-0 grid-cols-3 grid-rows-3 content-center place-items-center gap-[2px] rounded-lg ${size === "sm" ? "size-7 p-[6px]" : "size-8 p-[7px]"}`}
      >
        {Array.from({ length: 9 }, (_, index) => (
          <span key={index} className="size-full rounded-[1px]" />
        ))}
      </span>
      {!collapsed && (
        <span className="text-[15px] font-semibold leading-none tracking-tight text-ink">
          PulseGrid <span className="ml-0.5 text-[11px] font-medium text-muted">VTF</span>
        </span>
      )}
    </span>
  );
}
