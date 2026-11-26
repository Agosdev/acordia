export default function TransportButton({ icon, label, onClick, disabled }: {
  icon: "play" | "pause" | "stop";
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" className={`transport-button transport-${icon}`} aria-label={label} title={label}
      onClick={onClick} disabled={disabled}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
        {icon === "play" && <path d="M7 4.5v15L20 12z" />}
        {icon === "pause" && <path d="M6 5h4v14H6zm8 0h4v14h-4z" />}
        {icon === "stop" && <rect x="5" y="5" width="14" height="14" rx="1" />}
      </svg>
    </button>
  );
}
