export function SectionHeading({
  eyebrow,
  title,
  intro,
  align = "center",
  as: Tag = "h2",
}: {
  eyebrow: string;
  title: string;
  intro?: string | null;
  align?: "center" | "start";
  as?: "h1" | "h2";
}) {
  const center = align === "center";
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <p className="eyebrow">{eyebrow}</p>
      <Tag className="headline mt-4 text-5xl text-ivory md:text-6xl">{title}</Tag>
      <span className={`gold-rule mt-6 ${center ? "mx-auto" : ""}`} />
      {intro && <p className="mt-6 text-sand">{intro}</p>}
    </div>
  );
}
