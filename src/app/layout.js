import "./globals.css";

export const metadata = {
  title: "SNOMED CT Explorer",
  description: "Search SNOMED CT concepts, read definitions, and explore the International Edition hierarchy.",
};

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
