import { useId } from "react";
import { cn } from "@/lib/utils";

/** A road through hills towards a low sun, with fluted glass over the side that holds text. */
export const Landscape = ({ className }: { className?: string }) => {
  const id = useId();
  return (
    <div aria-hidden className={cn("absolute inset-0", className)}>
      <svg viewBox="0 0 340 212" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
        <defs>
          <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7a3606" />
            <stop offset="0.55" stopColor="#e58a12" />
            <stop offset="0.8" stopColor="#ffd06a" />
          </linearGradient>
          <radialGradient id={`${id}sun`}>
            <stop offset="0" stopColor="#fff6d8" />
            <stop offset="0.25" stopColor="#ffe19a" />
            <stop offset="1" stopColor="#ffb52e" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}road`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffe7ae" />
            <stop offset="1" stopColor="#a85a0c" />
          </linearGradient>
        </defs>
        <rect width="340" height="212" fill={`url(#${id}sky)`} />
        <circle cx="232" cy="98" r="88" fill={`url(#${id}sun)`} />
        <path d="M0 116c40-22 74-30 108-14s56 12 92 0 78-28 140-6v116H0z" fill="#b8620d" />
        <path d="M0 134c52-20 92-8 132 0s70-10 112-10 66-10 96-4v92H0z" fill="#7b3b07" />
        <path d="M0 160c44-16 96-20 150-8s118-20 190-16v76H0z" fill="#3e1c04" />
        <path d="M0 186c70-18 170-14 340-22v48H0z" fill="#1c0c02" />
        <path d="M229 125c-9 6 14 9 5 16-14 9-46 10-42 22 5 14 42 14 26 49h-74c40-28 4-36 10-52 6-14 44-14 54-22 6-6-5-9 15-13z" fill={`url(#${id}road)`} />
      </svg>
      <div className="absolute inset-y-0 left-0 w-[48%] border-r border-[#ffe2a0]/25 bg-[repeating-linear-gradient(90deg,rgb(20_8_0/0.16)_0_1px,rgb(255_222_150/0.13)_5px,rgb(20_8_0/0)_11px)]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(24_10_0/0.62)_0%,rgb(24_10_0/0.05)_48%,rgb(16_6_0/0.78)_100%)]" />
    </div>
  );
};
