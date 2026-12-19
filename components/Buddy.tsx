// The assistant's face: an illustrated portrait of Abdulaziz
// (public/images/assistant.webp). It leans toward --ex/--ey (-1..1) set on
// any ancestor and does a little hello wiggle while `waving`.
export default function Buddy({ waving = false }: { waving?: boolean }) {
  return (
    <span className="ak-buddy" data-waving={waving || undefined} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny fixed-size avatar */}
      <img src="/images/assistant.webp" alt="" width={256} height={256} decoding="async" draggable={false} />
    </span>
  );
}
