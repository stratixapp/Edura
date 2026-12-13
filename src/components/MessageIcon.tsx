import {useId} from 'react'
/** Speech-bubble icon with a blue-to-sky gradient and three white dots. */
export function MessageIcon({size = 26}: {size?: number}) {
  const id = 'mg' + useId().replace(/:/g, '')
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false"><defs><linearGradient id={id} x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#38BDF8"/><stop offset="1" stopColor="#C2410C"/></linearGradient></defs>
    <path d="M16 3C8.8 3 3 8 3 14.3c0 3.3 1.6 6.2 4.1 8.3L6 28.2c-.1.6.5 1 1 .7l5.3-2.9c1.1.2 2.4.4 3.7.4 7.2 0 13-5 13-11.3S23.2 3 16 3z" fill={`url(#${id})`}/>
    <circle cx="10.5" cy="14.5" r="1.9" fill="#fff"/><circle cx="16" cy="14.5" r="1.9" fill="#fff"/><circle cx="21.5" cy="14.5" r="1.9" fill="#fff"/></svg>
}
