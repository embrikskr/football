import Link from "next/link";
import { notFound } from "next/navigation";

const SECTIONS: Record<string, { title: string; text: string }> = {
  stall: { title: "Stall", text: "Ti spillere: fem på banen, tre på benken og to reserver. Form, alder og lønn." },
  taktikk: { title: "Taktikk", text: "Formasjon, press, spillestil, roller og forhåndsinstrukser for kampen." },
  marked: { title: "Overgangsmarked", text: "Auksjoner på 24 timer. Kun spillpenger." },
  liga: { title: "Liga og cup", text: "Tabell, terminliste, direktekamper og sammendrag." },
  pass: { title: "Sesongpass", text: "Drakter, stadion og feiringer. Bare utseende, aldri kampstyrke." },
  profil: { title: "Profil", text: "Manager, klubbmedlemmer og roller." },
  trening: { title: "Treningskamp", text: "Kampvisningen kommer her når kampmotoren er koblet på." },
};

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(SECTIONS).map((section) => ({ section }));
}

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const s = SECTIONS[section];
  if (!s) notFound();
  return (
    <main className="placeholder">
      <span className="eyebrow">Kommer snart</span>
      <h1 className="display-xl">{s.title}</h1>
      <p>{s.text}</p>
      <Link href="/" className="cta cta--inline">
        <span>Til klubben</span>
      </Link>
    </main>
  );
}
