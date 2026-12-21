import { createFileRoute } from "@tanstack/react-router";
import { StructuredData } from "../components/StructuredData";
import { SITE } from "../site";
import { Landing } from "../ui/screens/Landing";

const SCHEMA = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE}/#website`,
      name: "Saakshi",
      url: SITE,
      inLanguage: ["en-IN", "hi-IN"],
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE}/#app`,
      name: "Saakshi",
      url: SITE,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      description:
        "A voice and camera copilot for meter and solar crews. Every value a worker speaks is checked against a photo before the job closes.",
      offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
    },
  ],
});

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Saakshi, a field copilot where every fact needs a witness" },
      {
        name: "description",
        content:
          "Saakshi is a voice and camera copilot for meter and solar crews in India. Every value a worker speaks is checked against a photo before the job closes.",
      },
      { property: "og:url", content: SITE },
    ],
    links: [{ rel: "canonical", href: SITE }],
  }),
  component: Home,
});

function Home() {
  return (
    <>
      <StructuredData json={SCHEMA} />
      <Landing />
    </>
  );
}
