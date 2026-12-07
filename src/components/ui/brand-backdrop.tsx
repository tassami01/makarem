/** Designed background used where no real photo exists yet (never a stock photo). */
export function BrandBackdrop({ monogram = true }: { monogram?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 bg-[radial-gradient(ellipse_80%_70%_at_80%_10%,rgb(201_164_100/0.35),transparent_60%),radial-gradient(ellipse_70%_60%_at_10%_90%,rgb(125_34_54/0.9),transparent_70%),linear-gradient(150deg,#5e1527_0%,#3a0d19_55%,#22070f_100%)]"
    >
      <div className="absolute inset-0 opacity-[0.07] [background-image:repeating-linear-gradient(135deg,#f4ead8_0_1px,transparent_1px_22px)]" />
      {monogram && (
        <span className="display pointer-events-none absolute -bottom-[0.18em] end-[4%] select-none text-[38vw] leading-none text-[#c9a464]/10 md:text-[26vw]">
          M
        </span>
      )}
    </div>
  );
}
