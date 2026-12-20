import symbolDark from "../assets/tokeniq-symbol-dark.png";

interface TokenIQLogoProps {
  size?: "header" | "hero" | "compact";
  showSymbol?: boolean;
  className?: string;
}

export function TokenIQLogo({
  size = "header",
  showSymbol = true,
  className = "",
}: TokenIQLogoProps) {
  return (
    <span className={`tokeniq-brand tokeniq-brand-${size} ${className}`.trim()}>
      {showSymbol && (
        <img
          src={symbolDark}
          alt=""
          aria-hidden="true"
          className="tokeniq-brand-symbol"
          decoding="async"
        />
      )}
      <span className="tokeniq-wordmark-text">
        <span className="tokeniq-word-token">Token</span>
        <span className="tokeniq-word-iq">IQ</span>
      </span>
    </span>
  );
}
