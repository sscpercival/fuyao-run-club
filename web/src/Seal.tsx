export default function Seal({ className = "" }: { className?: string }) {
  return (
    <span aria-label="扶摇朱砂印章" className={`relative inline-flex shrink-0 items-center justify-center border-2 border-cinnabar bg-cinnabar px-1.5 py-2 font-serif text-paper [writing-mode:vertical-rl] ${className}`}>
      <span className="absolute inset-[3px] border border-paper/70" aria-hidden="true" />
      <span className="relative tracking-[0.18em]">扶摇</span>
    </span>
  );
}
