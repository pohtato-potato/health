/** A gold medal with a short word or number on it. Decoration: the words beside it say what it is. */
export function Medal({ face, size = 72 }: { face: string; size?: number }) {
  return (
    <svg className="yo-medal" viewBox="0 0 80 80" width={size} height={size} aria-hidden="true">
      <circle cx="40" cy="40" r="36" fill="#c98f1f" />
      <circle cx="40" cy="40" r="30" fill="#ffd565" />
      <circle cx="40" cy="40" r="30" fill="none" stroke="#fff4c4" strokeWidth="2" strokeOpacity=".8" />
      {face
        ? <text x="40" y="47" textAnchor="middle" fill="#3a2600">{face}</text>
        : <path d="M40 24l5 10 11 1.6-8 7.8 1.9 11L40 49l-9.9 5.400 1.9-11-8-7.8L35 34z" fill="#8a5f0a" />}
    </svg>
  );
}
