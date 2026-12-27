export default function Logo({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} viewBox="0 0 239 209" role="img" aria-label="Canvas Digital">
      <polygon fill="#f9e100" points="0,0 149,0 135,36 38,36 38,112 78,112 78,149 0,149" />
      <polygon fill="#fff" points="99,48 239,48 239,209 77,209 77,97 121,124 121,166 197,166 197,88 147,88" />
    </svg>
  );
}
