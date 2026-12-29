import { useId } from 'react'

/** The Dendra mark: a white "D" on a sea-green to blue squircle. Same artwork as public/favicon.svg. */
export function Logo({ className }: { className?: string }) {
  // useId contains characters like ":" or "«", which break url(#…) references.
  const id = `logo${useId().replace(/[^\w-]/g, '')}`
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={id} gradientUnits="userSpaceOnUse" cx="69" cy="23" r="88">
          <stop offset="0" stopColor="#8af6bc" />
          <stop offset="0.16" stopColor="#75e7b0" />
          <stop offset="0.42" stopColor="#4dc999" />
          <stop offset="0.61" stopColor="#41b29d" />
          <stop offset="0.8" stopColor="#3696a4" />
          <stop offset="1" stopColor="#2d7c9a" />
        </radialGradient>
      </defs>
      <path
        d="M50 0H33C21 0 15.2 0 9.7 3.3C7.05 4.9 4.9 7.05 3.3 9.7C0 15.2 0 21 0 33V67C0 79 0 84.8 3.3 90.3C4.9 92.95 7.05 95.1 9.7 96.7C15.2 100 21 100 33 100H67C79 100 84.8 100 90.3 96.7C92.95 95.1 95.1 92.95 96.7 90.3C100 84.8 100 79 100 67V33C100 21 100 15.2 96.7 9.7C95.1 7.05 92.95 4.9 90.3 3.3C84.8 0 79 0 67 0Z"
        fill={`url(#${id})`}
      />
      <path
        d="M23 26C23 21.65 24.65 20 29 20H50.5C68.7 20 80.5 32.6 80.5 50S68.7 80 50.5 80H29C24.65 80 23 78.35 23 74Z"
        fill="#ffffff"
      />
    </svg>
  )
}
